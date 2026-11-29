from django.contrib import admin
from django.http import FileResponse, Http404
from django.urls import path, reverse
from django.utils.html import format_html

from .models import AssistedConsent, PersonalDetails


@admin.register(PersonalDetails)
class PersonalDetailsAdmin(admin.ModelAdmin):
    list_display = ["legal_name", "user", "date_of_birth", "gender", "guardian_name", "updated_at"]
    list_filter = ["gender"]
    search_fields = ["legal_name", "user__email", "user__phone_number", "user__display_name"]
    raw_id_fields = ["user"]
    readonly_fields = ["created_at", "updated_at"]


@admin.register(AssistedConsent)
class AssistedConsentAdmin(admin.ModelAdmin):
    """How farmers agreed to accounts set up for them. The form photos are
    private files: they open only through this admin, for staff."""

    list_display = ["user", "method", "recorded_by", "recorded_at", "has_form_photo"]
    list_filter = ["method", "recorded_at"]
    raw_id_fields = ["user", "recorded_by"]
    readonly_fields = ["recorded_at", "form_photo_link"]
    exclude = ["form_photo"]
    search_fields = ["user__display_name", "user__phone_number", "recorded_by__display_name"]

    @admin.display(boolean=True, description="Form photo")
    def has_form_photo(self, consent) -> bool:
        return bool(consent.form_photo)

    @admin.display(description="Signed form")
    def form_photo_link(self, consent):
        if not consent.pk or not consent.form_photo:
            return "None"
        url = reverse("admin:compliance_assistedconsent_form", args=[consent.pk])
        return format_html('<a href="{}" target="_blank" rel="noopener">Open the photo</a>', url)

    def get_urls(self):
        return [
            path(
                "<int:consent_id>/form/",
                self.admin_site.admin_view(self.form_view),
                name="compliance_assistedconsent_form",
            ),
            *super().get_urls(),
        ]

    def form_view(self, request, consent_id: int):
        consent = AssistedConsent.objects.filter(pk=consent_id).first()
        if (
            consent is None
            or not consent.form_photo
            or not self.has_view_permission(request, consent)
        ):
            raise Http404
        return FileResponse(consent.form_photo.open("rb"))
