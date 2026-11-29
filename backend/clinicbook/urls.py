from django.contrib import admin
from django.urls import include, path

from appointments.views import HealthCheckView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", HealthCheckView.as_view(), name="health"),
    path("api/", include("appointments.urls")),
]
