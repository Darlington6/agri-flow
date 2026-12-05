from django.contrib import admin

from .models import Listing, ListingInterest, ListingMedia


class MediaInline(admin.TabularInline):
    model = ListingMedia
    extra = 0
    fields = ["kind", "file", "position"]


@admin.register(Listing)
class ListingAdmin(admin.ModelAdmin):
    list_display = ["title", "category", "seller", "district", "status", "created_at"]
    list_filter = ["category", "status", "country"]
    search_fields = ["title", "description", "seller__display_name", "district"]
    raw_id_fields = ["seller"]
    inlines = [MediaInline]


@admin.register(ListingInterest)
class ListingInterestAdmin(admin.ModelAdmin):
    list_display = ["listing", "user", "quantity", "updated_at"]
    raw_id_fields = ["listing", "user"]
