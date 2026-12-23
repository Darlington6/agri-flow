"""Deliveries (Platform Blueprint: the Logistics context), as the apps' Job
Board (apps/web lib/deliveries.ts is the template).

Whoever hands something over on an active contract, or on an accepted
marketplace order to be delivered, can ask for transport and offer a fee.
Delivery partners who serve the pickup region see the job on an open board
and book it; the first to book gets it. They mark it picked up and
delivered, and the receiver confirms it arrived. The fee is paid outside
AgriFlow for now.
"""

from django.conf import settings
from django.db import models

from apps.contracts.models import Contract
from apps.market.models import Order


class Job(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Waiting for a driver"
        BOOKED = "booked", "Booked"
        PICKED_UP = "picked-up", "On the way"
        DELIVERED = "delivered", "Delivered"
        CONFIRMED = "confirmed", "Received"
        CANCELLED = "cancelled", "Cancelled"

    ACTIVE = (Status.OPEN, Status.BOOKED, Status.PICKED_UP, Status.DELIVERED)

    # What it's for: one of the two.
    contract = models.ForeignKey(
        Contract, on_delete=models.CASCADE, null=True, blank=True, related_name="transport_jobs"
    )
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, null=True, blank=True, related_name="transport_jobs"
    )
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="transport_requested"
    )
    requester_name = models.CharField(max_length=150)
    # Who it's going to, who confirms it arrived.
    receiver = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="transport_received"
    )
    receiver_name = models.CharField(max_length=150)
    load = models.CharField(max_length=150, help_text="What and how much, e.g. Beans, 3 tonnes")
    country = models.CharField(max_length=2)
    from_region = models.CharField(max_length=100)
    from_place = models.CharField(max_length=150)
    to_region = models.CharField(max_length=100, blank=True)
    to_place = models.CharField(max_length=150)
    pickup_on = models.DateField()
    fee = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3)
    note = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN)
    partner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="transport_jobs",
    )
    partner_name = models.CharField(max_length=150, blank=True)
    booked_at = models.DateTimeField(null=True, blank=True)
    picked_up_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["pickup_on", "id"]
        indexes = [
            models.Index(fields=["country", "status", "pickup_on"]),
            models.Index(fields=["partner", "status"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(contract__isnull=False, order__isnull=True)
                | models.Q(contract__isnull=True, order__isnull=False),
                name="transport_job_for_one_thing",
            )
        ]

    def __str__(self) -> str:
        return f"Job {self.pk}: {self.load}"
