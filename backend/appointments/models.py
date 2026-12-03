from django.db import models
from django.contrib.auth import get_user_model

User = get_user_model()


class Speciality(models.Model):
    """Table 1: medical speciality, e.g. Cardiology, Dermatology."""

    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "specialities"

    def __str__(self):
        return self.name


class Clinic(models.Model):
    """Table 2: a clinic / hospital branch where doctors practise."""

    name = models.CharField(max_length=200)
    city = models.CharField(max_length=100)
    address = models.TextField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.city})"


class Doctor(models.Model):
    """Table 3: doctor profile, linked to a user account and a speciality."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="doctor_profile")
    speciality = models.ForeignKey(Speciality, on_delete=models.PROTECT, related_name="doctors")
    clinic = models.ForeignKey(Clinic, on_delete=models.SET_NULL, null=True, blank=True, related_name="doctors")
    qualification = models.CharField(max_length=200, blank=True)
    experience_years = models.PositiveIntegerField(default=0)
    fee = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    bio = models.TextField(blank=True)
    photo_url = models.URLField(blank=True, help_text="Demo portrait photo URL.")
    offers_video = models.BooleanField(default=True)
    is_available = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Dr. {self.user.get_full_name() or self.user.username}"


class DoctorAvailability(models.Model):
    """Day 7: weekly working hours for one doctor, set by the admin.

    weekday 0 = Monday .. 6 = Sunday. One row is one session, e.g.
    Monday 09:00-12:00. Slots are generated from these rows, so the
    admin decides which days and timings a doctor is available.
    """

    WEEKDAYS = [
        (0, "Monday"),
        (1, "Tuesday"),
        (2, "Wednesday"),
        (3, "Thursday"),
        (4, "Friday"),
        (5, "Saturday"),
        (6, "Sunday"),
    ]

    doctor = models.ForeignKey(
        Doctor, on_delete=models.CASCADE, related_name="availabilities"
    )
    weekday = models.PositiveSmallIntegerField(choices=WEEKDAYS)
    start_time = models.TimeField()
    end_time = models.TimeField()
    slot_minutes = models.PositiveSmallIntegerField(default=60)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("doctor", "weekday", "start_time")
        ordering = ["weekday", "start_time"]

    def __str__(self):
        return f"{self.doctor} {self.get_weekday_display()} {self.start_time}-{self.end_time}"


class AppointmentRequest(models.Model):
    """Day 7: a patient asks for a time when no free slot exists.

    The doctor approves it (a slot is created if needed and a booked
    appointment is made) or declines it. No slot is held while the
    request waits, unlike a normal slot booking.
    """

    STATUS_CHOICES = [
        ("pending", "Pending approval"),
        ("approved", "Approved"),
        ("declined", "Declined"),
    ]

    patient = models.ForeignKey(
        "Patient", on_delete=models.CASCADE, related_name="appointment_requests"
    )
    doctor = models.ForeignKey(
        "Doctor", on_delete=models.CASCADE, related_name="appointment_requests"
    )
    requested_date = models.DateField()
    requested_time = models.TimeField()
    consultation_type = models.CharField(
        max_length=20,
        choices=[("in_person", "In person"), ("video", "Video call")],
        default="in_person",
    )
    reason = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    appointment = models.OneToOneField(
        "Appointment", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="request",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.patient} requests {self.doctor} on {self.requested_date} {self.requested_time}"


class Patient(models.Model):
    """Table 4: patient profile, linked to a user account."""

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="patient_profile")
    date_of_birth = models.DateField(null=True, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    city = models.CharField(max_length=100, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.user.get_full_name() or self.user.username


class TimeSlot(models.Model):
    """Table 5: a bookable time slot for one doctor on one date."""

    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="time_slots")
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    is_booked = models.BooleanField(default=False)

    class Meta:
        unique_together = ("doctor", "date", "start_time")
        ordering = ["date", "start_time"]

    def __str__(self):
        return f"{self.doctor} {self.date} {self.start_time}"


class Appointment(models.Model):
    """Table 6: one booked appointment between a patient and a doctor."""

    STATUS_CHOICES = [
        ("pending", "Pending approval"),
        ("booked", "Booked"),
        ("completed", "Completed"),
        ("cancelled", "Cancelled"),
        ("declined", "Declined"),
        ("no_show", "No show"),
    ]

    CONSULTATION_CHOICES = [
        ("in_person", "In person"),
        ("video", "Video call"),
    ]

    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="appointments")
    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="appointments")
    slot = models.OneToOneField(TimeSlot, on_delete=models.PROTECT, related_name="appointment")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    consultation_type = models.CharField(
        max_length=20, choices=CONSULTATION_CHOICES, default="in_person"
    )
    video_meeting_url = models.URLField(blank=True)
    reason = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.patient} with {self.doctor} on {self.slot.date}"


class Review(models.Model):
    """Table 7: patient review of a doctor after a completed appointment."""

    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="reviews")
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="reviews")
    appointment = models.OneToOneField(
        Appointment, on_delete=models.SET_NULL, null=True, blank=True, related_name="review"
    )
    rating = models.PositiveSmallIntegerField()
    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.rating}/5 for {self.doctor} by {self.patient}"
