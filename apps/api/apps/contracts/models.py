"""Production contracts (Platform Blueprint: the Contracts context), as the
apps' Contracts (apps/web lib/contracts.ts is the template).

Contracts are commitments for later, apart from the marketplace (produce
that's ready now, ordered and handed over once). Either side starts one with
a post: a buyer posts what they're looking to buy (a crop, how much, a grade,
by when, where, a target price), or a farmer or cooperative posts what
they're looking to sell from a coming harvest. The other side answers with
offers for part or all of it. Each offer the poster accepts becomes its own
contract between one buyer and one supplier: the poster signs by accepting,
and whoever offered signs to start it. A cooperative shares its contract out
among its confirmed members. The supplier records each delivery, the buyer
confirms receiving it and marks it paid (AgriFlow doesn't move money yet),
and the supplier confirms the payment. The contract is complete once
everything agreed has been received and every delivery's payment confirmed.
"""

from decimal import Decimal

from django.conf import settings
from django.db import models

from apps.network.models import FarmerProfile


class Unit(models.TextChoices):
    KG = "kg", "kg"
    TONNE = "tonne", "tonne"
    BAG = "bag", "bag"
    CRATE = "crate", "crate"


class Grade(models.TextChoices):
    A = "A", "Grade A"
    B = "B", "Grade B"
    C = "C", "Grade C"
    ANY = "", "Any grade"


class Side(models.TextChoices):
    """The two sides of a contract."""

    BUYER = "buyer", "Buyer"
    SUPPLIER = "supplier", "Supplier"


class Post(models.Model):
    """What a buyer is looking to buy, or a farmer or cooperative to sell,
    under contract."""

    class Side(models.TextChoices):
        BUY = "buy", "Looking to buy"
        SELL = "sell", "Looking to sell"

    class Kind(models.TextChoices):
        BUYER = "buyer", "Buyer"
        FARMER = "farmer", "Farmer"
        COOPERATIVE = "cooperative", "Cooperative"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        CLOSED = "closed", "Closed"

    side = models.CharField(max_length=4, choices=Side.choices)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="contract_posts"
    )
    owner_name = models.CharField(max_length=150)
    owner_kind = models.CharField(max_length=12, choices=Kind.choices)
    crop = models.CharField(max_length=30, help_text="A crop code from network options.CROPS")
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit = models.CharField(max_length=6, choices=Unit.choices)
    grade = models.CharField(max_length=1, choices=Grade.choices, blank=True)
    # The price the poster has in mind; each offer names its own.
    price_per_unit = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3)
    # Buying: delivered by then. Selling: ready to deliver by then.
    deliver_by = models.DateField()
    # Buying: where to deliver. Selling: where the produce is.
    place = models.CharField(max_length=150)
    country = models.CharField(max_length=2)
    region = models.CharField(max_length=100)
    note = models.CharField(max_length=1000, blank=True)
    status = models.CharField(max_length=6, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["country", "status", "side", "-created_at"])]

    def __str__(self) -> str:
        return f"Post {self.pk}: {self.side} {self.quantity.normalize():f} {self.unit} {self.crop}"


class Contract(models.Model):
    """One offer on a post, then the contract between its buyer and its
    supplier. `offered_by` is the side that answered the post."""

    class Status(models.TextChoices):
        OFFERED = "offered", "Offer"
        SIGNING = "signing", "Waiting for the other side to sign"
        ACTIVE = "active", "Active"
        COMPLETED = "completed", "Completed"
        DECLINED = "declined", "Declined"
        WITHDRAWN = "withdrawn", "Withdrawn"
        CANCELLED = "cancelled", "Cancelled"

    class SupplierKind(models.TextChoices):
        FARMER = "farmer", "Farmer"
        COOPERATIVE = "cooperative", "Cooperative"

    OPEN = (Status.OFFERED, Status.SIGNING, Status.ACTIVE)
    # What counts towards how much of the post is taken.
    AGREED = (Status.SIGNING, Status.ACTIVE, Status.COMPLETED)

    # Kept when the post goes: the contract has its own copy of the terms.
    post = models.ForeignKey(
        Post, on_delete=models.SET_NULL, null=True, blank=True, related_name="contracts"
    )
    offered_by = models.CharField(max_length=8, choices=Side.choices)
    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="contracts_buying"
    )
    buyer_name = models.CharField(max_length=150)
    supplier = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="contracts_supplying"
    )
    supplier_kind = models.CharField(max_length=12, choices=SupplierKind.choices)
    supplier_name = models.CharField(max_length=150)
    crop = models.CharField(max_length=30)
    unit = models.CharField(max_length=6, choices=Unit.choices)
    grade = models.CharField(max_length=1, choices=Grade.choices, blank=True)
    currency = models.CharField(max_length=3)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    price_per_unit = models.DecimalField(max_digits=14, decimal_places=2)
    deliver_by = models.DateField()
    delivery_place = models.CharField(max_length=150)
    delivery_region = models.CharField(max_length=100, blank=True)
    buyer_signed_at = models.DateTimeField(null=True, blank=True)
    supplier_signed_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OFFERED)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["buyer", "-updated_at"]),
            models.Index(fields=["supplier", "-updated_at"]),
        ]

    def __str__(self) -> str:
        return f"Contract {self.pk}: {self.supplier_name} to {self.buyer_name}"

    @property
    def value(self) -> Decimal:
        return (self.quantity * self.price_per_unit).quantize(Decimal("0.01"))


class Share(models.Model):
    """How much of a cooperative's contract one of its members supplies."""

    contract = models.ForeignKey(Contract, on_delete=models.CASCADE, related_name="shares")
    farmer = models.ForeignKey(
        FarmerProfile, on_delete=models.CASCADE, related_name="contract_shares"
    )
    farmer_name = models.CharField(max_length=150)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(fields=["contract", "farmer"], name="contract_share_once")
        ]


class Delivery(models.Model):
    """Some of the contract handed over, and its payment."""

    class Payment(models.TextChoices):
        CASH = "cash", "Cash"
        MOBILE_MONEY = "mobile-money", "Mobile money"
        BANK = "bank", "Bank transfer"

    contract = models.ForeignKey(Contract, on_delete=models.CASCADE, related_name="deliveries")
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    delivered_on = models.DateField()
    note = models.CharField(max_length=300, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)
    paid_method = models.CharField(max_length=12, choices=Payment.choices, blank=True)
    paid_on = models.DateField(null=True, blank=True)
    payment_confirmed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["delivered_on", "id"]
        verbose_name_plural = "deliveries"

    @property
    def amount(self) -> Decimal:
        return (self.quantity * self.contract.price_per_unit).quantize(Decimal("0.01"))


class ContractEvent(models.Model):
    """A line in the contract's timeline: a step, or a message."""

    class Kind(models.TextChoices):
        OFFERED = "offered"
        ACCEPTED = "accepted"  # whoever posted accepts the offer, and signs
        DECLINED = "declined"
        WITHDRAWN = "withdrawn"
        SIGNED = "signed"  # whoever offered signs: the contract starts
        SHARES = "shares"
        DELIVERED = "delivered"
        RECEIVED = "received"
        PAID = "paid"
        PAYMENT_CONFIRMED = "payment-confirmed"
        COMPLETED = "completed"
        CANCELLED = "cancelled"
        MESSAGE = "message"

    Side = Side

    contract = models.ForeignKey(Contract, on_delete=models.CASCADE, related_name="events")
    by = models.CharField(max_length=8, choices=Side.choices)
    kind = models.CharField(max_length=20, choices=Kind.choices)
    text = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
