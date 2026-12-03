from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from .models import (
    Appointment,
    AppointmentRequest,
    Clinic,
    Doctor,
    DoctorAvailability,
    Patient,
    Review,
    Speciality,
    TimeSlot,
)

User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    """Create a User plus a Patient profile (Day 3, Day 7).

    Day 7: public registration is patients only. Anyone could register
    as a doctor before, which meant the clinic had no control over who
    appears as a doctor. Doctors are now added by the admin only
    (see AdminDoctorCreateSerializer).
    """

    password = serializers.CharField(write_only=True, min_length=8)
    # "doctor" stays an accepted value here so validate() can reject it
    # with the plain message below instead of a generic choice error.
    role = serializers.ChoiceField(choices=["patient", "doctor"], default="patient")
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = [
            "username", "email", "password", "first_name", "last_name",
            "role", "phone",
        ]

    def validate(self, attrs):
        if attrs.get("role") == "doctor":
            raise serializers.ValidationError(
                {"role": "Doctors are added by admin only."}
            )
        return attrs

    def create(self, validated_data):
        validated_data.pop("role", None)
        phone = validated_data.pop("phone", "")
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        Patient.objects.create(user=user, phone=phone)
        return user


class AdminDoctorCreateSerializer(serializers.Serializer):
    """Day 7: staff-only doctor creation (POST /api/admin/doctors/).

    Creates the login User and the Doctor profile in one call, so the
    admin decides who is a doctor. The new doctor logs in with the
    username and password the admin sets here.
    """

    username = serializers.CharField(max_length=150)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=8)
    speciality = serializers.PrimaryKeyRelatedField(queryset=Speciality.objects.all())
    clinic = serializers.PrimaryKeyRelatedField(
        queryset=Clinic.objects.all(), required=False, allow_null=True
    )
    fee = serializers.DecimalField(max_digits=8, decimal_places=2, default=0)
    qualification = serializers.CharField(max_length=200, required=False, allow_blank=True)
    experience_years = serializers.IntegerField(min_value=0, default=0)
    bio = serializers.CharField(required=False, allow_blank=True)
    photo_url = serializers.URLField(required=False, allow_blank=True)
    offers_video = serializers.BooleanField(default=True)

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        speciality = validated_data.pop("speciality")
        clinic = validated_data.pop("clinic", None)
        fee = validated_data.pop("fee", 0)
        qualification = validated_data.pop("qualification", "")
        experience_years = validated_data.pop("experience_years", 0)
        bio = validated_data.pop("bio", "")
        photo_url = validated_data.pop("photo_url", "")
        offers_video = validated_data.pop("offers_video", True)
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        doctor = Doctor.objects.create(
            user=user,
            speciality=speciality,
            clinic=clinic,
            fee=fee,
            qualification=qualification,
            experience_years=experience_years,
            bio=bio,
            photo_url=photo_url,
            offers_video=offers_video,
            is_available=True,
        )
        return doctor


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


class DoctorAvailabilitySerializer(serializers.ModelSerializer):
    """Day 7: one weekly session for a doctor, set by the admin."""

    weekday_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = DoctorAvailability
        fields = [
            "id", "doctor", "weekday", "weekday_name",
            "start_time", "end_time", "slot_minutes", "is_active",
        ]

    def get_weekday_name(self, obj):
        return dict(DoctorAvailability.WEEKDAYS).get(obj.weekday, "")

    def validate(self, attrs):
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start is not None and end is not None and end <= start:
            raise serializers.ValidationError(
                {"end_time": "End time must be after start time."}
            )
        return attrs


class AdminSlotSerializer(serializers.ModelSerializer):
    """Day 7: a slot with who holds it, for the admin Slots view."""

    doctor_name = serializers.SerializerMethodField(read_only=True)
    appointment_status = serializers.SerializerMethodField(read_only=True)
    patient_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = TimeSlot
        fields = [
            "id", "doctor", "doctor_name", "date", "start_time", "end_time",
            "is_booked", "appointment_status", "patient_name",
        ]

    def _appointment(self, obj):
        return getattr(obj, "appointment", None)

    def get_doctor_name(self, obj):
        return obj.doctor.user.get_full_name() or obj.doctor.user.username

    def get_appointment_status(self, obj):
        appointment = self._appointment(obj)
        return appointment.status if appointment else None

    def get_patient_name(self, obj):
        appointment = self._appointment(obj)
        if appointment is None:
            return None
        return (
            appointment.patient.user.get_full_name()
            or appointment.patient.user.username
        )


class AppointmentRequestSerializer(serializers.ModelSerializer):
    """Day 7: a patient asks for a time when no free slot exists."""

    doctor_name = serializers.SerializerMethodField(read_only=True)
    patient_name = serializers.SerializerMethodField(read_only=True)
    appointment_id = serializers.IntegerField(
        source="appointment.id", read_only=True
    )
    video_meeting_url = serializers.CharField(
        source="appointment.video_meeting_url", read_only=True
    )

    class Meta:
        model = AppointmentRequest
        fields = [
            "id", "patient", "doctor", "doctor_name", "patient_name",
            "requested_date", "requested_time", "consultation_type",
            "reason", "status", "appointment", "appointment_id",
            "video_meeting_url", "created_at",
        ]
        read_only_fields = ["patient", "status", "appointment"]

    def get_doctor_name(self, obj):
        return obj.doctor.user.get_full_name() or obj.doctor.user.username

    def get_patient_name(self, obj):
        return obj.patient.user.get_full_name() or obj.patient.user.username

    def validate_requested_date(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError("Date must be today or in the future.")
        return value

    def create(self, validated_data):
        request = self.context["request"]
        patient = getattr(request.user, "patient_profile", None)
        if patient is None:
            raise serializers.ValidationError(
                "Only patients can request an appointment."
            )
        return AppointmentRequest.objects.create(patient=patient, **validated_data)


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
