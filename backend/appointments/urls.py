from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import AppointmentViewSet, DoctorViewSet, SpecialityViewSet, TimeSlotViewSet

router = DefaultRouter()
router.register(r"specialities", SpecialityViewSet, basename="speciality")
router.register(r"doctors", DoctorViewSet, basename="doctor")
router.register(r"slots", TimeSlotViewSet, basename="timeslot")
router.register(r"appointments", AppointmentViewSet, basename="appointment")

urlpatterns = [path("", include(router.urls))]
