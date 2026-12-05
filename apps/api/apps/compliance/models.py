"""Who someone is, for verifying their account (KYC) later.

Kept apart from the sign-in account (apps/identity): these details are
private. Only the person themselves (through the API) and staff (in
/admin) see them; buyers, farmers and everyone else see the account's
display_name instead. Verifying them against an ID comes later.

AgriFlow is for adults: someone under 18 needs a parent or guardian,
whose name, relationship and phone number are kept here too, so our team
can contact them and check they agree.
"""

from datetime import date
from uuid import uuid4

from django.conf import settings
from django.db import models

ADULT_AGE = 18


def age_on(born: date, day: date) -> int:
    """Whole years from `born` to `day`."""
    return day.year - born.year - ((day.month, day.day) < (born.month, born.day))


class PersonalDetails(models.Model):
    class Relationship(models.TextChoices):
        PARENT = "parent", "Parent"
        LEGAL_GUARDIAN = "legal_guardian", "Legal guardian"
        RELATIVE = "relative", "Other family member"

    class Gender(models.TextChoices):
        WOMAN = "woman", "Woman"
        MAN = "man", "Man"
        UNSAID = "prefer_not_to_say", "Prefer not to say"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="personal_details"
    )
    # Exactly as on their national ID or passport.
    legal_name = models.CharField(max_length=200)
    date_of_birth = models.DateField()
    # Optional; for reporting how many women and young people AgriFlow
    # reaches (funders ask), never shown to other people.
    gender = models.CharField(max_length=20, choices=Gender.choices, blank=True)
    # Only for someone under 18 (see ADULT_AGE); empty otherwise.
    guardian_name = models.CharField(max_length=200, blank=True)
    guardian_relationship = models.CharField(
        max_length=20, choices=Relationship.choices, blank=True
    )
    guardian_phone = models.CharField(
        max_length=20, blank=True, help_text="E.164, e.g. +250788123456"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "personal details"
        verbose_name_plural = "personal details"

    def __str__(self) -> str:
        return self.legal_name

    @property
    def is_minor(self) -> bool:
        return age_on(self.date_of_birth, date.today()) < ADULT_AGE


def consent_form_path(consent, filename: str) -> str:
    """Kept apart from anything served publicly; the name says nothing personal."""
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"consent-forms/{uuid4().hex}.{extension}"


class AssistedConsent(models.Model):
    """How a farmer agreed to an account a field agent or cooperative
    manager set up for them: a code texted to their phone and read out, or
    a signed paper form (optionally photographed). Private, like their ID
    details: staff see it in /admin, nobody else."""

    class Method(models.TextChoices):
        SMS_CODE = "sms_code", "Code texted to their phone"
        PAPER = "paper", "Signed paper form"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="assisted_consent"
    )
    method = models.CharField(max_length=20, choices=Method.choices)
    terms_version = models.CharField(max_length=40)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+"
    )
    recorded_at = models.DateTimeField(auto_now_add=True)
    # A photo (or PDF) of the signed form, where file uploads are switched on.
    form_photo = models.FileField(upload_to=consent_form_path, blank=True)
    # The set-up form's one-time key: if the same form is sent twice (a
    # double tap, or a retry after a slow or failed reply), the second gets
    # the account the first created instead of setting up another.
    request_key = models.UUIDField(null=True, blank=True, unique=True, editable=False)

    class Meta:
        verbose_name = "assisted consent"

    def __str__(self) -> str:
        return f"{self.user} ({self.get_method_display()})"
