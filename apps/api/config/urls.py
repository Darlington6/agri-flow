"""
URL configuration for the AgriFlow API.

Everything real lives under /api/v1/ — versioned from day one (Platform
Blueprint, Section 5). Bounded-context apps add their own `path('api/v1/
<context>/', include(...))` entries here as they're built; nothing exists
yet beyond the health check and the OpenAPI schema itself.
"""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from .views import HealthCheckView, sentry_test_error

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", HealthCheckView.as_view(), name="health"),
    path("api/v1/debug/sentry-error/", sentry_test_error, name="sentry-test-error"),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
    path("api/v1/auth/", include("apps.identity.urls")),
    path("api/v1/", include("apps.network.urls")),
    path("api/v1/", include("apps.compliance.urls")),
    path("api/v1/", include("apps.production.urls")),
    path("api/v1/", include("apps.leads.urls")),
]
