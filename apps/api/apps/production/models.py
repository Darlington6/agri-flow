"""What farms produce (Platform Blueprint: the Production context).

A harvest is recorded by the farmer, or by their cooperative's manager for
a confirmed member (many farmers have no smartphone). Quantities are kept
as entered, in kg, tonnes, bags or crates, and always also in kg, which
every total uses. Bags and crates vary, so they say how many kg each holds.
Grades are A, B or C, or not graded; reference photos of each grade come
once there's file storage.
"""

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.network.models import FarmerProfile


class Harvest(models.Model):
    class Unit(models.TextChoices):
        KG = "kg", "kg"
        TONNE = "tonne", "tonnes"
        BAG = "bag", "bags"
        CRATE = "crate", "crates"

    class Grade(models.TextChoices):
        A = "A", "Grade A"
        B = "B", "Grade B"
        C = "C", "Grade C"
        NOT_GRADED = "", "Not graded"

    # kg in one of each unit; bags and crates say their own.
    FIXED_KG = {Unit.KG: Decimal("1"), Unit.TONNE: Decimal("1000")}

    farmer = models.ForeignKey(FarmerProfile, on_delete=models.CASCADE, related_name="harvests")
    crop = models.CharField(max_length=30, help_text="A crop code from network options.CROPS")
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit = models.CharField(max_length=10, choices=Unit.choices)
    kg_per_unit = models.DecimalField(
        max_digits=10, decimal_places=2, help_text="How many kg one bag or crate holds; 1 for kg"
    )
    quantity_kg = models.DecimalField(max_digits=14, decimal_places=2)
    grade = models.CharField(max_length=1, choices=Grade.choices, blank=True)
    harvested_on = models.DateField()
    note = models.CharField(max_length=300, blank=True)
    # The farmer, or the cooperative manager who recorded it for them.
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-harvested_on", "-created_at"]
        indexes = [models.Index(fields=["farmer", "harvested_on"])]

    def __str__(self) -> str:
        return f"{self.quantity_kg} kg {self.crop} ({self.harvested_on})"
