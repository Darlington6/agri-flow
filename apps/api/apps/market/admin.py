from django.contrib import admin

from .models import Listing, ListingInterest, ListingMedia, Order, OrderEvent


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


class EventInline(admin.TabularInline):
    model = OrderEvent
    extra = 0
    fields = ["created_at", "by", "kind", "text"]
    readonly_fields = fields
    can_delete = False


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ["id", "listing_title", "buyer_name", "seller_name", "status", "updated_at"]
    list_filter = ["status", "handover"]
    search_fields = ["listing_title", "buyer_name", "seller_name"]
    raw_id_fields = ["listing", "buyer", "seller"]
    inlines = [EventInline]
