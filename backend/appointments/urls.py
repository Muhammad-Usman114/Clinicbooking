from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AdminAvailabilityView,
    AdminDoctorCreateView,
    AdminGenerateSlotsView,
    AdminSlotsView,
    AdminStatsView,
    AppointmentRequestViewSet,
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
router.register(
    r"appointment-requests", AppointmentRequestViewSet, basename="appointment-request"
)
router.register(r"reviews", ReviewViewSet, basename="review")
router.register(r"users", UserViewSet, basename="user")

urlpatterns = [
    path("admin/stats/", AdminStatsView.as_view(), name="admin-stats"),
    path("admin/doctors/", AdminDoctorCreateView.as_view(), name="admin-doctors"),
    path(
        "admin/availability/",
        AdminAvailabilityView.as_view(),
        name="admin-availability",
    ),
    path(
        "admin/availability/<int:pk>/",
        AdminAvailabilityView.as_view(),
        name="admin-availability-detail",
    ),
    path(
        "admin/availability/generate/",
        AdminGenerateSlotsView.as_view(),
        name="admin-availability-generate",
    ),
    path("admin/slots/", AdminSlotsView.as_view(), name="admin-slots"),
    path("", include(router.urls)),
]
