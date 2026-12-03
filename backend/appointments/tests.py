from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse

from appointments.models import (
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
                      "experience_years", "fee", "rating",
                      "photo_url", "offers_video"):
            self.assertIn(field, first)
        self.assertTrue(first["photo_url"].startswith("https://randomuser.me/"))
        self.assertTrue(first["offers_video"])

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

    def test_register_as_doctor_is_blocked(self):
        """Day 7: public registration can no longer create doctors."""
        response = self.client.post(
            "/api/auth/register/",
            {
                "username": "doc1",
                "email": "doc1@example.com",
                "password": "strongpass123",
                "first_name": "Doc",
                "last_name": "One",
                "role": "doctor",
                "speciality": Speciality.objects.first().id,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400, response.content)
        self.assertIn("admin", str(response.content).lower())
        self.assertFalse(User.objects.filter(username="doc1").exists())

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

    def test_booking_creates_pending_appointment_and_holds_slot(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id, "reason": "Fever"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        data = response.json()
        # Day 6: a new booking waits for the doctor, it is not booked yet.
        self.assertEqual(data["status"], "pending")
        self.assertEqual(data["consultation_type"], "in_person")
        self.assertEqual(data["video_meeting_url"], "")
        self.assertEqual(data["doctor"], self.doctor.id)
        self.assertEqual(data["doctor_name"], "Ayesha Khan")
        self.assertEqual(data["slot_date"], self.slot.date.isoformat())
        self.slot.refresh_from_db()
        self.assertTrue(self.slot.is_booked)

    def test_booking_with_video_type_is_pending(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id, "consultation_type": "video"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["status"], "pending")
        self.assertEqual(response.json()["consultation_type"], "video")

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

    def test_doctor_today_lists_todays_approved_appointments(self):
        self.register_patient()
        self.auth_client("patient1")
        created = self.client.post(
            "/api/appointments/",
            {"slot": self.slot.id},
            content_type="application/json",
        ).json()
        # A pending booking is not on today's work list yet.
        doctor_user = self.doctor.user
        doctor_user.set_password("docpass123")
        doctor_user.save()
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        self.auth_client(doctor_user.username, "docpass123")
        response = self.client.get("/api/appointments/today/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])
        # After the doctor approves it, it appears.
        approved = self.client.post(
            f"/api/appointments/{created['id']}/approve/",
            content_type="application/json",
        )
        self.assertEqual(approved.status_code, 200, approved.content)
        self.assertEqual(approved.json()["status"], "booked")
        response = self.client.get("/api/appointments/today/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        self.assertEqual(response.json()[0]["patient_name"], "Test Patient")

    def test_doctor_today_forbidden_for_patients(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.get("/api/appointments/today/")
        self.assertEqual(response.status_code, 403)


class ApproveDeclineVideoTests(TestCase):
    """Day 6: doctor approve / decline, video link on approve, photos."""

    def setUp(self):
        call_command("seed_demo_data")
        self.doctor = Doctor.objects.first()
        self.other_doctor = Doctor.objects.exclude(id=self.doctor.id).first()
        self.slot = TimeSlot.objects.filter(
            doctor=self.doctor, is_booked=False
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

    def login_doctor(self, doctor):
        user = doctor.user
        user.set_password("docpass123")
        user.save()
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        self.auth_client(user.username, "docpass123")

    def book_pending(self, **extra):
        self.register_patient()
        self.auth_client("patient1")
        payload = {"slot": self.slot.id}
        payload.update(extra)
        created = self.client.post(
            "/api/appointments/", payload, content_type="application/json"
        )
        self.assertEqual(created.status_code, 201, created.content)
        return created.json()

    def test_approve_by_owning_doctor_books_it(self):
        appt = self.book_pending()
        self.assertEqual(appt["status"], "pending")
        self.login_doctor(self.doctor)
        response = self.client.post(
            f"/api/appointments/{appt['id']}/approve/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], "booked")
        self.assertEqual(response.json()["video_meeting_url"], "")
        self.slot.refresh_from_db()
        self.assertTrue(self.slot.is_booked)

    def test_approve_video_booking_creates_jitsi_link(self):
        appt = self.book_pending(consultation_type="video")
        self.login_doctor(self.doctor)
        response = self.client.post(
            f"/api/appointments/{appt['id']}/approve/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], "booked")
        self.assertEqual(
            response.json()["video_meeting_url"],
            f"https://meet.jit.si/clinicbook-{appt['id']}",
        )

    def test_approve_forbidden_for_patient_and_other_doctor(self):
        appt = self.book_pending()
        # Patient cannot approve their own booking.
        response = self.client.post(
            f"/api/appointments/{appt['id']}/approve/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)
        # Another doctor cannot approve it either.
        self.login_doctor(self.other_doctor)
        response = self.client.post(
            f"/api/appointments/{appt['id']}/approve/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)

    def test_approve_twice_is_rejected(self):
        appt = self.book_pending()
        self.login_doctor(self.doctor)
        self.client.post(
            f"/api/appointments/{appt['id']}/approve/",
            content_type="application/json",
        )
        response = self.client.post(
            f"/api/appointments/{appt['id']}/approve/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_decline_frees_slot_and_second_decline_fails(self):
        appt = self.book_pending()
        self.login_doctor(self.doctor)
        response = self.client.post(
            f"/api/appointments/{appt['id']}/decline/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], "declined")
        self.slot.refresh_from_db()
        self.assertFalse(self.slot.is_booked)
        response = self.client.post(
            f"/api/appointments/{appt['id']}/decline/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_pending_endpoint_lists_pending_for_doctor_only(self):
        appt = self.book_pending()
        self.login_doctor(self.doctor)
        response = self.client.get("/api/appointments/pending/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([a["id"] for a in response.json()], [appt["id"]])
        self.assertEqual(response.json()[0]["patient_name"], "Test Patient")
        # The other doctor sees none.
        self.login_doctor(self.other_doctor)
        response = self.client.get("/api/appointments/pending/")
        self.assertEqual(response.json(), [])

    def test_pending_booking_can_be_cancelled_by_patient(self):
        appt = self.book_pending()
        response = self.client.post(
            f"/api/appointments/{appt['id']}/cancel/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], "cancelled")
        self.slot.refresh_from_db()
        self.assertFalse(self.slot.is_booked)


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
        # Day 7: doctors are created by the admin, not by registration.
        user = User.objects.create_user(
            username="doc2",
            email="doc2@example.com",
            password="strongpass123",
            first_name="Doc",
            last_name="Two",
        )
        Doctor.objects.create(
            user=user, speciality=Speciality.objects.first(), is_available=True
        )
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


class Day7AdminControlTests(TestCase):
    """Day 7: admin creates doctors, weekly availability controls slots,
    and patients can request an appointment when slots are full."""

    def setUp(self):
        call_command("seed_demo_data")
        self.staff = User.objects.create_user(
            username="admin1", password="adminpass123", is_staff=True
        )
        self.doctor = Doctor.objects.first()
        self.speciality = Speciality.objects.first()
        self.clinic = Clinic.objects.first()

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

    def auth_staff(self):
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        self.auth_client("admin1", "adminpass123")

    def login_doctor(self, doctor):
        user = doctor.user
        user.set_password("docpass123")
        user.save()
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        self.auth_client(user.username, "docpass123")

    def make_request(self, date, time_str, consultation_type="video"):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.post(
            "/api/appointment-requests/",
            {
                "doctor": self.doctor.id,
                "requested_date": date,
                "requested_time": time_str,
                "consultation_type": consultation_type,
                "reason": "No slot was free",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def test_admin_can_create_doctor_and_doctor_can_log_in(self):
        self.auth_staff()
        response = self.client.post(
            "/api/admin/doctors/",
            {
                "username": "dr.newdoc",
                "first_name": "New",
                "last_name": "Doc",
                "email": "newdoc@example.com",
                "password": "docpass123",
                "speciality": self.speciality.id,
                "clinic": self.clinic.id,
                "fee": "2200",
                "qualification": "MBBS",
                "experience_years": 5,
                "offers_video": True,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["name"], "New Doc")
        self.assertEqual(Doctor.objects.count(), 7)
        # The new doctor can log in with the password the admin set.
        self.client.defaults.pop("HTTP_AUTHORIZATION", None)
        self.auth_client("dr.newdoc", "docpass123")
        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.json()["role"], "doctor")

    def test_non_staff_cannot_create_doctor(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.post(
            "/api/admin/doctors/",
            {
                "username": "dr.sneaky",
                "first_name": "Sneaky",
                "last_name": "Doc",
                "password": "docpass123",
                "speciality": self.speciality.id,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)
        self.assertFalse(User.objects.filter(username="dr.sneaky").exists())

    def test_availability_generate_creates_slots_on_right_weekdays_only(self):
        from datetime import date, timedelta

        self.auth_staff()
        # A fresh doctor with one session: tomorrow's weekday, 09:00-12:00.
        doctor = Doctor.objects.create(
            user=User.objects.create_user(username="dr.temp"),
            speciality=self.speciality,
            clinic=self.clinic,
        )
        tomorrow = date.today() + timedelta(days=1)
        weekday = tomorrow.weekday()
        response = self.client.post(
            "/api/admin/availability/",
            {
                "doctor": doctor.id,
                "weekday": weekday,
                "start_time": "09:00",
                "end_time": "12:00",
                "slot_minutes": 60,
                "is_active": True,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        response = self.client.post(
            "/api/admin/availability/generate/",
            {"doctor": doctor.id, "days_ahead": 7},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        # Only tomorrow falls on that weekday in the next 7 days.
        self.assertEqual(response.json()["created"], 3)
        slots = TimeSlot.objects.filter(doctor=doctor)
        self.assertEqual(slots.count(), 3)
        self.assertTrue(all(s.date.weekday() == weekday for s in slots))
        # Generating again creates nothing; an inactive row creates none.
        response = self.client.post(
            "/api/admin/availability/generate/",
            {"doctor": doctor.id, "days_ahead": 7},
            content_type="application/json",
        )
        self.assertEqual(response.json()["created"], 0)
        row = DoctorAvailability.objects.get(doctor=doctor)
        row.is_active = False
        row.save()
        TimeSlot.objects.filter(doctor=doctor).delete()
        response = self.client.post(
            "/api/admin/availability/generate/",
            {"doctor": doctor.id, "days_ahead": 7},
            content_type="application/json",
        )
        self.assertEqual(response.json()["created"], 0)

    def test_availability_crud_staff_only(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.post(
            "/api/admin/availability/",
            {
                "doctor": self.doctor.id,
                "weekday": 0,
                "start_time": "09:00",
                "end_time": "12:00",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)
        self.auth_staff()
        response = self.client.post(
            "/api/admin/availability/",
            {
                "doctor": self.doctor.id,
                "weekday": 6,
                "start_time": "10:00",
                "end_time": "12:00",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        row_id = response.json()["id"]
        response = self.client.delete(f"/api/admin/availability/{row_id}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(DoctorAvailability.objects.filter(pk=row_id).exists())

    def test_admin_slots_endpoint_shows_slot_state(self):
        self.register_patient()
        self.auth_client("patient1")
        response = self.client.get(
            f"/api/admin/slots/?doctor={self.doctor.id}"
        )
        self.assertEqual(response.status_code, 403)
        self.auth_staff()
        response = self.client.get(
            f"/api/admin/slots/?doctor={self.doctor.id}"
        )
        self.assertEqual(response.status_code, 200, response.content)
        slots = response.json()
        self.assertGreater(len(slots), 0)
        booked = [s for s in slots if s["is_booked"]]
        free = [s for s in slots if not s["is_booked"]]
        self.assertTrue(booked)
        self.assertTrue(free)
        self.assertIn("appointment_status", booked[0])
        self.assertIn("patient_name", booked[0])

    def test_request_approve_creates_slot_and_booked_appointment(self):
        from datetime import date, timedelta

        req_date = str(date.today() + timedelta(days=5))
        data = self.make_request(req_date, "13:00", "video")
        self.assertEqual(data["status"], "pending")
        # 13:00 is not a generated slot hour, so no slot exists yet.
        self.assertFalse(
            TimeSlot.objects.filter(
                doctor=self.doctor, date=req_date, start_time="13:00"
            ).exists()
        )
        self.login_doctor(self.doctor)
        response = self.client.post(
            f"/api/appointment-requests/{data['id']}/approve/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual(data["status"], "approved")
        self.assertIsNotNone(data["appointment_id"])
        slot = TimeSlot.objects.get(
            doctor=self.doctor, date=req_date, start_time="13:00"
        )
        self.assertTrue(slot.is_booked)
        appointment = Appointment.objects.get(pk=data["appointment_id"])
        self.assertEqual(appointment.status, "booked")
        self.assertEqual(appointment.slot_id, slot.id)
        self.assertEqual(
            appointment.video_meeting_url,
            f"https://meet.jit.si/clinicbook-{appointment.id}",
        )

    def test_request_decline_creates_nothing(self):
        from datetime import date, timedelta

        req_date = str(date.today() + timedelta(days=5))
        data = self.make_request(req_date, "13:00", "in_person")
        self.login_doctor(self.doctor)
        response = self.client.post(
            f"/api/appointment-requests/{data['id']}/decline/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["status"], "declined")
        self.assertFalse(
            TimeSlot.objects.filter(
                doctor=self.doctor, date=req_date, start_time="13:00"
            ).exists()
        )
        self.assertEqual(Appointment.objects.count(), 2)  # seed demo ones only

    def test_request_approve_on_already_booked_time_fails(self):
        # A normal slot booking holds its slot, so the same time cannot
        # be approved for a request.
        slot = TimeSlot.objects.filter(
            doctor=self.doctor, is_booked=False
        ).first()
        self.register_patient()
        self.auth_client("patient1")
        created = self.client.post(
            "/api/appointments/",
            {"slot": slot.id, "reason": "Checkup"},
            content_type="application/json",
        )
        self.assertEqual(created.status_code, 201, created.content)
        req = self.client.post(
            "/api/appointment-requests/",
            {
                "doctor": self.doctor.id,
                "requested_date": str(slot.date),
                "requested_time": str(slot.start_time)[:5],
                "consultation_type": "in_person",
            },
            content_type="application/json",
        )
        self.assertEqual(req.status_code, 201, req.content)
        self.login_doctor(self.doctor)
        response = self.client.post(
            f"/api/appointment-requests/{req.json()['id']}/approve/",
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400, response.content)
        req_obj = AppointmentRequest.objects.get(pk=req.json()["id"])
        self.assertEqual(req_obj.status, "pending")
        self.assertIsNone(req_obj.appointment)

    def test_request_past_date_is_rejected(self):
        from datetime import date, timedelta

        self.register_patient()
        self.auth_client("patient1")
        response = self.client.post(
            "/api/appointment-requests/",
            {
                "doctor": self.doctor.id,
                "requested_date": str(date.today() - timedelta(days=1)),
                "requested_time": "10:00",
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_seed_creates_weekly_availability(self):
        rows = DoctorAvailability.objects.filter(doctor=self.doctor)
        self.assertEqual(rows.count(), 12)  # Mon-Sat, morning + evening
        self.assertFalse(rows.filter(weekday=6).exists())  # Sunday off
        self.assertTrue(
            TimeSlot.objects.filter(doctor=self.doctor).count() > 0
        )


class Day8DoctorFilterTests(TestCase):
    """Day 8: Find Doctors filters are real server-side filters —
    name search, minimum rating, video/in-person, available on a date."""

    def setUp(self):
        call_command("seed_demo_data")
        # Seeded reviews: Ayesha Khan 5.0, Usman Tariq 4.0, the other
        # four doctors have no reviews yet, so their rating is 0.
        # One doctor offers no video, so the in-person filter has a match.
        bilal = Doctor.objects.get(user__username="dr.bilalahmed")
        bilal.offers_video = False
        bilal.save(update_fields=["offers_video"])

    def test_search_by_name_case_insensitive(self):
        response = self.client.get("/api/doctors/?search=ayesha")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([d["name"] for d in response.json()], ["Ayesha Khan"])
        response = self.client.get("/api/doctors/?search=AYESHA")
        self.assertEqual(len(response.json()), 1)
        response = self.client.get("/api/doctors/?search=bilal")
        self.assertEqual([d["name"] for d in response.json()], ["Bilal Ahmed"])
        response = self.client.get("/api/doctors/?search=zzz-no-such-doctor")
        self.assertEqual(response.json(), [])

    def test_min_rating_filters_by_average_review(self):
        response = self.client.get("/api/doctors/?min_rating=4")
        names = sorted(d["name"] for d in response.json())
        self.assertEqual(names, ["Ayesha Khan", "Usman Tariq"])
        response = self.client.get("/api/doctors/?min_rating=4.5")
        self.assertEqual([d["name"] for d in response.json()], ["Ayesha Khan"])
        response = self.client.get("/api/doctors/?min_rating=5")
        self.assertEqual([d["name"] for d in response.json()], ["Ayesha Khan"])

    def test_min_rating_invalid_value_is_ignored(self):
        response = self.client.get("/api/doctors/?min_rating=abc")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 6)

    def test_offers_video_filter(self):
        response = self.client.get("/api/doctors/?offers_video=true")
        self.assertEqual(len(response.json()), 5)
        self.assertTrue(all(d["offers_video"] for d in response.json()))
        response = self.client.get("/api/doctors/?offers_video=false")
        self.assertEqual([d["name"] for d in response.json()], ["Bilal Ahmed"])

    def test_available_date_filter(self):
        from django.utils import timezone

        today = str(timezone.localdate())
        response = self.client.get(f"/api/doctors/?available_date={today}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 6)
        # Far future: the seed only generates slots for 7 days.
        response = self.client.get("/api/doctors/?available_date=2099-01-01")
        self.assertEqual(response.json(), [])
        # A bad date is ignored instead of crashing the list.
        response = self.client.get("/api/doctors/?available_date=not-a-date")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 6)

    def test_filters_combine(self):
        response = self.client.get(
            "/api/doctors/?search=ayesha&min_rating=4.5&offers_video=true"
        )
        self.assertEqual([d["name"] for d in response.json()], ["Ayesha Khan"])
        response = self.client.get("/api/doctors/?search=ayesha&min_rating=5.1")
        self.assertEqual(response.json(), [])
