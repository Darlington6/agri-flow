"""Accounts set up for farmers by someone else (assisted sign-up).

Many farmers have no smartphone. A cooperative's manager, or a field
agent, sets up the account for them: who they are (as on their ID, kept
private), a phone number if they have one, and their farm. The farmer
agrees either by reading out a code texted to their phone, or by signing
a paper form (photographed where file uploads are on). The account is
then set up and, with a cooperative, the farmer is a confirmed member.

The person who set it up manages it (User.managed_by) until the farmer
signs in with their own phone number, which hands it over to them.
"""

import uuid

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers

from apps.compliance.models import AssistedConsent
from apps.compliance.serializers import PersonalDetailsSerializer
from apps.identity.models import Role, User
from apps.identity.serializers import normalize_phone_number as normalize_phone
from apps.identity.services import check_consent_code

from .models import CooperativeProfile, FarmerProfile, FieldAgentArea, Membership, Verification
from .serializers import FarmerProfileSerializer

NOT_ALLOWED = "Only cooperative managers and field agents set up accounts for farmers."


class NotAllowed(Exception):
    """The account can't set up accounts for farmers (NOT_ALLOWED)."""


def can_assist(user) -> bool:
    return (
        CooperativeProfile.objects.filter(user=user).exists()
        or user.roles.filter(slug=Role.FIELD_AGENT).exists()
    )


def check_allowed(user) -> None:
    if not can_assist(user):
        raise NotAllowed(NOT_ALLOWED)


def areas_of(user) -> list[str]:
    """The regions a field agent covers; empty for their whole country, and
    for a cooperative's manager (who sets up their own members)."""
    if CooperativeProfile.objects.filter(user=user).exists():
        return []
    return list(FieldAgentArea.objects.filter(agent=user).values_list("region", flat=True))


def cooperative_for(user, cooperative_id: int | None) -> CooperativeProfile | None:
    """A manager's own cooperative; for a field agent, the one they chose
    in their country (or none)."""
    own = CooperativeProfile.objects.filter(user=user).first()
    if own is not None:
        return own
    if cooperative_id is None:
        return None
    cooperative = (
        CooperativeProfile.objects.filter(pk=cooperative_id, user__country=user.country)
        .exclude(verification=Verification.REJECTED)
        .first()
    )
    if cooperative is None:
        raise serializers.ValidationError({"cooperative_id": "Choose a cooperative from the list."})
    return cooperative


class AssistedFarmerSerializer(serializers.Serializer):
    """Everything about the farmer, as one form. The private details and
    the farm are checked by their own serializers (same rules as sign-up)."""

    display_name = serializers.CharField(max_length=150)
    phone_number = serializers.CharField(required=False, allow_blank=True)
    personal = serializers.DictField()
    farm = serializers.DictField()
    cooperative_id = serializers.IntegerField(required=False, allow_null=True)
    consent_method = serializers.ChoiceField(choices=AssistedConsent.Method.choices)
    # The code the farmer read out (sms_code), or that they signed the form (paper).
    consent_code = serializers.RegexField(r"^\d{6}$", required=False, allow_blank=True)
    signed_paper_form = serializers.BooleanField(required=False, default=False)
    # One per form, made by the app (see already_set_up).
    request_key = serializers.UUIDField(required=False, allow_null=True)

    def validate_display_name(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Enter the name others will see.")
        return value

    def validate_phone_number(self, value):
        if not value.strip():
            return ""
        number = normalize_phone(value)
        if User.objects.filter(phone_number=number).exists():
            raise serializers.ValidationError("This phone number already has an account.")
        return number

    def validate(self, attrs):
        if attrs["consent_method"] == AssistedConsent.Method.SMS_CODE:
            if not attrs.get("phone_number"):
                raise serializers.ValidationError(
                    {"consent_method": "A code needs the farmer's phone number."}
                )
            if not attrs.get("consent_code"):
                raise serializers.ValidationError(
                    {"consent_code": "Enter the code the farmer read out."}
                )
        elif not attrs.get("signed_paper_form"):
            raise serializers.ValidationError(
                {"signed_paper_form": "Confirm the farmer signed the paper form."}
            )
        return attrs


def already_set_up(actor, key) -> User | None:
    """The account this person already set up from the same form, if any.
    Checked before anything else: the phone number now has an account and
    the code has been used, so the form would no longer pass."""
    if not key:
        return None
    try:
        key = uuid.UUID(str(key))
    except ValueError:
        return None
    consent = (
        AssistedConsent.objects.filter(request_key=key, recorded_by=actor)
        .select_related("user")
        .first()
    )
    return consent.user if consent else None


def set_up(actor, data: dict, country: str) -> User:
    """Creates the farmer's account, private details, farm and agreement,
    and, with a cooperative, a confirmed membership. All or nothing. The
    same form sent again returns the account it already created."""
    check_allowed(actor)
    existing = already_set_up(actor, data.get("request_key"))
    if existing is not None:
        return existing
    form = AssistedFarmerSerializer(data=data)
    form.is_valid(raise_exception=True)
    values = form.validated_data
    cooperative = cooperative_for(actor, values.get("cooperative_id"))

    personal = PersonalDetailsSerializer(data=values["personal"])
    # The cooperative is the manager's, or the agent's choice above.
    farm_data = {k: v for k, v in values["farm"].items() if k != "cooperative_id"}
    farm = FarmerProfileSerializer(data=farm_data, context={"country": country})
    errors = {}
    if not personal.is_valid():
        errors["personal"] = personal.errors
    if not farm.is_valid():
        errors["farm"] = farm.errors
    if errors:
        raise serializers.ValidationError(errors)
    areas = areas_of(actor)
    if areas and farm.validated_data.get("region") not in areas:
        raise serializers.ValidationError(
            {"farm": {"region": [f"You set up farmers in {', '.join(areas)}."]}}
        )

    if values["consent_method"] == AssistedConsent.Method.SMS_CODE:
        try:
            check_consent_code(values["phone_number"], values["consent_code"])
        except ValueError as exc:
            raise serializers.ValidationError({"consent_code": str(exc)}) from exc

    now = timezone.now()
    try:
        with transaction.atomic():
            farmer_user = User.objects.create_user(
                phone_number=values.get("phone_number") or None,
                display_name=values["display_name"],
                country=country,
                language=actor.language,
                managed_by=actor,
                managed_since=now,
                terms_version=settings.TERMS_VERSION,
                terms_accepted_at=now,
                phone_prompted_at=now,
                onboarded_at=now,
            )
            personal.save(user=farmer_user)
            # Cooperatives on AgriFlow are memberships, not a typed name.
            profile = farm.save(
                user=farmer_user,
                cooperative_name=""
                if cooperative
                else farm.validated_data.get("cooperative_name", ""),
            )
            farmer_user.roles.add(Role.objects.get(slug=Role.FARMER))
            Membership.objects.filter(farmer=profile).delete()
            if cooperative is not None:
                Membership.objects.create(
                    farmer=profile,
                    cooperative=cooperative,
                    status=Membership.Status.CONFIRMED,
                    decided_at=now,
                    decided_by=actor,
                )
            AssistedConsent.objects.create(
                user=farmer_user,
                method=values["consent_method"],
                terms_version=settings.TERMS_VERSION,
                recorded_by=actor,
                request_key=values.get("request_key"),
            )
    except IntegrityError as exc:
        # Two copies of the same form at once: the first one won.
        existing = already_set_up(actor, values.get("request_key"))
        if existing is not None:
            return existing
        raise serializers.ValidationError(
            {"phone_number": "This phone number already has an account."}
        ) from exc
    return farmer_user


def managed_by(actor):
    """The accounts this person set up and still manages, newest first."""
    return (
        User.objects.filter(managed_by=actor)
        .select_related("assisted_consent", "farmerprofile")
        .order_by("-managed_since")
    )


def summary(user: User) -> dict:
    consent = getattr(user, "assisted_consent", None)
    farmer = FarmerProfile.objects.filter(user=user).first()
    membership = (
        Membership.objects.filter(farmer=farmer).select_related("cooperative").first()
        if farmer
        else None
    )
    return {
        "id": user.pk,
        "name": user.display_name,
        "phone_number": user.phone_number,
        "region": farmer.region if farmer else "",
        "district": farmer.district if farmer else "",
        "cooperative": membership.cooperative.name if membership else None,
        "consent_method": consent.method if consent else None,
        "has_form_photo": bool(consent and consent.form_photo),
        "managed_since": user.managed_since,
    }


def managed_account(actor, user_id: int) -> User:
    user = User.objects.filter(pk=user_id, managed_by=actor).first()
    if user is None:
        raise LookupError("You don't manage that account.")
    return user


def add_phone(actor, user_id: int, phone_number: str) -> User:
    """Adds a phone number to a managed account that has none, so the
    farmer can sign in (and take it over) with it."""
    user = managed_account(actor, user_id)
    if user.phone_number:
        raise serializers.ValidationError(
            {"phone_number": "This account already has a phone number."}
        )
    number = normalize_phone(phone_number)
    user.phone_number = number
    try:
        with transaction.atomic():
            user.save(update_fields=["phone_number"])
    except IntegrityError as exc:
        raise serializers.ValidationError(
            {"phone_number": "This phone number already has an account."}
        ) from exc
    return user


ALLOWED_FORM_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"}


def attach_form_photo(actor, user_id: int, upload) -> AssistedConsent:
    """Stores a photo of the signed paper form, where uploads are on."""
    if not settings.CONSENT_PHOTO_UPLOADS:
        raise NotAllowed("Photo uploads aren't switched on here yet.")
    user = managed_account(actor, user_id)
    consent = AssistedConsent.objects.filter(user=user).first()
    if consent is None or consent.method != AssistedConsent.Method.PAPER:
        raise serializers.ValidationError({"form_photo": "Only a paper form's photo can be added."})
    if upload.size > settings.CONSENT_PHOTO_MAX_BYTES:
        raise serializers.ValidationError({"form_photo": "The photo is larger than 5 MB."})
    if upload.content_type not in ALLOWED_FORM_TYPES:
        raise serializers.ValidationError(
            {"form_photo": "Send a photo (JPEG, PNG, WebP, HEIC) or a PDF."}
        )
    if consent.form_photo:
        consent.form_photo.delete(save=False)
    consent.form_photo = upload
    consent.save(update_fields=["form_photo"])
    return consent
