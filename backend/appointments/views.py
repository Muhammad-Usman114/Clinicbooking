from rest_framework import permissions, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Appointment, Doctor, Speciality, TimeSlot
from .serializers import AppointmentSerializer, DoctorSerializer, SpecialitySerializer, TimeSlotSerializer


class HealthCheckView(APIView):
    """GET /api/health/ — no auth needed. Returns ok when the API is up."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"status": "ok", "service": "clinicbook"})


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
    queryset = Appointment.objects.select_related("patient", "doctor", "slot")
    serializer_class = AppointmentSerializer
