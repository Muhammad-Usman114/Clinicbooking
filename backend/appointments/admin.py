from django.contrib import admin

from .models import Appointment, Clinic, Doctor, Patient, Review, Speciality, TimeSlot


@admin.register(Speciality)
class SpecialityAdmin(admin.ModelAdmin):
    list_display = ("name", "created_at")
    search_fields = ("name",)


@admin.register(Clinic)
class ClinicAdmin(admin.ModelAdmin):
    list_display = ("name", "city", "phone")
    search_fields = ("name", "city")


@admin.register(Doctor)
class DoctorAdmin(admin.ModelAdmin):
    list_display = ("user", "speciality", "clinic", "experience_years", "fee", "is_available")
    list_filter = ("speciality", "clinic", "is_available")
    search_fields = ("user__username", "user__first_name", "user__last_name")


@admin.register(Patient)
class PatientAdmin(admin.ModelAdmin):
    list_display = ("user", "phone", "city", "created_at")
    search_fields = ("user__username", "user__first_name", "user__last_name")


@admin.register(TimeSlot)
class TimeSlotAdmin(admin.ModelAdmin):
    list_display = ("doctor", "date", "start_time", "end_time", "is_booked")
    list_filter = ("date", "is_booked")


@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ("patient", "doctor", "slot", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("patient__user__username", "doctor__user__username")


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("doctor", "patient", "rating", "created_at")
    list_filter = ("rating",)
