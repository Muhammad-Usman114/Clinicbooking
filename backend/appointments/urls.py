from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AdminStatsView,
    AppointmentViewSet,
    ClinicViewSet,
    DoctorViewSet,
    ReviewViewSet,
    SpecialityViewSet,
    TimeSlotViewSet,
    UserViewSet,
)

router = DefaultRouter()
router.register(r"specialities", SpecialityViewSet, basename="speciality")
router.register(r"clinics", ClinicViewSet, basename="clinic")
router.register(r"doctors", DoctorViewSet, basename="doctor")
router.register(r"slots", TimeSlotViewSet, basename="timeslot")
router.register(r"appointments", AppointmentViewSet, basename="appointment")
router.register(r"reviews", ReviewViewSet, basename="review")
router.register(r"users", UserViewSet, basename="user")

urlpatterns = [
    path("admin/stats/", AdminStatsView.as_view(), name="admin-stats"),
    path("", include(router.urls)),
]
