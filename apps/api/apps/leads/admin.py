from django.contrib import admin

from .models import DemoRequest


@admin.register(DemoRequest)
class DemoRequestAdmin(admin.ModelAdmin):
    list_display = ["name", "organisation", "role", "country", "email", "created_at", "handled"]
    list_filter = ["handled", "role", "country", "created_at"]
    search_fields = ["name", "organisation", "email", "phone", "message"]
    readonly_fields = [
        "name",
        "organisation",
        "role",
        "country",
        "email",
        "phone",
        "message",
        "locale",
        "created_at",
    ]
    fields = [*readonly_fields, "handled", "notes"]
    actions = ["mark_handled"]

    def has_add_permission(self, request):
        return False  # they come from the site's form

    @admin.action(description="Mark as handled")
    def mark_handled(self, request, queryset):
        queryset.update(handled=True)
