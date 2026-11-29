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
    """Day 1: read-only list/detail. Booking and creation arrive on Day 2+."""

    queryset = Doctor.objects.select_related("speciality", "clinic", "user").filter(is_available=True)
    serializer_class = DoctorSerializer
    permission_classes = [permissions.AllowAny]


class TimeSlotViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = TimeSlot.objects.select_related("doctor").filter(is_booked=False)
    serializer_class = TimeSlotSerializer
    permission_classes = [permissions.AllowAny]


class AppointmentViewSet(viewsets.ModelViewSet):
    queryset = Appointment.objects.select_related("patient", "doctor", "slot")
    serializer_class = AppointmentSerializer
