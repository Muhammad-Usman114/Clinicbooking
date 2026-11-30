from rest_framework import serializers

from .models import Appointment, Clinic, Doctor, Patient, Review, Speciality, TimeSlot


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
    class Meta:
        model = Appointment
        fields = ["id", "patient", "doctor", "slot", "status", "reason", "created_at"]


class ReviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = ["id", "doctor", "patient", "appointment", "rating", "comment", "created_at"]
