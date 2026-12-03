from django.contrib import admin

from .models import Harvest


@admin.register(Harvest)
class HarvestAdmin(admin.ModelAdmin):
    list_display = ["farmer", "crop", "quantity", "unit", "quantity_kg", "grade", "harvested_on"]
    list_filter = ["crop", "grade", "unit", "harvested_on"]
    list_select_related = ["farmer__user"]
    raw_id_fields = ["farmer", "recorded_by"]
    readonly_fields = ["created_at"]
    search_fields = ["farmer__user__display_name", "farmer__user__phone_number", "note"]
