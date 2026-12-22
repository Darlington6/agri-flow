from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from . import services
from .models import Job


class JobRequestSerializer(serializers.Serializer):
    contract = serializers.IntegerField(required=False)
    order = serializers.IntegerField(required=False)
    pickup_on = serializers.DateField()
    fee = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal("0"), max_value=Decimal("100000000")
    )
    # Filled from the contract or order when left out.
    from_region = serializers.CharField(max_length=100, required=False, allow_blank=True)
    from_place = serializers.CharField(max_length=150, required=False, allow_blank=True)
    to_region = serializers.CharField(max_length=100, required=False, allow_blank=True)
    to_place = serializers.CharField(max_length=150, required=False, allow_blank=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate_pickup_on(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError("Choose a date from today on.")
        return value


class JobSerializer(serializers.ModelSerializer):
    """A job as the viewer sees it: `role` is theirs (requester, receiver,
    partner, or none for a driver looking at the board). The driver's and
    the people's phone numbers come once it's booked."""

    role = serializers.SerializerMethodField()
    for_what = serializers.SerializerMethodField()
    phones = serializers.SerializerMethodField()
    # For its driver: until when they can give it back (see services).
    release_until = serializers.SerializerMethodField()
    can_release = serializers.SerializerMethodField()

    class Meta:
        model = Job
        fields = [
            "id",
            "for_what",
            "contract",
            "order",
            "requester_name",
            "receiver_name",
            "load",
            "from_region",
            "from_place",
            "to_region",
            "to_place",
            "pickup_on",
            "fee",
            "currency",
            "note",
            "status",
            "partner_name",
            "booked_at",
            "picked_up_at",
            "delivered_at",
            "confirmed_at",
            "cancel_reason",
            "role",
            "phones",
            "release_until",
            "can_release",
            "created_at",
        ]

    def get_role(self, job) -> str | None:
        return services.role_of(job, self.context["request"].user)

    def get_for_what(self, job) -> str:
        return "contract" if job.contract_id else "order"

    def get_phones(self, job) -> dict:
        """Once booked and until it's done, the people on it can call each other."""
        role = self.get_role(job)
        if role is None or not job.partner_id or job.status in (Job.Status.CANCELLED,):
            return {}
        people = {
            "requester": job.requested_by,
            "receiver": job.receiver,
            "partner": job.partner,
        }
        return {
            who: user.phone_number
            for who, user in people.items()
            if who != role and user and user.phone_number
        }

    def get_release_until(self, job):
        return services.release_deadline(job) if job.status == Job.Status.BOOKED else None

    def get_can_release(self, job) -> bool:
        return self.get_role(job) == "partner" and services.can_release(job)
