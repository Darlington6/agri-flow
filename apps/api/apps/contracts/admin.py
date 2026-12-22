from django.contrib import admin

from .models import Contract, ContractEvent, Delivery, Post, Share


@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ["id", "side", "owner_name", "crop", "quantity", "unit", "deliver_by", "status"]
    list_filter = ["side", "status", "country", "crop"]
    search_fields = ["owner_name", "place"]


class ShareInline(admin.TabularInline):
    model = Share
    extra = 0


class DeliveryInline(admin.TabularInline):
    model = Delivery
    extra = 0


class EventInline(admin.TabularInline):
    model = ContractEvent
    extra = 0
    readonly_fields = ["by", "kind", "text", "created_at"]


@admin.register(Contract)
class ContractAdmin(admin.ModelAdmin):
    list_display = ["id", "supplier_name", "buyer_name", "crop", "quantity", "unit", "status"]
    list_filter = ["status", "offered_by", "supplier_kind", "crop"]
    search_fields = ["supplier_name", "buyer_name"]
    inlines = [ShareInline, DeliveryInline, EventInline]
