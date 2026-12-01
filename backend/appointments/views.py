from django.db import transaction
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Appointment, Doctor, Patient, Speciality, TimeSlot
from .serializers import (
    AppointmentSerializer,
    DoctorSerializer,
    MeSerializer,
    RegisterSerializer,
    RescheduleSerializer,
    SpecialitySerializer,
    TimeSlotSerializer,
)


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



class SpecialityViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Speciality.objects.all().order_by("name")
    serializer_class = SpecialitySerializer
    permission_classes = [permissions.AllowAny]


class DoctorViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only list/detail, backed by real Doctor rows (Day 2).

    Filters: ?speciality=<speciality name> &city=<clinic city, partial match>.
    """

    serializer_class = DoctorSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = Doctor.objects.select_related(
            "speciality", "clinic", "user"
        ).filter(is_available=True).order_by("id")
        speciality = self.request.query_params.get("speciality")
        if speciality:
            queryset = queryset.filter(speciality__name__iexact=speciality)
        city = self.request.query_params.get("city")
        if city:
            queryset = queryset.filter(clinic__city__icontains=city)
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
        """GET /api/appointments/today/ — today's appointments for the doctor."""
        doctor = getattr(request.user, "doctor_profile", None)
        if doctor is None:
            return Response(
                {"detail": "Only doctors can view today's appointments."},
                status=status.HTTP_403_FORBIDDEN,
            )
        appointments = self.get_queryset().filter(
            doctor=doctor, slot__date=timezone.localdate()
        )
        return Response(self.get_serializer(appointments, many=True).data)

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
        if appointment.status != "booked":
            return Response(
                {"detail": f"Only a booked appointment can be cancelled (now {appointment.status})."},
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
        if appointment.status != "booked":
            return Response(
                {"detail": f"Only a booked appointment can be rescheduled (now {appointment.status})."},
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
