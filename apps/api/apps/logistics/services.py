"""Who may ask for transport, see the board and take each step on a job."""

from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers

from apps.contracts.models import Contract, Post
from apps.market.models import Order
from apps.market.orders import buyer_name
from apps.market.services import currency_for, seller_name
from apps.network.models import (
    BuyerProfile,
    CooperativeProfile,
    DeliveryPartnerProfile,
    FarmerProfile,
)

from .models import Job

S = Job.Status

# A driver gives a job back no later than this many days before pickup, so
# whoever asked has time to find someone else; a booking made by mistake can
# be undone within the first half hour, whatever the date.
RELEASE_NOTICE_DAYS = 7
RELEASE_GRACE = timedelta(minutes=30)


def release_deadline(job: Job):
    """The last day the driver can give the job back."""
    return job.pickup_on - timedelta(days=RELEASE_NOTICE_DAYS)


def can_release(job: Job, now=None) -> bool:
    now = now or timezone.now()
    if job.status != S.BOOKED:
        return False
    if job.booked_at and now - job.booked_at <= RELEASE_GRACE:
        return True
    return timezone.localdate(now) <= release_deadline(job)


def _problem(message: str) -> serializers.ValidationError:
    return serializers.ValidationError({"detail": message})


def partner_profile(user) -> DeliveryPartnerProfile | None:
    return DeliveryPartnerProfile.objects.filter(user=user).first()


def _supplier_place(contract: Contract) -> tuple[str, str]:
    """Where the produce is: what a post to sell says, else the farm or the
    cooperative."""
    post = contract.post
    if post is not None and post.side == Post.Side.SELL:
        return post.region, post.place
    profile = (
        CooperativeProfile.objects.filter(user_id=contract.supplier_id).first()
        if contract.supplier_kind == Contract.SupplierKind.COOPERATIVE
        else FarmerProfile.objects.filter(user_id=contract.supplier_id).first()
    )
    if profile is None:
        return "", ""
    return profile.region, ", ".join(x for x in (profile.district, profile.region) if x)


def _amount(quantity: Decimal, unit: str) -> str:
    return f"{quantity.normalize():f} {unit}"


def source_for(user, data: dict) -> dict:
    """What the job carries, from its contract or order, if the user may ask
    for transport on it."""
    if data.get("contract"):
        contract = Contract.objects.filter(pk=data["contract"]).first()
        if contract is None or user.pk not in (contract.buyer_id, contract.supplier_id):
            raise PermissionError("Only the buyer and the supplier ask for transport on it.")
        if contract.status != Contract.Status.ACTIVE:
            raise _problem("Transport is for active contracts.")
        if contract.transport_jobs.filter(status__in=Job.ACTIVE).exists():
            raise _problem(
                "This contract already has transport on the way. Open it from Deliveries."
            )
        region, place = _supplier_place(contract)
        return {
            "contract": contract,
            "receiver_id": contract.buyer_id,
            "receiver_name": contract.buyer_name,
            "load": f"{contract.crop.replace('_', ' ').capitalize()}, "
            + _amount(contract.quantity, contract.unit),
            "from_region": region,
            "from_place": place,
            "to_region": contract.delivery_region,
            "to_place": contract.delivery_place,
            "currency": contract.currency,
            "requester_name": contract.supplier_name
            if user.pk == contract.supplier_id
            else contract.buyer_name,
        }
    if data.get("order"):
        order = Order.objects.select_related("listing").filter(pk=data["order"]).first()
        if order is None or user.pk not in (order.buyer_id, order.seller_id):
            raise PermissionError("Only the buyer and the seller ask for transport on it.")
        if order.status != Order.Status.ACCEPTED or order.handover != Order.Handover.DELIVER:
            raise _problem("Transport is for accepted orders to be delivered.")
        if order.handed_over:
            raise _problem("This order is already handed over.")
        if order.transport_jobs.filter(status__in=Job.ACTIVE).exists():
            raise _problem("This order already has transport on the way. Open it from Deliveries.")
        listing = order.listing
        buyer = BuyerProfile.objects.filter(user_id=order.buyer_id).first()
        return {
            "order": order,
            "receiver_id": order.buyer_id,
            "receiver_name": order.buyer_name,
            "load": f"{order.listing_title}, " + _amount(order.quantity, order.unit),
            "from_region": listing.region if listing else "",
            "from_place": ", ".join(x for x in (listing.district, listing.region) if x)
            if listing
            else "",
            "to_region": buyer.region if buyer else "",
            "to_place": "",
            "currency": order.currency,
            "requester_name": seller_name(listing)
            if listing and user.pk == order.seller_id
            else buyer_name(user),
        }
    raise serializers.ValidationError({"detail": "Say which contract or order it's for."})


@transaction.atomic
def request(user, data: dict) -> Job:
    """A new job on the board, from a validated JobRequestSerializer's data.
    What the person typed wins over what comes from the contract or order."""
    source = source_for(user, data)
    fields = {**source}
    for key in ("from_region", "from_place", "to_region", "to_place"):
        if data.get(key):
            fields[key] = data[key]
    if not fields["from_region"] or not fields["from_place"]:
        raise serializers.ValidationError({"from_place": ["Where should it be picked up?"]})
    if not fields["to_place"]:
        raise serializers.ValidationError({"to_place": ["Where should it go?"]})
    return Job.objects.create(
        requested_by=user,
        country=user.country,
        pickup_on=data["pickup_on"],
        fee=data["fee"],
        note=data.get("note", ""),
        **{**fields, "currency": fields["currency"] or currency_for(user.country)},
    )


def board(user):
    """Open jobs a delivery partner can book: in their country, picked up in
    a region they serve (anywhere there, if they haven't said)."""
    profile = partner_profile(user)
    if profile is None:
        return Job.objects.none()
    jobs = Job.objects.filter(
        country=user.country, status=S.OPEN, pickup_on__gte=timezone.localdate()
    )
    if profile.service_regions:
        jobs = jobs.filter(from_region__in=profile.service_regions)
    return jobs


def jobs_for(user):
    """Jobs the user asked for, is receiving, or has booked."""
    return Job.objects.filter(Q(requested_by=user) | Q(receiver=user) | Q(partner=user))


def can_see(job: Job, user) -> bool:
    if user.pk in (job.requested_by_id, job.receiver_id, job.partner_id):
        return True
    return job.status == S.OPEN and board(user).filter(pk=job.pk).exists()


def role_of(job: Job, user) -> str | None:
    if job.partner_id == user.pk:
        return "partner"
    if job.requested_by_id == user.pk:
        return "requester"
    if job.receiver_id == user.pk:
        return "receiver"
    return None


ACTIONS = ("book", "release", "picked-up", "delivered", "confirm", "cancel")


@transaction.atomic
def act(job: Job, user, action: str, data: dict) -> Job:
    """One step on a job. Booking locks the row, so when two drivers tap
    Book together the second is told it's taken."""
    job = Job.objects.select_for_update().get(pk=job.pk)
    now = timezone.now()
    status = job.status
    is_partner = job.partner_id == user.pk

    if action == "book":
        profile = partner_profile(user)
        if profile is None:
            raise PermissionError("Only delivery partners book jobs.")
        if status != S.OPEN:
            raise _problem("Someone else has just booked this job.")
        if user.pk in (job.requested_by_id, job.receiver_id):
            raise _problem("You can't book your own job.")
        job.partner = user
        job.partner_name = profile.business_name or user.display_name or "A driver"
        job.booked_at, job.status = now, S.BOOKED

    elif action == "release":
        if not (is_partner and status == S.BOOKED):
            raise _problem("A booked job can be given back before it's picked up.")
        if not can_release(job, now):
            raise _problem(
                f"It's too close to the pickup to give it back (the last day was "
                f"{release_deadline(job):%d %b}). Call {job.requester_name} to sort it out."
            )
        job.partner, job.partner_name, job.booked_at, job.status = None, "", None, S.OPEN

    elif action == "picked-up":
        if not (is_partner and status == S.BOOKED):
            raise _problem("Only its driver marks a booked job picked up.")
        job.picked_up_at, job.status = now, S.PICKED_UP

    elif action == "delivered":
        if not (is_partner and status == S.PICKED_UP):
            raise _problem("Only its driver marks it delivered, once picked up.")
        job.delivered_at, job.status = now, S.DELIVERED

    elif action == "confirm":
        if not (job.receiver_id == user.pk and status in (S.PICKED_UP, S.DELIVERED)):
            raise _problem("The receiver confirms it arrived.")
        job.delivered_at = job.delivered_at or now
        job.confirmed_at, job.status = now, S.CONFIRMED

    elif action == "cancel":
        if job.requested_by_id != user.pk:
            raise PermissionError("Only whoever asked for it can cancel it.")
        if status not in (S.OPEN, S.BOOKED):
            raise _problem("It can't be cancelled once it's picked up.")
        reason = (data.get("text") or "").strip()
        if status == S.BOOKED and not reason:
            raise serializers.ValidationError({"text": ["Say why, for the driver."]})
        job.cancel_reason, job.status = reason[:300], S.CANCELLED

    else:
        raise serializers.ValidationError({"action": [f"One of: {', '.join(ACTIONS)}."]})

    job.save()
    return job
