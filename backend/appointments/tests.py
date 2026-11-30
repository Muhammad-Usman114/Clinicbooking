from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse

from appointments.models import Doctor, Speciality, TimeSlot


class HealthCheckTests(TestCase):
    def test_health_endpoint_returns_ok(self):
        response = self.client.get(reverse("health"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ok")


class SeedDemoDataTests(TestCase):
    def test_seed_creates_specialities_clinics_doctors_and_slots(self):
        call_command("seed_demo_data")
        self.assertEqual(Speciality.objects.count(), 6)
        self.assertEqual(Doctor.objects.count(), 6)
        self.assertGreater(TimeSlot.objects.count(), 0)
        # A few slots start booked so the picker shows both states.
        self.assertTrue(TimeSlot.objects.filter(is_booked=True).exists())
        self.assertTrue(TimeSlot.objects.filter(is_booked=False).exists())

    def test_seed_is_idempotent(self):
        call_command("seed_demo_data")
        call_command("seed_demo_data")
        self.assertEqual(Speciality.objects.count(), 6)
        self.assertEqual(Doctor.objects.count(), 6)


class DoctorApiTests(TestCase):
    def setUp(self):
        call_command("seed_demo_data")

    def test_doctors_list_returns_seeded_doctors(self):
        response = self.client.get("/api/doctors/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 6)
        first = response.json()[0]
        for field in ("name", "speciality_name", "clinic_name", "clinic_city",
                      "experience_years", "fee", "rating"):
            self.assertIn(field, first)

    def test_doctors_list_filters_by_speciality_and_city(self):
        response = self.client.get("/api/doctors/?speciality=Cardiology")
        self.assertEqual(len(response.json()), 1)
        self.assertEqual(response.json()[0]["name"], "Ayesha Khan")
        response = self.client.get("/api/doctors/?city=Islamabad")
        self.assertEqual(len(response.json()), 2)

    def test_doctor_detail_returns_one_doctor(self):
        doctor = Doctor.objects.first()
        response = self.client.get(f"/api/doctors/{doctor.id}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["id"], doctor.id)


class TimeSlotApiTests(TestCase):
    def setUp(self):
        call_command("seed_demo_data")

    def test_slots_filter_by_doctor_and_date(self):
        doctor = Doctor.objects.first()
        slot = TimeSlot.objects.filter(doctor=doctor).first()
        response = self.client.get(
            f"/api/slots/?doctor={doctor.id}&date={slot.date.isoformat()}"
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(len(data), 7)
        self.assertTrue(all(s["doctor"] == doctor.id for s in data))
        self.assertTrue(all(s["date"] == slot.date.isoformat() for s in data))
        # Both available and booked states are returned.
        self.assertTrue(any(s["is_booked"] for s in data))
        self.assertTrue(any(not s["is_booked"] for s in data))
