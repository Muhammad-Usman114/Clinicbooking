from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse

from appointments.models import (
    Appointment,
    Clinic,
    Doctor,
    Patient,
    Review,
    Speciality,
    TimeSlot,
)

User = get_user_model()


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


class ReviewApiTests(TestCase):
    """Day 4: patient reviews — list is public, create is patients only."""

    def setUp(self):
        call_command("seed_demo_data")
        self.doctor = Doctor.objects.first()  # Ayesha Khan, seeded 5-star review
        self.seeded_review = Review.objects.filter(doctor=self.doctor).first()
        self.register_patient()
        self.auth_client("patient1")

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

    def test_reviews_list_is_public_and_filters_by_doctor(self):
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        response = self.client.get(f"/api/reviews/?doctor={self.doctor.id}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        review = response.json()[0]
        self.assertEqual(review["rating"], 5)
        self.assertEqual(review["patient_name"], "Ahmed Ali")
        response = self.client.get("/api/reviews/")
        self.assertEqual(len(response.json()), 2)

    def test_create_review_as_patient_updates_average_rating(self):
        response = self.client.post(
            "/api/reviews/",
            {"doctor": self.doctor.id, "rating": 4, "comment": "Good care."},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["patient_name"], "Test Patient")
        detail = self.client.get(f"/api/doctors/{self.doctor.id}/")
        self.assertEqual(detail.json()["rating"], 4.5)

    def test_create_review_rating_out_of_range_rejected(self):
        for bad_rating in (0, 6):
            response = self.client.post(
                "/api/reviews/",
                {"doctor": self.doctor.id, "rating": bad_rating},
                content_type="application/json",
            )
            self.assertEqual(response.status_code, 400, bad_rating)

    def test_create_review_requires_login(self):
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        response = self.client.post(
            "/api/reviews/",
            {"doctor": self.doctor.id, "rating": 5},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 401)

    def test_create_review_for_other_patients_appointment_rejected(self):
        response = self.client.post(
            "/api/reviews/",
            {
                "doctor": self.doctor.id,
                "appointment": self.seeded_review.appointment_id,
                "rating": 5,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_second_review_for_same_appointment_rejected(self):
        demo_user = User.objects.get(username="demo.ahmed")
        demo_user.set_password("demopass123")
        demo_user.save()
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        self.auth_client("demo.ahmed", "demopass123")
        response = self.client.post(
            "/api/reviews/",
            {
                "doctor": self.doctor.id,
                "appointment": self.seeded_review.appointment_id,
                "rating": 3,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_doctor_cannot_write_review(self):
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "doc2",
                "email": "doc2@example.com",
                "password": "strongpass123",
                "first_name": "Doc",
                "last_name": "Two",
                "role": "doctor",
                "speciality": Speciality.objects.first().id,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.auth_client("doc2")
        response = self.client.post(
            "/api/reviews/",
            {"doctor": self.doctor.id, "rating": 5},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)


class AdminApiTests(TestCase):
    """Day 4: staff-only admin endpoints for doctors, clinics,
    specialities, appointments and users."""

    def setUp(self):
        call_command("seed_demo_data")
        self.staff = User.objects.create_user(
            username="admin1", password="adminpass123", is_staff=True
        )
        self.register_patient()
        self.doctor = Doctor.objects.first()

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

    def test_staff_can_create_update_and_delete_speciality(self):
        self.auth_client("admin1", "adminpass123")
        created = self.client.post(
            "/api/specialities/",
            {"name": "ENT", "description": "Ear, nose and throat."},
            content_type="application/json",
        )
        self.assertEqual(created.status_code, 201, created.content)
        spec_id = created.json()["id"]
        updated = self.client.patch(
            f"/api/specialities/{spec_id}/",
            {"description": "Ear, nose and throat care."},
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200)
        deleted = self.client.delete(f"/api/specialities/{spec_id}/")
        self.assertEqual(deleted.status_code, 204)

    def test_patient_cannot_create_speciality(self):
        self.auth_client("patient1")
        response = self.client.post(
            "/api/specialities/",
            {"name": "ENT"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)

    def test_staff_can_manage_clinics(self):
        self.auth_client("admin1", "adminpass123")
        created = self.client.post(
            "/api/clinics/",
            {
                "name": "Test Clinic",
                "city": "Lahore",
                "address": "Gulberg",
                "phone": "042-1111111",
            },
            content_type="application/json",
        )
        self.assertEqual(created.status_code, 201, created.content)
        clinic_id = created.json()["id"]
        updated = self.client.patch(
            f"/api/clinics/{clinic_id}/",
            {"phone": "042-2222222"},
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["phone"], "042-2222222")
        deleted = self.client.delete(f"/api/clinics/{clinic_id}/")
        self.assertEqual(deleted.status_code, 204)
        self.auth_client("patient1")
        response = self.client.post(
            "/api/clinics/",
            {"name": "Nope Clinic", "city": "Lahore"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)

    def test_staff_can_update_doctor_and_sees_unavailable(self):
        self.auth_client("admin1", "adminpass123")
        updated = self.client.patch(
            f"/api/doctors/{self.doctor.id}/",
            {"fee": "3000.00", "is_available": False},
            content_type="application/json",
        )
        self.assertEqual(updated.status_code, 200, updated.content)
        self.assertEqual(updated.json()["fee"], "3000.00")
        self.assertFalse(updated.json()["is_available"])
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        response = self.client.get("/api/doctors/")
        self.assertEqual(len(response.json()), 5)
        self.auth_client("admin1", "adminpass123")
        response = self.client.get("/api/doctors/")
        self.assertEqual(len(response.json()), 6)
        self.auth_client("patient1")
        response = self.client.patch(
            f"/api/doctors/{self.doctor.id}/",
            {"fee": "100.00"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)

    def test_staff_can_set_appointment_status(self):
        self.auth_client("patient1")
        slot = TimeSlot.objects.filter(
            doctor=self.doctor, is_booked=False
        ).first()
        created = self.client.post(
            "/api/appointments/",
            {"slot": slot.id},
            content_type="application/json",
        )
        self.assertEqual(created.status_code, 201, created.content)
        appt_id = created.json()["id"]
        response = self.client.post(
            f"/api/appointments/{appt_id}/set-status/",
            {"status": "completed"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)
        self.auth_client("admin1", "adminpass123")
        response = self.client.post(
            f"/api/appointments/{appt_id}/set-status/",
            {"status": "completed"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], "completed")
        response = self.client.post(
            f"/api/appointments/{appt_id}/set-status/",
            {"status": "wrong"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_staff_can_list_users_and_deactivate(self):
        self.auth_client("patient1")
        response = self.client.get("/api/users/")
        self.assertEqual(response.status_code, 403)
        self.auth_client("admin1", "adminpass123")
        response = self.client.get("/api/users/")
        self.assertEqual(response.status_code, 200)
        usernames = [u["username"] for u in response.json()]
        self.assertIn("patient1", usernames)
        self.assertIn("admin1", usernames)
        patient_user = User.objects.get(username="patient1")
        response = self.client.post(
            f"/api/users/{patient_user.id}/set-active/",
            {"is_active": False},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertFalse(response.json()["is_active"])
        response = self.client.post(
            f"/api/users/{self.staff.id}/set-active/",
            {"is_active": False},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_admin_stats_staff_only(self):
        self.auth_client("patient1")
        response = self.client.get("/api/admin/stats/")
        self.assertEqual(response.status_code, 403)
        self.auth_client("admin1", "adminpass123")
        response = self.client.get("/api/admin/stats/")
        self.assertEqual(response.status_code, 200)
        stats = response.json()
        self.assertEqual(stats["doctors"], 6)
        self.assertEqual(stats["reviews"], 2)
        self.assertEqual(stats["clinics"], 3)
        self.assertEqual(stats["specialities"], 6)
        self.assertEqual(stats["patients"], 3)
