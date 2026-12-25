from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


DEMO_FILES_PLACEHOLDER = "https://files.example.ir"


def demo_files_url():
    """Public URL of the demo file panel, or "" when it is not configured."""
    if not settings.DEMO_MODE:
        return ""
    base = str(getattr(settings, "FILES_PUBLIC_URL", "") or "").rstrip("/")
    if not base or base == DEMO_FILES_PLACEHOLDER:
        return ""
    return base


def health(_request):
    payload = {"ok": True, "service": "darsjo-api", "version": "1.0.0", "demo": settings.DEMO_MODE}
    files_url = demo_files_url()
    if files_url:
        payload["filesUrl"] = files_url
    return JsonResponse(payload)


urlpatterns = [
    path("health/", health, name="health"),
    path("health", health, name="health-noslash"),
    path("api/health/", health, name="api-health"),
    path("api/health", health, name="api-health-noslash"),
    path("admin/", admin.site.urls),
    path("api/auth/", include("apps.accounts.auth_urls")),
    path("api/", include("apps.accounts.urls")),
    path("api/", include("apps.academic.urls")),
    path("api/", include("apps.meetings.urls")),
    path("api/", include("apps.importer.urls")),
    path("api/", include("apps.audit.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
