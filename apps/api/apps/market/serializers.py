from decimal import Decimal

from rest_framework import serializers

from apps.network import options

from . import orders
from .models import Category, Listing, ListingInterest, ListingMedia, Order, OrderEvent, Unit
from .services import seller_name

# Which units make sense for each kind of listing (as the apps offer them).
UNITS_FOR = {
    Category.PRODUCE: {Unit.KG, Unit.TONNE, Unit.BAG, Unit.CRATE},
    Category.INPUTS: {Unit.KG, Unit.BAG, Unit.LITRE, Unit.PIECE},
    Category.EQUIPMENT: {Unit.PIECE, Unit.DAY},
    Category.RESIDUE: {Unit.KG, Unit.TONNE, Unit.BAG},
    Category.OTHER: {Unit.KG, Unit.TONNE, Unit.BAG, Unit.CRATE, Unit.LITRE, Unit.PIECE},
}


class MediaSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ListingMedia
        fields = ["id", "kind", "url"]

    def get_url(self, media) -> str:
        request = self.context.get("request")
        url = media.file.url
        return request.build_absolute_uri(url) if request else url


class ListingSerializer(serializers.ModelSerializer):
    quantity = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000")
    )
    price_per_unit = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000000")
    )
    media = MediaSerializer(many=True, read_only=True)
    seller_name = serializers.SerializerMethodField()
    crop_label = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    interest_count = serializers.SerializerMethodField()
    my_interest = serializers.SerializerMethodField()
    # On one listing's page only (not the list): the viewer's open order on
    # it, or for its seller how many orders are open.
    my_order = serializers.SerializerMethodField()
    open_orders = serializers.SerializerMethodField()

    class Meta:
        model = Listing
        fields = [
            "id",
            "category",
            "other_kind",
            "title",
            "description",
            "crop",
            "crop_label",
            "grade",
            "quantity",
            "unit",
            "price_per_unit",
            "currency",
            "negotiable",
            "for_hire",
            "region",
            "district",
            "available_from",
            "status",
            "media",
            "seller_kind",
            "seller_name",
            "is_mine",
            "interest_count",
            "my_interest",
            "my_order",
            "open_orders",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["currency", "seller_kind", "created_at", "updated_at"]

    def _viewer(self):
        request = self.context.get("request")
        return request.user if request else None

    def get_seller_name(self, listing) -> str:
        return seller_name(listing)

    def get_crop_label(self, listing) -> str:
        return dict(options.CROPS).get(listing.crop, "") if listing.crop else ""

    def get_is_mine(self, listing) -> bool:
        viewer = self._viewer()
        return bool(viewer and listing.seller_id == viewer.pk)

    def get_interest_count(self, listing) -> int:
        count = getattr(listing, "interest_count", None)
        return listing.interests.count() if count is None else count

    def get_my_interest(self, listing) -> dict | None:
        viewer = self._viewer()
        if not viewer:
            return None
        mine = listing.interests.filter(user=viewer).first()
        return InterestSerializer(mine).data if mine else None

    def get_my_order(self, listing) -> int | None:
        viewer = self._viewer()
        if not (viewer and self.context.get("detail")):
            return None
        return (
            listing.orders.filter(buyer=viewer, status__in=Order.OPEN)
            .values_list("id", flat=True)
            .first()
        )

    def get_open_orders(self, listing) -> int | None:
        viewer = self._viewer()
        if not (viewer and self.context.get("detail") and listing.seller_id == viewer.pk):
            return None
        return listing.orders.filter(status__in=Order.OPEN).count()

    def validate_title(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Give it a title.")
        return value

    def validate_crop(self, value):
        if value and value not in options.codes(options.CROPS):
            raise serializers.ValidationError("Choose a crop from the list.")
        return value

    def validate_grade(self, value):
        if value not in ("", "A", "B", "C"):
            raise serializers.ValidationError("Grade A, B or C, or none.")
        return value

    def validate(self, attrs):
        current = self.instance
        get = lambda key, default="": attrs.get(key, getattr(current, key, default))  # noqa: E731
        category, unit = get("category"), get("unit")
        errors = {}
        if category == Category.OTHER and not " ".join(get("other_kind").split()):
            errors["other_kind"] = "Say what you're selling."
        if category != Category.OTHER:
            attrs["other_kind"] = ""
        if unit not in UNITS_FOR.get(category, set()):
            errors["unit"] = "Choose a unit that fits what you're selling."
        for_hire = bool(get("for_hire", False))
        if for_hire and category != Category.EQUIPMENT:
            attrs["for_hire"] = for_hire = False
        if category == Category.EQUIPMENT and (unit == Unit.DAY) != for_hire:
            errors["unit"] = "Equipment for hire is priced by the day; for sale, by the piece."
        if category in (Category.PRODUCE, Category.RESIDUE) and not get("crop"):
            errors["crop"] = "Choose the crop."
        if category != Category.PRODUCE:
            attrs["grade"] = ""
        country = self.context["country"]
        places = options.places_for(country)
        region, district = get("region"), get("district")
        if not region or not district:
            errors["district"] = "Choose the province and district."
        elif places is not None:
            districts = next((p["districts"] for p in places if p["name"] == region), None)
            if districts is None or district not in districts:
                errors["district"] = "Choose the province and district from the list."
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class InterestSerializer(serializers.ModelSerializer):
    quantity = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01"),
        required=False,
        allow_null=True,
    )
    name = serializers.SerializerMethodField()

    class Meta:
        model = ListingInterest
        fields = ["id", "name", "quantity", "message", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def get_name(self, interest) -> str:
        return interest.user.display_name or "Someone"

    def validate_message(self, value):
        return value.strip()


class OrderCreateSerializer(serializers.Serializer):
    listing = serializers.IntegerField()
    quantity = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000")
    )
    # An offer, for negotiable listings (others are at the listed price).
    price_per_unit = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        min_value=Decimal("0.01"),
        max_value=Decimal("1000000000"),
        required=False,
    )
    days = serializers.IntegerField(min_value=1, max_value=365, required=False)
    handover = serializers.ChoiceField(choices=Order.Handover.choices)
    handover_on = serializers.DateField(required=False, allow_null=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)


class OrderEventSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = OrderEvent
        fields = ["id", "by", "kind", "text", "name", "created_at"]

    def get_name(self, event) -> str:
        order = event.order
        return order.seller_name if event.by == OrderEvent.Side.SELLER else order.buyer_name


class OrderSerializer(serializers.ModelSerializer):
    """An order as its buyer or seller sees it: `side` is the viewer's, and
    `turn` whose move it is."""

    listing = serializers.SerializerMethodField()
    side = serializers.SerializerMethodField()
    turn = serializers.SerializerMethodField()
    total = serializers.SerializerMethodField()
    counter = serializers.SerializerMethodField()
    paid = serializers.SerializerMethodField()
    events = OrderEventSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "listing",
            "listing_title",
            "unit",
            "currency",
            "for_hire",
            "seller_name",
            "buyer_name",
            "quantity",
            "price_per_unit",
            "days",
            "total",
            "counter",
            "handover",
            "handover_on",
            "handed_over",
            "paid",
            "status",
            "side",
            "turn",
            "events",
            "created_at",
            "updated_at",
        ]

    def get_listing(self, order) -> int | None:
        return order.listing_id

    def get_side(self, order) -> str | None:
        request = self.context.get("request")
        return orders.side_of(order, request.user) if request else None

    def get_turn(self, order) -> str | None:
        return orders.turn_of(order)

    def get_total(self, order) -> str:
        return str(orders.total_of(order))

    def get_counter(self, order) -> dict | None:
        if order.counter_quantity is None:
            return None
        terms = {
            "quantity": str(order.counter_quantity),
            "price_per_unit": str(order.counter_price),
        }
        total = order.counter_quantity * order.counter_price * (order.days or 1)
        return {**terms, "total": str(total.quantize(Decimal("0.01")))}

    def get_paid(self, order) -> dict | None:
        if not order.paid_method:
            return None
        return {"method": order.paid_method, "on": order.paid_on}
