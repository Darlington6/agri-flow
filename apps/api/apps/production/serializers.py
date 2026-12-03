from datetime import date
from decimal import Decimal

from rest_framework import serializers

from apps.network import options

from .models import Harvest


class HarvestSerializer(serializers.ModelSerializer):
    quantity = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000")
    )
    kg_per_unit = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.01"),
        max_value=Decimal("10000"),
        required=False,
        allow_null=True,
    )
    crop_label = serializers.SerializerMethodField()
    recorded_by_farmer = serializers.SerializerMethodField()

    class Meta:
        model = Harvest
        fields = [
            "id",
            "crop",
            "crop_label",
            "quantity",
            "unit",
            "kg_per_unit",
            "quantity_kg",
            "grade",
            "harvested_on",
            "note",
            "recorded_by_farmer",
            "created_at",
        ]
        read_only_fields = ["quantity_kg", "created_at"]

    def get_crop_label(self, harvest) -> str:
        return dict(options.CROPS).get(harvest.crop, harvest.crop)

    def get_recorded_by_farmer(self, harvest) -> bool:
        return harvest.recorded_by_id == harvest.farmer.user_id

    def validate_crop(self, value):
        if value not in options.codes(options.CROPS):
            raise serializers.ValidationError("Choose a crop from the list.")
        return value

    def validate_harvested_on(self, value):
        if value > date.today():
            raise serializers.ValidationError("A harvest can’t be in the future.")
        return value

    def validate_note(self, value):
        return " ".join(value.split())

    def validate(self, attrs):
        unit = attrs["unit"]
        if unit in Harvest.FIXED_KG:
            attrs["kg_per_unit"] = Harvest.FIXED_KG[unit]
        elif not attrs.get("kg_per_unit"):
            raise serializers.ValidationError({"kg_per_unit": f"Say how many kg one {unit} holds."})
        attrs["quantity_kg"] = (attrs["quantity"] * attrs["kg_per_unit"]).quantize(Decimal("0.01"))
        return attrs
