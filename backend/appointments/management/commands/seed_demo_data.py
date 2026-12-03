"""Seed demo data so the API returns real data (Day 2, Day 7).

Creates 6 specialities, 3 clinics, 6 doctors (one per speciality),
weekly availability for each doctor (Mon-Sat, morning and evening,
Day 7) and hourly TimeSlots generated from that availability for the
next 7 days, with a few slots already booked so the booking picker
shows both available and booked states.

Idempotent: safe to run more than once; existing rows are reused.

Usage:
    python manage.py seed_demo_data
"""
from datetime import date, time, timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from appointments.models import (
    Appointment,
    Clinic,
    Doctor,
    DoctorAvailability,
    Patient,
    Review,
    Speciality,
    TimeSlot,
)
from appointments.slot_utils import generate_slots

User = get_user_model()

SPECIALITIES = [
    ("Cardiology", "Heart and blood vessel care."),
    ("Dermatology", "Skin, hair and nail care."),
    ("Pediatrics", "Medical care for children."),
    ("Orthopedics", "Bones, joints and muscles."),
    ("General Physician", "Everyday health care for the whole family."),
    ("Neurology", "Brain, spine and nervous system care."),
]

CLINICS = [
    ("City Care Clinic", "Rawalpindi", "Main Murree Road, Rawalpindi", "051-5550101"),
    ("Skin Health Centre", "Islamabad", "F-7 Markaz, Islamabad", "051-5550102"),
    ("Family Health Clinic", "Rawalpindi", "Satellite Town, Rawalpindi", "051-5550103"),
]

# name, speciality, clinic, qualification, experience, fee, demo photo
# Photos are demo portraits from randomuser.me, not the real doctors.
DOCTORS = [
    ("Ayesha Khan", "Cardiology", "City Care Clinic", "MBBS, FCPS (Cardiology)", 12, 2500, "https://randomuser.me/api/portraits/women/44.jpg"),
    ("Bilal Ahmed", "Dermatology", "Skin Health Centre", "MBBS, FCPS (Dermatology)", 8, 2000, "https://randomuser.me/api/portraits/men/32.jpg"),
    ("Sara Malik", "Pediatrics", "City Care Clinic", "MBBS, DCH", 10, 1800, "https://randomuser.me/api/portraits/women/68.jpg"),
    ("Usman Tariq", "Orthopedics", "Family Health Clinic", "MBBS, MS (Orthopedics)", 15, 3000, "https://randomuser.me/api/portraits/men/75.jpg"),
    ("Hina Shah", "General Physician", "Family Health Clinic", "MBBS, MD", 6, 1500, "https://randomuser.me/api/portraits/women/12.jpg"),
    ("Ahmed Raza", "Neurology", "Skin Health Centre", "MBBS, FCPS (Neurology)", 14, 3500, "https://randomuser.me/api/portraits/men/22.jpg"),
]

# Day 7: the admin decides a doctor's week. Seed Mon-Sat, morning
# 09:00-12:00 and evening 16:00-18:00, Sunday off. Slots are generated
# from these rows for the next 7 days.
AVAILABILITY = [
    # (weekday 0=Mon..6=Sun, start hour, end hour)
    (0, 9, 12), (0, 16, 18),
    (1, 9, 12), (1, 16, 18),
    (2, 9, 12), (2, 16, 18),
    (3, 9, 12), (3, 16, 18),
    (4, 9, 12), (4, 16, 18),
    (5, 9, 12), (5, 16, 18),
]
# (doctor index, day offset, hour) slots that start out booked, so the
# booking picker shows both states.
BOOKED = {(0, 0, 9), (0, 0, 10), (1, 1, 11), (3, 0, 16), (5, 2, 9)}


class Command(BaseCommand):
    help = "Seed demo specialities, clinics, doctors and time slots."

    def handle(self, *args, **options):
        specialities = {}
        for name, description in SPECIALITIES:
            speciality, _ = Speciality.objects.get_or_create(
                name=name, defaults={"description": description}
            )
            specialities[name] = speciality

        clinics = {}
        for name, city, address, phone in CLINICS:
            clinic, _ = Clinic.objects.get_or_create(
                name=name, city=city, defaults={"address": address, "phone": phone}
            )
            clinics[name] = clinic

        doctors = []
        for full_name, spec_name, clinic_name, qualification, exp, fee, photo_url in DOCTORS:
            first, last = full_name.split(" ", 1)
            username = f"dr.{first.lower()}{last.lower()}"
            user, _ = User.objects.get_or_create(
                username=username,
                defaults={"first_name": first, "last_name": last},
            )
            doctor, _ = Doctor.objects.update_or_create(
                user=user,
                defaults={
                    "speciality": specialities[spec_name],
                    "clinic": clinics[clinic_name],
                    "qualification": qualification,
                    "experience_years": exp,
                    "fee": fee,
                    "bio": f"Dr. {full_name} practises {spec_name} at {clinic_name}.",
                    "photo_url": photo_url,
                    "offers_video": True,
                    "is_available": True,
                },
            )
            doctors.append(doctor)

        today = timezone.localdate()
        # Day 7: weekly hours first, then slots from those hours.
        for doctor in doctors:
            for weekday, start_hour, end_hour in AVAILABILITY:
                DoctorAvailability.objects.get_or_create(
                    doctor=doctor,
                    weekday=weekday,
                    start_time=time(start_hour, 0),
                    defaults={
                        "end_time": time(end_hour, 0),
                        "slot_minutes": 60,
                        "is_active": True,
                    },
                )
        slots_created = 0
        for doctor in doctors:
            slots_created += generate_slots(doctor, today, 7)
        # A few slots start out booked so the picker shows both states.
        for doctor_index, day_offset, hour in BOOKED:
            TimeSlot.objects.filter(
                doctor=doctors[doctor_index],
                date=today + timedelta(days=day_offset),
                start_time=time(hour, 0),
            ).update(is_booked=True)

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(specialities)} specialities, {len(clinics)} clinics, "
                f"{len(doctors)} doctors and {slots_created} new time slots "
                f"(from {today} for 7 days, from weekly availability)."
            )
        )

        # Demo reviews (Day 4): two demo patients with a completed
        # appointment each, so doctor pages show real reviews and ratings.
        # Idempotent: the appointment is looked up by its slot (OneToOne)
        # and the review by its appointment (OneToOne).
        demo_reviews = [
            ("demo.ahmed", "Ahmed", "Ali", 0, 5,
             "Very kind doctor, explained everything clearly."),
            ("demo.fatima", "Fatima", "Noor", 3, 4,
             "Good experience, waiting time was a bit long."),
        ]
        for username, first, last, doctor_index, rating, comment in demo_reviews:
            user, _ = User.objects.get_or_create(
                username=username,
                defaults={"first_name": first, "last_name": last},
            )
            patient, _ = Patient.objects.get_or_create(user=user)
            doctor = doctors[doctor_index]
            slot = TimeSlot.objects.filter(doctor=doctor).order_by(
                "date", "start_time"
            ).first()
            appointment, _ = Appointment.objects.get_or_create(
                patient=patient,
                doctor=doctor,
                slot=slot,
                defaults={"status": "completed", "reason": "Follow-up"},
            )
            if appointment.status != "completed":
                appointment.status = "completed"
                appointment.save(update_fields=["status"])
            if not slot.is_booked:
                slot.is_booked = True
                slot.save(update_fields=["is_booked"])
            Review.objects.get_or_create(
                appointment=appointment,
                defaults={
                    "doctor": doctor,
                    "patient": patient,
                    "rating": rating,
                    "comment": comment,
                },
            )

        self.stdout.write(
            self.style.SUCCESS("Seeded 2 demo patient reviews.")
        )
