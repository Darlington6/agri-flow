"""Orders on the marketplace, as the apps' Orders (apps/web lib/orders.ts is
the template): who may take each step, and what it does to the listing."""

from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.network.models import BuyerProfile, CooperativeProfile

from .models import Listing, Order, OrderEvent
from .services import seller_name

Side = OrderEvent.Side
Kind = OrderEvent.Kind


def _problem(message: str) -> serializers.ValidationError:
    return serializers.ValidationError({"detail": message})


def buyer_name(user) -> str:
    """Who the account buys as: its business or cooperative, else its name."""
    business = (
        BuyerProfile.objects.filter(user=user).values_list("business_name", flat=True).first()
    )
    if business:
        return business
    cooperative = (
        CooperativeProfile.objects.filter(user=user).values_list("name", flat=True).first()
    )
    return cooperative or user.display_name or "A buyer"


def side_of(order: Order, user) -> str | None:
    if order.seller_id == user.pk:
        return Side.SELLER
    if order.buyer_id == user.pk:
        return Side.BUYER
    return None


def turn_of(order: Order) -> str | None:
    """Who has to do something next."""
    if order.status in (Order.Status.PLACED, Order.Status.ACCEPTED):
        return Side.SELLER
    if order.status == Order.Status.COUNTERED:
        return Side.BUYER
    return None


def total_of(order: Order) -> Decimal:
    return (order.quantity * order.price_per_unit * (order.days or 1)).quantize(Decimal("0.01"))


def _event(order: Order, by: str, kind: str, text: str = "") -> None:
    OrderEvent.objects.create(order=order, by=by, kind=kind, text=(text or "").strip()[:500])


@transaction.atomic
def place(user, listing: Listing, data: dict) -> Order:
    """A new order, from a validated OrderCreateSerializer's data."""
    if listing.seller_id == user.pk:
        raise _problem("This is your own listing.")
    if listing.status != Listing.Status.AVAILABLE:
        raise _problem("This isn't available to order now.")
    if Order.objects.filter(listing=listing, buyer=user, status__in=Order.OPEN).exists():
        raise _problem("You already have an order for this. Open it from your orders.")
    quantity = data["quantity"]
    if quantity > listing.quantity:
        raise serializers.ValidationError(
            {"quantity": [f"Only {listing.quantity.normalize():f} available."]}
        )
    price = data.get("price_per_unit") if listing.negotiable else None
    if listing.for_hire and not data.get("days"):
        raise serializers.ValidationError({"days": ["Say for how many days."]})

    order = Order.objects.create(
        listing=listing,
        listing_title=listing.title,
        unit=listing.unit,
        currency=listing.currency,
        for_hire=listing.for_hire,
        seller_id=listing.seller_id,
        seller_name=seller_name(listing),
        buyer=user,
        buyer_name=buyer_name(user),
        quantity=quantity,
        price_per_unit=price or listing.price_per_unit,
        days=data.get("days") if listing.for_hire else None,
        handover=data["handover"],
        handover_on=data.get("handover_on"),
    )
    _event(order, Side.BUYER, Kind.PLACED, data.get("note", ""))
    return order


def _set_aside(order: Order, quantity: Decimal) -> None:
    """Takes the quantity off the listing (sold when nothing's left)."""
    if order.for_hire or order.listing_id is None:
        return
    listing = Listing.objects.select_for_update().get(pk=order.listing_id)
    if quantity > listing.quantity:
        raise _problem(
            f"Only {listing.quantity.normalize():f} left, so this can't be accepted as it is. "
            "Counter with less, or decline."
        )
    listing.quantity -= quantity
    if listing.quantity == 0:
        listing.status = Listing.Status.SOLD
    listing.save(update_fields=["quantity", "status", "updated_at"])


def _give_back(order: Order) -> None:
    if order.for_hire or order.listing_id is None:
        return
    listing = Listing.objects.select_for_update().get(pk=order.listing_id)
    listing.quantity += order.quantity
    if listing.status == Listing.Status.SOLD:
        listing.status = Listing.Status.AVAILABLE
    listing.save(update_fields=["quantity", "status", "updated_at"])


def _complete_if_done(order: Order) -> None:
    if order.handed_over and order.paid_method:
        order.status = Order.Status.COMPLETED
        _event(order, Side.SELLER, Kind.COMPLETED)


ACTIONS = ("accept", "counter", "decline", "cancel", "hand-over", "paid", "message")


@transaction.atomic
def act(order: Order, user, action: str, data: dict) -> Order:
    """One step on the order by its buyer or seller. Raises ValidationError
    (400) when it isn't theirs to take now."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    side = side_of(order, user)
    if side is None:
        raise PermissionError("Only the buyer and seller can change this order.")
    status = order.status
    text = (data.get("text") or "").strip()
    S = Order.Status

    if action == "message":
        if not text:
            raise serializers.ValidationError({"text": ["Write a message."]})
        _event(order, side, Kind.MESSAGE, text)

    elif action == "accept":
        if status == S.PLACED and side == Side.SELLER:
            _set_aside(order, order.quantity)
        elif status == S.COUNTERED and side == Side.BUYER:
            _set_aside(order, order.counter_quantity)
            order.quantity, order.price_per_unit = order.counter_quantity, order.counter_price
            order.counter_quantity = order.counter_price = None
        else:
            raise _problem("This order can't be accepted now.")
        order.status = S.ACCEPTED
        _event(order, side, Kind.ACCEPTED)

    elif action == "counter":
        if not (status == S.PLACED and side == Side.SELLER):
            raise _problem("Only the seller can counter a new order.")
        terms = CounterSerializer(data=data)
        terms.is_valid(raise_exception=True)
        order.counter_quantity = terms.validated_data["quantity"]
        order.counter_price = terms.validated_data["price_per_unit"]
        order.status = S.COUNTERED
        _event(order, side, Kind.COUNTERED, text)

    elif action == "decline":
        if not (status == S.PLACED and side == Side.SELLER):
            raise _problem("Only the seller can decline a new order.")
        order.status = S.DECLINED
        _event(order, side, Kind.DECLINED, text)

    elif action == "cancel":
        if status in (S.PLACED, S.COUNTERED) and side == Side.BUYER:
            pass
        elif status == S.ACCEPTED and not order.handed_over:
            _give_back(order)
        else:
            raise _problem("This order can't be cancelled now.")
        order.counter_quantity = order.counter_price = None
        order.status = S.CANCELLED
        _event(order, side, Kind.CANCELLED, text)

    elif action == "hand-over":
        if not (status == S.ACCEPTED and side == Side.SELLER and not order.handed_over):
            raise _problem("Only the seller marks an accepted order handed over.")
        order.handed_over = True
        _event(order, side, Kind.HANDED_OVER)
        _complete_if_done(order)

    elif action == "paid":
        if not (status == S.ACCEPTED and side == Side.SELLER and not order.paid_method):
            raise _problem("Only the seller marks an accepted order paid.")
        method = data.get("method")
        if method not in Order.Payment.values:
            raise serializers.ValidationError({"method": ["Cash or mobile money?"]})
        order.paid_method, order.paid_on = method, timezone.localdate()
        _event(order, side, Kind.PAID)
        _complete_if_done(order)

    else:
        raise serializers.ValidationError({"action": [f"One of: {', '.join(ACTIONS)}."]})

    order.save()
    return order


@transaction.atomic
def listing_taken_down(listing: Listing) -> None:
    """Orders not accepted yet end with the listing; accepted ones keep their copy."""
    for order in listing.orders.filter(status__in=(Order.Status.PLACED, Order.Status.COUNTERED)):
        order.status = Order.Status.CANCELLED
        order.counter_quantity = order.counter_price = None
        order.save()
        _event(order, Side.SELLER, Kind.CANCELLED, "The listing was taken down.")


class CounterSerializer(serializers.Serializer):
    quantity = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000")
    )
    price_per_unit = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000000")
    )
