import re

from rest_framework import serializers

from .models import DemoRequest

COUNTRY = re.compile(r"^([A-Z]{2}|other)$")


class DemoRequestSerializer(serializers.ModelSerializer):
    consent = serializers.BooleanField(write_only=True)
    # The spam trap: hidden on the form, so a person leaves it empty.
    website = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = DemoRequest
        fields = [
            "name",
            "organisation",
            "role",
            "country",
            "email",
            "phone",
            "message",
            "locale",
            "consent",
            "website",
        ]
        extra_kwargs = {"locale": {"required": False}}

    def validate_consent(self, value: bool) -> bool:
        if not value:
            raise serializers.ValidationError("Please agree to the privacy notice.")
        return value

    def validate_country(self, value: str) -> str:
        if not COUNTRY.match(value):
            raise serializers.ValidationError("Choose a country.")
        return value

    def validate_email(self, value: str) -> str:
        return value.strip().lower()

    def create(self, validated_data):
        validated_data.pop("consent", None)
        validated_data.pop("website", None)
        return super().create(validated_data)
