from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers

from .models import Appointment, Clinic, Doctor, Patient, Review, Speciality, TimeSlot

User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    """Create a User plus a Patient or Doctor profile (Day 3)."""

    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=["patient", "doctor"], default="patient")
    speciality = serializers.PrimaryKeyRelatedField(
        queryset=Speciality.objects.all(), required=False, allow_null=True
    )
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = [
            "username", "email", "password", "first_name", "last_name",
            "role", "speciality", "phone",
        ]

    def validate(self, attrs):
        if attrs.get("role") == "doctor" and not attrs.get("speciality"):
            raise serializers.ValidationError(
                {"speciality": "Doctors must pick a speciality."}
            )
        return attrs

    def create(self, validated_data):
        role = validated_data.pop("role")
        speciality = validated_data.pop("speciality", None)
        phone = validated_data.pop("phone", "")
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        if role == "doctor":
            Doctor.objects.create(user=user, speciality=speciality, is_available=True)
        else:
            Patient.objects.create(user=user, phone=phone)
        return user


class MeSerializer(serializers.ModelSerializer):
    """Current user with role and linked profile ids (Day 3)."""

    role = serializers.SerializerMethodField()
    patient_id = serializers.SerializerMethodField()
    doctor_id = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name",
            "role", "patient_id", "doctor_id", "is_staff",
        ]

    def get_role(self, obj):
        if hasattr(obj, "doctor_profile"):
            return "doctor"
        if hasattr(obj, "patient_profile"):
            return "patient"
        return "none"

    def get_patient_id(self, obj):
        profile = getattr(obj, "patient_profile", None)
        return profile.id if profile else None

    def get_doctor_id(self, obj):
        profile = getattr(obj, "doctor_profile", None)
        return profile.id if profile else None


class SpecialitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Speciality
        fields = ["id", "name", "description"]


class ClinicSerializer(serializers.ModelSerializer):
    class Meta:
        model = Clinic
        fields = ["id", "name", "city", "address", "phone"]


class DoctorSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    speciality_name = serializers.CharField(source="speciality.name", read_only=True)
    clinic_name = serializers.CharField(source="clinic.name", read_only=True)
    clinic_city = serializers.CharField(source="clinic.city", read_only=True)
    rating = serializers.SerializerMethodField()

    class Meta:
        model = Doctor
        fields = [
            "id", "name", "speciality", "speciality_name", "clinic", "clinic_name",
            "clinic_city", "qualification", "experience_years", "fee", "bio",
            "photo_url", "offers_video",
            "is_available", "rating",
        ]

    def get_name(self, obj):
        return obj.user.get_full_name() or obj.user.username

    def get_rating(self, obj):
        """Average patient rating, 0 when no reviews exist yet."""
        from django.db.models import Avg

        avg = obj.reviews.aggregate(avg=Avg("rating"))["avg"]
        return round(avg, 1) if avg is not None else 0


class PatientSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = Patient
        fields = ["id", "name", "date_of_birth", "phone", "city"]

    def get_name(self, obj):
        return obj.user.get_full_name() or obj.user.username


class TimeSlotSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimeSlot
        fields = ["id", "doctor", "date", "start_time", "end_time", "is_booked"]


class AppointmentSerializer(serializers.ModelSerializer):
    """Booking is created by the logged-in patient choosing a TimeSlot (Day 3).

    Day 6: a new booking is pending, not booked. The doctor approves it
    (status becomes booked) or declines it (status declined, slot freed).
    The doctor is taken from the slot, the patient from the request user.
    Creating an appointment holds the slot (marked booked); a booked slot
    cannot be booked twice (checked under a row lock).
    """

    doctor_name = serializers.SerializerMethodField(read_only=True)
    patient_name = serializers.SerializerMethodField(read_only=True)
    doctor_photo_url = serializers.SerializerMethodField(read_only=True)
    slot_date = serializers.DateField(source="slot.date", read_only=True)
    slot_start_time = serializers.TimeField(source="slot.start_time", read_only=True)
    slot_end_time = serializers.TimeField(source="slot.end_time", read_only=True)

    class Meta:
        model = Appointment
        fields = [
            "id", "patient", "doctor", "doctor_name", "doctor_photo_url",
            "patient_name", "slot",
            "slot_date", "slot_start_time", "slot_end_time",
            "status", "consultation_type", "video_meeting_url",
            "reason", "created_at",
        ]
        read_only_fields = ["patient", "doctor", "status", "video_meeting_url"]

    def get_doctor_name(self, obj):
        return obj.doctor.user.get_full_name() or obj.doctor.user.username

    def get_doctor_photo_url(self, obj):
        return obj.doctor.photo_url or ""

    def get_patient_name(self, obj):
        return obj.patient.user.get_full_name() or obj.patient.user.username

    def validate_slot(self, slot):
        if slot.is_booked:
            raise serializers.ValidationError("This time slot is already booked.")
        return slot

    def create(self, validated_data):
        request = self.context["request"]
        patient = getattr(request.user, "patient_profile", None)
        if patient is None:
            raise serializers.ValidationError(
                "Only patients can book appointments."
            )
        slot = validated_data["slot"]
        with transaction.atomic():
            locked_slot = TimeSlot.objects.select_for_update().get(pk=slot.pk)
            if locked_slot.is_booked:
                raise serializers.ValidationError(
                    {"slot": "This time slot is already booked."}
                )
            appointment = Appointment.objects.create(
                patient=patient,
                doctor=locked_slot.doctor,
                slot=locked_slot,
                reason=validated_data.get("reason", ""),
                consultation_type=validated_data.get("consultation_type", "in_person"),
                status="pending",
            )
            locked_slot.is_booked = True
            locked_slot.save(update_fields=["is_booked"])
        return appointment


class RescheduleSerializer(serializers.Serializer):
    """New slot for the reschedule action (Day 3)."""

    slot = serializers.PrimaryKeyRelatedField(queryset=TimeSlot.objects.all())


class ReviewSerializer(serializers.ModelSerializer):
    """Patient review of a doctor (Day 4).

    List is public, filtered by ?doctor=<id> on the viewset. Create needs
    a logged-in patient; the patient comes from the request user, never the
    payload. Rating is 1-5. When an appointment is given it must belong to
    the patient and to the same doctor, and it can only be reviewed once.
    """

    patient_name = serializers.SerializerMethodField(read_only=True)
    rating = serializers.IntegerField(min_value=1, max_value=5)

    class Meta:
        model = Review
        fields = [
            "id", "doctor", "patient", "patient_name", "appointment",
            "rating", "comment", "created_at",
        ]
        read_only_fields = ["patient"]

    def get_patient_name(self, obj):
        return obj.patient.user.get_full_name() or obj.patient.user.username

    def validate(self, attrs):
        request = self.context["request"]
        patient = getattr(request.user, "patient_profile", None)
        if patient is None:
            raise serializers.ValidationError(
                "Only patients can write reviews."
            )
        appointment = attrs.get("appointment")
        doctor = attrs.get("doctor")
        if appointment is not None:
            if appointment.patient_id != patient.id:
                raise serializers.ValidationError(
                    {"appointment": "This appointment is not yours."}
                )
            if doctor is not None and appointment.doctor_id != doctor.id:
                raise serializers.ValidationError(
                    {"appointment": "This appointment is with another doctor."}
                )
            if Review.objects.filter(appointment=appointment).exists():
                raise serializers.ValidationError(
                    {"appointment": "This appointment already has a review."}
                )
        return attrs

    def create(self, validated_data):
        patient = self.context["request"].user.patient_profile
        return Review.objects.create(patient=patient, **validated_data)


class AdminUserSerializer(serializers.ModelSerializer):
    """User list for the admin dashboard (Day 4, staff only)."""

    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name",
            "role", "is_staff", "is_active", "date_joined",
        ]

    def get_role(self, obj):
        if obj.is_staff:
            return "admin"
        if hasattr(obj, "doctor_profile"):
            return "doctor"
        if hasattr(obj, "patient_profile"):
            return "patient"
        return "none"
