"""Harvest records and their totals, for a farmer and for a cooperative."""

from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from rest_framework import serializers

from apps.network import options
from apps.network.members import cooperative_of
from apps.network.models import FarmerProfile, Membership

from .models import Harvest

# Without a period, the last three months.
DEFAULT_DAYS = 91


class NotAFarmer(Exception):
    """The account has no farmer profile."""


def farmer_of(user) -> FarmerProfile:
    farmer = FarmerProfile.objects.filter(user=user).first()
    if farmer is None:
        raise NotAFarmer("Only farmers record their harvests here.")
    return farmer


def period(params) -> tuple[date, date]:
    """`from` and `to` (YYYY-MM-DD), both included; the last three months
    by default. Any country's seasons, or growing out of season, fit."""
    field = serializers.DateField()
    try:
        end = field.to_internal_value(params["to"]) if params.get("to") else date.today()
        start = (
            field.to_internal_value(params["from"])
            if params.get("from")
            else end - timedelta(days=DEFAULT_DAYS)
        )
    except serializers.ValidationError as exc:
        raise serializers.ValidationError({"period": "Use dates like 2026-09-01."}) from exc
    if start > end:
        raise serializers.ValidationError({"period": "The start comes after the end."})
    return start, end


def in_period(harvests, start: date, end: date):
    return harvests.filter(harvested_on__gte=start, harvested_on__lte=end)


def kg(amount) -> str:
    """kg as the API writes them everywhere: a string with two decimals."""
    return f"{Decimal(amount):.2f}"


def totals(harvests) -> list[dict]:
    """kg per crop, and per grade within it, largest first."""
    by_crop: dict[str, dict[str, Decimal]] = defaultdict(lambda: defaultdict(Decimal))
    for crop, grade, amount in harvests.values_list("crop", "grade", "quantity_kg"):
        by_crop[crop][grade] += amount
    labels = dict(options.CROPS)
    rows = sorted(by_crop.items(), key=lambda item: sum(item[1].values()), reverse=True)
    return [
        {
            "crop": crop,
            "crop_label": labels.get(crop, crop),
            "kg": kg(sum(grades.values(), Decimal("0"))),
            "by_grade": {grade or "not_graded": kg(amount) for grade, amount in grades.items()},
        }
        for crop, grades in rows
    ]


def confirmed_membership(user, membership_id: int) -> Membership:
    """A confirmed member of the manager's cooperative, or LookupError."""
    cooperative = cooperative_of(user)
    membership = (
        cooperative.memberships.filter(pk=membership_id, status=Membership.Status.CONFIRMED)
        .select_related("farmer__user")
        .first()
    )
    if membership is None:
        raise LookupError("Only confirmed members' harvests can be recorded.")
    return membership


def removable_by(user, harvest: Harvest) -> bool:
    """The farmer can remove any of theirs; a manager, those they recorded."""
    return harvest.farmer.user_id == user.pk or harvest.recorded_by_id == user.pk
