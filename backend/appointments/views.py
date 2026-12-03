from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Avg, Exists, OuterRef, Q
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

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
from .serializers import (
    AdminDoctorCreateSerializer,
    AdminSlotSerializer,
    AdminUserSerializer,
    AppointmentRequestSerializer,
    AppointmentSerializer,
    ClinicSerializer,
    DoctorAvailabilitySerializer,
    DoctorSerializer,
    MeSerializer,
    RegisterSerializer,
    RescheduleSerializer,
    ReviewSerializer,
    SpecialitySerializer,
    TimeSlotSerializer,
)
from .slot_utils import generate_slots

User = get_user_model()


class IsStaffOrReadOnly(permissions.BasePermission):
    """Anyone may read; only staff users may write (Day 4 admin)."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_staff)


class HealthCheckView(APIView):
    """GET /api/health/ — no auth needed. Returns ok when the API is up."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"status": "ok", "service": "clinicbook"})


class RegisterView(generics.CreateAPIView):
    """POST /api/auth/register/ — create a user + patient/doctor profile.

    Returns the user plus JWT tokens so the frontend can log in at once.
    """

    permission_classes = [permissions.AllowAny]
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        data = MeSerializer(user).data
        data["access"] = str(refresh.access_token)
        data["refresh"] = str(refresh)
        return Response(data, status=status.HTTP_201_CREATED)


class MeView(APIView):
    """GET /api/auth/me/ — the logged-in user, role and profile ids."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(MeSerializer(request.user).data)



class SpecialityViewSet(viewsets.ModelViewSet):
    """Specialities: public to read, staff may create/update/delete (Day 4)."""

    queryset = Speciality.objects.all().order_by("name")
    serializer_class = SpecialitySerializer
    permission_classes = [IsStaffOrReadOnly]


class ClinicViewSet(viewsets.ModelViewSet):
    """Clinics: public to read, staff may create/update/delete (Day 4)."""

    queryset = Clinic.objects.all().order_by("name")
    serializer_class = ClinicSerializer
    permission_classes = [IsStaffOrReadOnly]


class DoctorViewSet(viewsets.ModelViewSet):
    """Doctors (Day 2 read, Day 4 staff updates, Day 7 admin creates).

    List/detail are public and show available doctors only; staff see every
    doctor, including unavailable ones. Staff may update a doctor (fee,
    qualification, experience, clinic, speciality, availability). Creating
    a doctor is staff-only through POST /api/admin/doctors/ — public
    registration no longer creates doctors (Day 7).
    Filters: ?speciality=<speciality name> &city=<clinic city, partial match>
    &search=<doctor name, case-insensitive> &min_rating=<4 or 4.5>
    &offers_video=<true|false> &available_date=<YYYY-MM-DD, free slot that day>.
    Day 8: the new filters are real server-side filters, so Find Doctors
    asks the API instead of filtering a full list in the browser.
    """

    serializer_class = DoctorSerializer
    permission_classes = [IsStaffOrReadOnly]
    http_method_names = ["get", "put", "patch", "head", "options"]

    def get_queryset(self):
        queryset = Doctor.objects.select_related(
            "speciality", "clinic", "user"
        ).annotate(avg_rating=Avg("reviews__rating")).order_by("id")
        user = self.request.user
        if not (user.is_authenticated and user.is_staff):
            queryset = queryset.filter(is_available=True)
        speciality = self.request.query_params.get("speciality")
        if speciality:
            queryset = queryset.filter(speciality__name__iexact=speciality)
        city = self.request.query_params.get("city")
        if city:
            queryset = queryset.filter(clinic__city__icontains=city)
        search = self.request.query_params.get("search")
        if search:
            queryset = queryset.filter(
                Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__username__icontains=search)
            )
        min_rating = self.request.query_params.get("min_rating")
        if min_rating:
            try:
                queryset = queryset.filter(avg_rating__gte=float(min_rating))
            except ValueError:
                pass
        offers_video = self.request.query_params.get("offers_video")
        if offers_video == "true":
            queryset = queryset.filter(offers_video=True)
        elif offers_video == "false":
            queryset = queryset.filter(offers_video=False)
        available_date = self.request.query_params.get("available_date")
        if available_date:
            from datetime import datetime

            try:
                datetime.strptime(available_date, "%Y-%m-%d")
            except ValueError:
                available_date = None
            if available_date:
                queryset = queryset.filter(
                    Exists(
                        TimeSlot.objects.filter(
                            doctor=OuterRef("pk"),
                            date=available_date,
                            is_booked=False,
                        )
                    )
                )
        return queryset


class TimeSlotViewSet(viewsets.ReadOnlyModelViewSet):
    """All slots for a doctor/date, booked and available.

    Filters: ?doctor=<doctor id> &date=<YYYY-MM-DD>. The booking picker uses
    is_booked to show available vs booked states.
    """

    serializer_class = TimeSlotSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = TimeSlot.objects.select_related("doctor")
        doctor_id = self.request.query_params.get("doctor")
        if doctor_id:
            queryset = queryset.filter(doctor_id=doctor_id)
        date = self.request.query_params.get("date")
        if date:
            queryset = queryset.filter(date=date)
        return queryset


class ReviewViewSet(viewsets.ModelViewSet):
    """Patient reviews of doctors (Day 4).

    Anyone may list reviews, newest first; filter with ?doctor=<doctor id>.
    Only logged-in patients may create a review (see ReviewSerializer).
    """

    serializer_class = ReviewSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = Review.objects.select_related(
            "doctor__user", "patient__user", "appointment"
        ).order_by("-created_at")
        doctor_id = self.request.query_params.get("doctor")
        if doctor_id:
            queryset = queryset.filter(doctor_id=doctor_id)
        return queryset


class AppointmentViewSet(viewsets.ModelViewSet):
    """Appointments for the logged-in user (Day 3).

    Patients see only their own appointments; doctors see only theirs.
    Create books a free TimeSlot (the slot is marked booked). Updates and
    deletes are closed: use cancel / reschedule instead.
    Filters: ?date=YYYY-MM-DD (slot date) &status=booked.
    """

    serializer_class = AppointmentSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = Appointment.objects.select_related(
            "patient__user", "doctor__user", "slot"
        ).order_by("slot__date", "slot__start_time")
        user = self.request.user
        patient = getattr(user, "patient_profile", None)
        doctor = getattr(user, "doctor_profile", None)
        if patient is not None:
            queryset = queryset.filter(patient=patient)
        elif doctor is not None:
            queryset = queryset.filter(doctor=doctor)
        elif not user.is_staff:
            queryset = queryset.none()
        date = self.request.query_params.get("date")
        if date:
            queryset = queryset.filter(slot__date=date)
        appt_status = self.request.query_params.get("status")
        if appt_status:
            queryset = queryset.filter(status=appt_status)
        return queryset

    @action(detail=False, methods=["get"])
    def today(self, request):
        """GET /api/appointments/today/ — today's booked appointments for the doctor.

        Only booked (approved) appointments are listed: this is the doctor's work list
        for today, not the history of completed or cancelled visits.
        """
        doctor = getattr(request.user, "doctor_profile", None)
        if doctor is None:
            return Response(
                {"detail": "Only doctors can view today's appointments."},
                status=status.HTTP_403_FORBIDDEN,
            )
        appointments = self.get_queryset().filter(
            doctor=doctor, slot__date=timezone.localdate(), status="booked"
        )
        return Response(self.get_serializer(appointments, many=True).data)

    @action(detail=False, methods=["get"])
    def pending(self, request):
        """GET /api/appointments/pending/ — pending approval requests for the doctor.

        Day 6: new bookings wait here until the doctor approves or declines.
        """
        doctor = getattr(request.user, "doctor_profile", None)
        if doctor is None:
            return Response(
                {"detail": "Only doctors can view pending requests."},
                status=status.HTTP_403_FORBIDDEN,
            )
        appointments = self.get_queryset().filter(doctor=doctor, status="pending")
        return Response(self.get_serializer(appointments, many=True).data)

    def _owning_doctor_appointment(self, request, pk=None):
        """The appointment, or an error response when the caller is not its doctor.

        Fetched directly, not through get_queryset: that queryset only
        contains the caller's own appointments, so a wrong doctor would get
        a 404 instead of the correct 403.
        """
        try:
            appointment = Appointment.objects.get(pk=pk)
        except Appointment.DoesNotExist:
            return None, Response(
                {"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND
            )
        doctor = getattr(request.user, "doctor_profile", None)
        if doctor is None or appointment.doctor_id != doctor.id:
            return None, Response(
                {"detail": "Only the doctor of this appointment can do this."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return appointment, None

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        """POST /api/appointments/<id>/approve/ — doctor approves a pending request.

        Day 6: status becomes booked (Approved for the patient). For a video
        appointment a free Jitsi meeting link is created.
        """
        appointment, error = self._owning_doctor_appointment(request, pk)
        if error is not None:
            return error
        if appointment.status != "pending":
            return Response(
                {"detail": f"Only a pending appointment can be approved (now {appointment.status})."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        appointment.status = "booked"
        if appointment.consultation_type == "video":
            appointment.video_meeting_url = (
                f"https://meet.jit.si/clinicbook-{appointment.id}"
            )
        appointment.save(update_fields=["status", "video_meeting_url"])
        return Response(self.get_serializer(appointment).data)

    @action(detail=True, methods=["post"])
    def decline(self, request, pk=None):
        """POST /api/appointments/<id>/decline/ — doctor declines a pending request.

        Day 6: status becomes declined and the held time slot is freed so
        another patient can book it.
        """
        appointment, error = self._owning_doctor_appointment(request, pk)
        if error is not None:
            return error
        if appointment.status != "pending":
            return Response(
                {"detail": f"Only a pending appointment can be declined (now {appointment.status})."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            slot = TimeSlot.objects.select_for_update().get(pk=appointment.slot_id)
            appointment.status = "declined"
            appointment.save(update_fields=["status"])
            slot.is_booked = False
            slot.save(update_fields=["is_booked"])
        return Response(self.get_serializer(appointment).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """POST /api/appointments/<id>/cancel/ — patient cancels own booking.

        The appointment becomes cancelled and its time slot is freed.
        """
        appointment = self.get_object()
        patient = getattr(request.user, "patient_profile", None)
        if patient is None or appointment.patient_id != patient.id:
            return Response(
                {"detail": "Only the patient who booked can cancel this appointment."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if appointment.status not in ("pending", "booked"):
            return Response(
                {"detail": f"Only a pending or booked appointment can be cancelled (now {appointment.status})."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            slot = TimeSlot.objects.select_for_update().get(pk=appointment.slot_id)
            appointment.status = "cancelled"
            appointment.save(update_fields=["status"])
            slot.is_booked = False
            slot.save(update_fields=["is_booked"])
        return Response(self.get_serializer(appointment).data)

    @action(detail=True, methods=["post"])
    def reschedule(self, request, pk=None):
        """POST /api/appointments/<id>/reschedule/ {"slot": <id>}.

        Moves a booked appointment to another free slot with the same doctor.
        The old slot is freed and the new slot is marked booked.
        """
        appointment = self.get_object()
        patient = getattr(request.user, "patient_profile", None)
        if patient is None or appointment.patient_id != patient.id:
            return Response(
                {"detail": "Only the patient who booked can reschedule this appointment."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if appointment.status not in ("pending", "booked"):
            return Response(
                {"detail": f"Only a pending or booked appointment can be rescheduled (now {appointment.status})."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = RescheduleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_slot = serializer.validated_data["slot"]
        if new_slot.doctor_id != appointment.doctor_id:
            return Response(
                {"detail": "The new slot must be with the same doctor."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            locked_new = TimeSlot.objects.select_for_update().get(pk=new_slot.pk)
            if locked_new.is_booked:
                return Response(
                    {"detail": "This time slot is already booked."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            old_slot = TimeSlot.objects.select_for_update().get(
                pk=appointment.slot_id
            )
            old_slot.is_booked = False
            old_slot.save(update_fields=["is_booked"])
            locked_new.is_booked = True
            locked_new.save(update_fields=["is_booked"])
            appointment.slot = locked_new
            appointment.save(update_fields=["slot"])
        return Response(self.get_serializer(appointment).data)

    @action(
        detail=True,
        methods=["post"],
        url_path="set-status",
        permission_classes=[permissions.IsAdminUser],
    )
    def set_status(self, request, pk=None):
        """POST /api/appointments/<id>/set-status/ {"status": "completed"}.

        Staff only (Day 4 admin dashboard): mark an appointment completed,
        no-show or cancelled without touching its time slot.
        """
        appointment = self.get_object()
        new_status = request.data.get("status")
        valid = dict(Appointment.STATUS_CHOICES)
        if new_status not in valid:
            return Response(
                {"detail": f"Status must be one of: {', '.join(valid)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        appointment.status = new_status
        appointment.save(update_fields=["status"])
        return Response(self.get_serializer(appointment).data)


class UserViewSet(viewsets.ReadOnlyModelViewSet):
    """Users for the admin dashboard (Day 4, staff only)."""

    queryset = User.objects.all().order_by("id")
    serializer_class = AdminUserSerializer
    permission_classes = [permissions.IsAdminUser]

    @action(detail=True, methods=["post"], url_path="set-active")
    def set_active(self, request, pk=None):
        """POST /api/users/<id>/set-active/ {"is_active": false}.

        Staff only: deactivate or reactivate a user account. Staff cannot
        deactivate their own account.
        """
        user = self.get_object()
        is_active = request.data.get("is_active")
        if not isinstance(is_active, bool):
            return Response(
                {"detail": "is_active must be true or false."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if user.id == request.user.id and not is_active:
            return Response(
                {"detail": "You cannot deactivate your own account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.is_active = is_active
        user.save(update_fields=["is_active"])
        return Response(self.get_serializer(user).data)


class AdminStatsView(APIView):
    """GET /api/admin/stats/ — counts for the admin dashboard (Day 4, staff only)."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        return Response(
            {
                "doctors": Doctor.objects.count(),
                "patients": Patient.objects.count(),
                "appointments": Appointment.objects.count(),
                "booked_appointments": Appointment.objects.filter(
                    status="booked"
                ).count(),
                "reviews": Review.objects.count(),
                "clinics": Clinic.objects.count(),
                "specialities": Speciality.objects.count(),
                "users": User.objects.count(),
            }
        )


class AdminDoctorCreateView(APIView):
    """POST /api/admin/doctors/ — staff only, create a doctor (Day 7).

    The admin decides who is a doctor: one call creates the login User
    and the Doctor profile. Public registration can no longer do this.
    """

    permission_classes = [permissions.IsAdminUser]

    def post(self, request):
        serializer = AdminDoctorCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        doctor = serializer.save()
        return Response(DoctorSerializer(doctor).data, status=status.HTTP_201_CREATED)


class AdminAvailabilityView(APIView):
    """GET/POST /api/admin/availability/?doctor=<id> (Day 7, staff only).

    The admin sets a doctor's weekly hours here. GET lists the rows for
    one doctor (or all when no doctor is given); POST adds one session.
    """

    permission_classes = [permissions.IsAdminUser]

    def get(self, request, *args, **kwargs):
        queryset = DoctorAvailability.objects.select_related("doctor__user")
        doctor_id = request.query_params.get("doctor")
        if doctor_id:
            queryset = queryset.filter(doctor_id=doctor_id)
        return Response(
            DoctorAvailabilitySerializer(queryset, many=True).data
        )

    def post(self, request, *args, **kwargs):
        serializer = DoctorAvailabilitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        row = serializer.save()
        return Response(
            DoctorAvailabilitySerializer(row).data, status=status.HTTP_201_CREATED
        )

    def delete(self, request, pk=None):
        try:
            row = DoctorAvailability.objects.get(pk=pk)
        except DoctorAvailability.DoesNotExist:
            return Response(
                {"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND
            )
        row.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminGenerateSlotsView(APIView):
    """POST /api/admin/availability/generate/ (Day 7, staff only).

    Body: {"doctor": <id>, "days_ahead": 14}. Creates missing TimeSlots
    from the doctor's active weekly hours, skipping past times today
    and slots that already exist. Returns how many were created.
    """

    permission_classes = [permissions.IsAdminUser]

    def post(self, request):
        doctor_id = request.data.get("doctor")
        try:
            days_ahead = int(request.data.get("days_ahead", 14))
        except (TypeError, ValueError):
            return Response(
                {"detail": "days_ahead must be a number."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not doctor_id:
            return Response(
                {"detail": "doctor is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            doctor = Doctor.objects.get(pk=doctor_id)
        except Doctor.DoesNotExist:
            return Response(
                {"detail": "Doctor not found."}, status=status.HTTP_404_NOT_FOUND
            )
        days_ahead = max(1, min(days_ahead, 60))
        created = generate_slots(
            doctor, timezone.localdate(), days_ahead, skip_past=True
        )
        return Response(
            {"doctor": doctor.id, "days_ahead": days_ahead, "created": created}
        )


class AdminSlotsView(APIView):
    """GET /api/admin/slots/?doctor=<id>&date=<YYYY-MM-DD> (Day 7, staff only).

    Every slot for a doctor and date, with its state: Available, or
    Booked/Pending with the patient name. This is where the admin sees
    which slots filled up and which are still free.
    """

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        queryset = TimeSlot.objects.select_related(
            "doctor__user", "appointment__patient__user"
        ).order_by("date", "start_time")
        doctor_id = request.query_params.get("doctor")
        if doctor_id:
            queryset = queryset.filter(doctor_id=doctor_id)
        slot_date = request.query_params.get("date")
        if slot_date:
            queryset = queryset.filter(date=slot_date)
        return Response(AdminSlotSerializer(queryset, many=True).data)


class AppointmentRequestViewSet(viewsets.ModelViewSet):
    """Appointment requests (Day 7).

    A patient asks for a time when no free slot exists. Patients see
    only their own requests; doctors see only requests for themselves.
    The doctor approves (a slot is created if needed and a booked
    appointment is made) or declines (nothing is created).
    """

    serializer_class = AppointmentRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        queryset = AppointmentRequest.objects.select_related(
            "patient__user", "doctor__user", "appointment"
        )
        user = self.request.user
        patient = getattr(user, "patient_profile", None)
        doctor = getattr(user, "doctor_profile", None)
        if patient is not None:
            queryset = queryset.filter(patient=patient)
        elif doctor is not None:
            queryset = queryset.filter(doctor=doctor)
        elif not user.is_staff:
            queryset = queryset.none()
        req_status = self.request.query_params.get("status")
        if req_status:
            queryset = queryset.filter(status=req_status)
        return queryset

    def _owning_doctor_request(self, request, pk=None):
        """The request, or an error when the caller is not its doctor."""
        try:
            appt_request = AppointmentRequest.objects.get(pk=pk)
        except AppointmentRequest.DoesNotExist:
            return None, Response(
                {"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND
            )
        doctor = getattr(request.user, "doctor_profile", None)
        if doctor is None or appt_request.doctor_id != doctor.id:
            return None, Response(
                {"detail": "Only the doctor of this request can do this."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return appt_request, None

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        """POST /api/appointment-requests/<id>/approve/ — doctor approves.

        Uses the requested time slot if it is free, creates it if it
        does not exist, and fails if that time is already booked. The
        request becomes approved and links to the new booked appointment.
        """
        appt_request, error = self._owning_doctor_request(request, pk)
        if error is not None:
            return error
        if appt_request.status != "pending":
            return Response(
                {"detail": f"Only a pending request can be approved (now {appt_request.status})."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            slot = TimeSlot.objects.select_for_update().filter(
                doctor_id=appt_request.doctor_id,
                date=appt_request.requested_date,
                start_time=appt_request.requested_time,
            ).first()
            if slot is not None and slot.is_booked:
                return Response(
                    {"detail": "That time is already booked."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if slot is None:
                from datetime import datetime, time, timedelta

                start_dt = datetime.combine(
                    appt_request.requested_date, appt_request.requested_time
                )
                slot = TimeSlot.objects.create(
                    doctor_id=appt_request.doctor_id,
                    date=appt_request.requested_date,
                    start_time=appt_request.requested_time,
                    end_time=(start_dt + timedelta(minutes=60)).time(),
                    is_booked=False,
                )
            appointment = Appointment.objects.create(
                patient=appt_request.patient,
                doctor=appt_request.doctor,
                slot=slot,
                status="booked",
                consultation_type=appt_request.consultation_type,
                reason=appt_request.reason,
            )
            if appointment.consultation_type == "video":
                appointment.video_meeting_url = (
                    f"https://meet.jit.si/clinicbook-{appointment.id}"
                )
                appointment.save(update_fields=["video_meeting_url"])
            slot.is_booked = True
            slot.save(update_fields=["is_booked"])
            appt_request.status = "approved"
            appt_request.appointment = appointment
            appt_request.save(update_fields=["status", "appointment"])
        return Response(self.get_serializer(appt_request).data)

    @action(detail=True, methods=["post"])
    def decline(self, request, pk=None):
        """POST /api/appointment-requests/<id>/decline/ — doctor declines.

        No slot and no appointment is created.
        """
        appt_request, error = self._owning_doctor_request(request, pk)
        if error is not None:
            return error
        if appt_request.status != "pending":
            return Response(
                {"detail": f"Only a pending request can be declined (now {appt_request.status})."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        appt_request.status = "declined"
        appt_request.save(update_fields=["status"])
        return Response(self.get_serializer(appt_request).data)
