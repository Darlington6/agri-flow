from django.contrib import admin

from .models import Job


@admin.register(Job)
class JobAdmin(admin.ModelAdmin):
    list_display = ["id", "load", "from_region", "to_place", "pickup_on", "status", "partner_name"]
    list_filter = ["status", "country", "from_region"]
    search_fields = ["load", "requester_name", "receiver_name", "partner_name"]
