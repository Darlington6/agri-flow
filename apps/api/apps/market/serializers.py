from decimal import Decimal

from rest_framework import serializers

from apps.network import options

from .models import Category, Listing, ListingInterest, ListingMedia, Unit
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
