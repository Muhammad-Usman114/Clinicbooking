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


class AuthAndBookingTests(TestCase):
    """Day 3: JWT auth, booking creation, cancel and reschedule."""

    def setUp(self):
        call_command("seed_demo_data")
        self.doctor = Doctor.objects.first()
        self.slot = TimeSlot.objects.filter(
            doctor=self.doctor, is_booked=False
        ).first()
        self.booked_slot = TimeSlot.objects.filter(
            doctor=self.doctor, is_booked=True
        ).first()

    def register_patient(self, username="patient1"):
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": username,
                "email": f"{username}@example.com",
                "password": "strongpass123",
                "first_name": "Test",
                "last_name": "Patient",
                "role": "patient",
                "phone": "03001234567",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def auth_client(self, username, password="strongpass123"):
        response = self.client.post(
            "/api/auth/token/",
            {"username": username, "password": password},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        token = response.json()["access"]
        self.client.defaults["HTTP_AUTHORIZATION"] = f"Bearer {token}"

    def test_register_patient_returns_tokens_and_role(self):
        data = self.register_patient()
        self.assertEqual(data["role"], "patient")
        self.assertIsNotNone(data["patient_id"])
        self.assertIn("access", data)
        self.assertIn("refresh", data)

    def test_register_doctor_needs_speciality(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "doc1",
                "email": "doc1@example.com",
                "password": "strongpass123",
                "role": "doctor",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "doc1",
                "email": "doc1@example.com",
                "password": "strongpass123",
                "role": "doctor",
                "speciality": Speciality.objects.first().id,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["role"], "doctor")

    def test_me_returns_role(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["username"], "patient1")
        self.assertEqual(response.json()["role"], "patient")

    def test_booking_requires_login(self):
        response = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 401)

    def test_booking_creates_appointment_and_books_slot(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id, "reason": "Fever"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        data = response.json()
        self.assertEqual(data["status"], "booked")
        self.assertEqual(data["doctor"], self.doctor.id)
        self.assertEqual(data["doctor_name"], "Ayesha Khan")
        self.assertEqual(data["slot_date"], self.slot.date.isoformat())
        self.slot.refresh_from_db()
        self.assertTrue(self.slot.is_booked)

    def test_double_booking_same_slot_is_rejected(self):
        self.register_patient()
        self.auth_client("patient1")
        self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        )
        response = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_booking_an_already_booked_slot_is_rejected(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.post(
            "/api/appointments/",
            {"slot": self.booked_slot.id},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_patient_sees_only_own_appointments(self):
        self.register_patient("patient1")
        self.auth_client("patient1")
        self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        )
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        self.register_patient("patient2")
        self.auth_client("patient2")
        response = self.client.get("/api/appointments/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

    def test_cancel_frees_slot_and_second_cancel_fails(self):
        self.register_patient()
        self.auth_client("patient1")
        created = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        ).json()
        response = self.client.post(
            f"/api/appointments/{created['id']}/cancel/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "cancelled")
        self.slot.refresh_from_db()
        self.assertFalse(self.slot.is_booked)
        response = self.client.post(
            f"/api/appointments/{created['id']}/cancel/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_reschedule_moves_to_new_slot(self):
        self.register_patient()
        self.auth_client("patient1")
        created = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        ).json()
        other_slot = TimeSlot.objects.filter(
            doctor=self.doctor, is_booked=False
        ).exclude(id=self.slot.id).first()
        response = self.client.post(
            f"/api/appointments/{created['id']}/reschedule/",
            {"slot": other_slot.id},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["slot"], other_slot.id)
        self.slot.refresh_from_db()
        other_slot.refresh_from_db()
        self.assertFalse(self.slot.is_booked)
        self.assertTrue(other_slot.is_booked)

    def test_reschedule_to_booked_slot_is_rejected(self):
        self.register_patient()
        self.auth_client("patient1")
        created = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        ).json()
        response = self.client.post(
            f"/api/appointments/{created['id']}/reschedule/",
            {"slot": self.booked_slot.id},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_doctor_today_lists_todays_appointments(self):
        self.register_patient()
        self.auth_client("patient1")
        self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        )
        # The seeded doctor user has no password; give it one and log in.
        doctor_user = self.doctor.user
        doctor_user.set_password("docpass123")
        doctor_user.save()
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        self.auth_client(doctor_user.username, "docpass123")
        response = self.client.get("/api/appointments/today/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        self.assertEqual(response.json()[0]["patient_name"], "Test Patient")

    def test_doctor_today_forbidden_for_patients(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.get("/api/appointments/today/")
        self.assertEqual(response.status_code, 403)
