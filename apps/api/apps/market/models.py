"""The marketplace: anything sold outside a contract (produce, farm inputs,
equipment for sale or hire, farm residue, or something else), with photos
and a short video. Everyone signed in can browse; farmers and cooperatives
sell; anyone can tell a seller they're interested."""

from uuid import uuid4

from django.conf import settings
from django.db import models


class Category(models.TextChoices):
    PRODUCE = "produce", "Produce"
    INPUTS = "inputs", "Farm inputs"
    EQUIPMENT = "equipment", "Equipment"
    RESIDUE = "residue", "Farm residue"
    OTHER = "other", "Other"


class Unit(models.TextChoices):
    KG = "kg", "kg"
    TONNE = "tonne", "tonne"
    BAG = "bag", "bag"
    CRATE = "crate", "crate"
    LITRE = "litre", "litre"
    PIECE = "piece", "piece"
    DAY = "day", "day"  # equipment hired by the day


class Listing(models.Model):
    class Status(models.TextChoices):
        AVAILABLE = "available", "Available"
        RESERVED = "reserved", "Reserved"
        SOLD = "sold", "Sold"

    class SellerKind(models.TextChoices):
        FARMER = "farmer", "Farmer"
        COOPERATIVE = "cooperative", "Cooperative"

    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="listings"
    )
    # A cooperative's manager sells as the cooperative (its name is shown).
    seller_kind = models.CharField(max_length=12, choices=SellerKind.choices)
    category = models.CharField(max_length=12, choices=Category.choices)
    other_kind = models.CharField(max_length=60, blank=True, help_text="For 'other': what it is")
    title = models.CharField(max_length=120)
    description = models.TextField(max_length=2000, blank=True)
    crop = models.CharField(max_length=30, blank=True, help_text="A crop code from options.CROPS")
    grade = models.CharField(max_length=1, blank=True)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    # The unit the price is per; for hire, quantity counts the items.
    unit = models.CharField(max_length=6, choices=Unit.choices)
    price_per_unit = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3)
    negotiable = models.BooleanField(default=False)
    for_hire = models.BooleanField(default=False)
    country = models.CharField(max_length=2)
    region = models.CharField(max_length=100)
    district = models.CharField(max_length=100)
    available_from = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.AVAILABLE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["country", "status", "-created_at"])]

    def __str__(self) -> str:
        return self.title


def listing_media_path(media, filename: str) -> str:
    """Public files (anyone signed in sees them), named by chance, not by
    the seller's file name."""
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else "bin"
    return f"listings/{uuid4().hex}.{extension}"


class ListingMedia(models.Model):
    class Kind(models.TextChoices):
        IMAGE = "image", "Photo"
        VIDEO = "video", "Video"

    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="media")
    kind = models.CharField(max_length=5, choices=Kind.choices)
    file = models.FileField(upload_to=listing_media_path)
    # 0 is the cover.
    position = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["position", "id"]
        verbose_name_plural = "listing media"

    def __str__(self) -> str:
        return f"{self.get_kind_display()} for {self.listing}"


class ListingInterest(models.Model):
    """Someone telling the seller they'd like (some of) it. One per person
    per listing; sending again updates it."""

    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="interests")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="listing_interests"
    )
    quantity = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    message = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(fields=["listing", "user"], name="one_interest_per_person")
        ]
