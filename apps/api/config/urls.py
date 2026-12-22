"""
URL configuration for the AgriFlow API.

Everything real lives under /api/v1/ — versioned from day one (Platform
Blueprint, Section 5). Bounded-context apps add their own `path('api/v1/
<context>/', include(...))` entries here as they're built; nothing exists
yet beyond the health check and the OpenAPI schema itself.
"""

import mimetypes

from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve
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
    path("api/v1/", include("apps.market.urls")),
    path("api/v1/", include("apps.contracts.urls")),
    path("api/v1/", include("apps.logistics.urls")),
]

# Marketplace photos, served by Django only in local development (only the
# listings/ folder: consent-form photos are never served). Deployed servers
# use the file storage's own URLs.
if settings.DEBUG and settings.LISTING_MEDIA_UPLOADS:
    # Not every system's type list knows WebP (some phones' browsers save it).
    mimetypes.add_type("image/webp", ".webp")
    urlpatterns += [
        re_path(
            r"^media/(?P<path>listings/[0-9a-f]{32}\.[a-z0-9]{2,5})$",
            serve,
            {"document_root": settings.MEDIA_ROOT},
        )
    ]
