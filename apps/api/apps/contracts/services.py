"""Who may take each step on a post or a contract, and what it does."""

from decimal import Decimal

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import serializers

from apps.market.orders import buyer_name
from apps.market.services import NotASeller, currency_for, seller_for
from apps.network.models import BuyerProfile, CooperativeProfile, Membership

from .models import Contract, ContractEvent, Delivery, Post, Share

Side = ContractEvent.Side
Kind = ContractEvent.Kind
S = Contract.Status
ZERO = Decimal("0")

NOT_A_BUYER = "Only buyers can do this. Add the buyer role to your account first."
NOT_A_SUPPLIER = "Only farmers and cooperatives can do this."


def _problem(message: str) -> serializers.ValidationError:
    return serializers.ValidationError({"detail": message})


def is_buyer(user) -> bool:
    return BuyerProfile.objects.filter(user=user).exists()


def can_supply(user) -> bool:
    try:
        seller_for(user)
    except NotASeller:
        return False
    return True


def _buyer(user) -> tuple[str, str]:
    """A buyer's name and region, or PermissionError."""
    profile = BuyerProfile.objects.filter(user=user).first()
    if profile is None:
        raise PermissionError(NOT_A_BUYER)
    return profile.business_name or buyer_name(user), profile.region


def _supplier(user, kind: str | None = None) -> tuple[str, str, str]:
    """A farmer's or cooperative's kind, name and region, or PermissionError."""
    try:
        seller = seller_for(user, kind)
    except NotASeller as exc:
        raise PermissionError(NOT_A_SUPPLIER) from exc
    if seller["kind"] == Contract.SupplierKind.COOPERATIVE:
        profile = CooperativeProfile.objects.get(user=user)
        return seller["kind"], profile.name, profile.region
    return seller["kind"], user.display_name or "A farmer", seller.get("region", "")


# --- Posts ---


def taken(post: Post) -> Decimal:
    """How much of the post agreed contracts take up."""
    total = post.contracts.filter(status__in=Contract.AGREED).aggregate(t=Sum("quantity"))["t"]
    return total or ZERO


def create_post(user, data: dict) -> Post:
    """A buyer's post to buy, or a farmer's or cooperative's to sell."""
    side = data["side"]
    if side == Post.Side.BUY:
        name, region = _buyer(user)
        kind = Post.Kind.BUYER
    else:
        kind, name, region = _supplier(user, data.get("supplier_kind"))
    fields = {k: v for k, v in data.items() if k not in ("region", "supplier_kind")}
    return Post.objects.create(
        owner=user,
        owner_name=name,
        owner_kind=kind,
        currency=currency_for(user.country),
        country=user.country,
        region=data.get("region") or region,
        **fields,
    )


def posts_for(user, params):
    """Open posts in the viewer's country (?side=buy|sell, ?crop=), or with
    ?mine=1 the viewer's own, open and closed."""
    if params.get("mine"):
        posts = Post.objects.filter(owner=user)
    else:
        posts = Post.objects.filter(country=user.country, status=Post.Status.OPEN)
    if params.get("side") in Post.Side.values:
        posts = posts.filter(side=params["side"])
    if params.get("crop"):
        posts = posts.filter(crop=params["crop"])
    return posts.annotate(
        taken_quantity=Sum("contracts__quantity", filter=Q(contracts__status__in=Contract.AGREED))
    )


# --- Contracts ---


def side_of(contract: Contract, user) -> str | None:
    if contract.supplier_id == user.pk:
        return Side.SUPPLIER
    if contract.buyer_id == user.pk:
        return Side.BUYER
    return None


def poster_of(contract: Contract) -> str:
    """The side that posted, which accepts or declines the offer."""
    return Side.BUYER if contract.offered_by == Side.SUPPLIER else Side.SUPPLIER


def is_member_of(contract: Contract, user) -> bool:
    """A cooperative member with a share of it (they see it, without acting)."""
    return any(share.farmer.user_id == user.pk for share in contract.shares.all())


def delivered(contract: Contract) -> Decimal:
    return sum((d.quantity for d in contract.deliveries.all()), ZERO)


def received(contract: Contract) -> Decimal:
    return sum((d.quantity for d in contract.deliveries.all() if d.received_at), ZERO)


def turn_of(contract: Contract) -> str | None:
    """Who has to do something next."""
    if contract.status == S.OFFERED:
        return poster_of(contract)
    if contract.status == S.SIGNING:
        return contract.offered_by
    if contract.status != S.ACTIVE:
        return None
    deliveries = list(contract.deliveries.all())
    if any(not d.received_at or not d.paid_method for d in deliveries):
        return Side.BUYER
    if any(not d.payment_confirmed_at for d in deliveries):
        return Side.SUPPLIER
    return Side.SUPPLIER  # more to deliver


def _event(contract: Contract, by: str, kind: str, text: str = "") -> None:
    ContractEvent.objects.create(
        contract=contract, by=by, kind=kind, text=(text or "").strip()[:500]
    )


@transaction.atomic
def offer(user, post: Post, data: dict) -> Contract:
    """An answer to a post: a farmer or cooperative offering to supply what a
    buyer is looking for, or a buyer offering to take what a farmer or
    cooperative is selling. For part or all of it."""
    if post.side == Post.Side.BUY:
        kind, supplier_name, _ = _supplier(user, data.get("supplier_kind"))
    else:
        offer_buyer_name, offer_buyer_region = _buyer(user)
    post = Post.objects.select_for_update().get(pk=post.pk)
    if post.owner_id == user.pk:
        raise _problem("This is your own post.")
    if post.status != Post.Status.OPEN:
        raise _problem("This post is closed.")
    if post.contracts.filter(Q(buyer=user) | Q(supplier=user), status__in=Contract.OPEN).exists():
        raise _problem("You already have an offer or contract for this. Open it from Contracts.")
    left = post.quantity - taken(post)
    if left <= 0:
        raise _problem("All of this is already taken.")
    if data["quantity"] > left:
        raise serializers.ValidationError(
            {"quantity": [f"Only {left.normalize():f} {post.unit} left."]}
        )
    if post.side == Post.Side.BUY:
        parties = {
            "offered_by": Side.SUPPLIER,
            "buyer_id": post.owner_id,
            "buyer_name": post.owner_name,
            "supplier": user,
            "supplier_kind": kind,
            "supplier_name": supplier_name,
            "delivery_place": post.place,
            "delivery_region": post.region,
        }
    else:
        parties = {
            "offered_by": Side.BUYER,
            "buyer": user,
            "buyer_name": offer_buyer_name,
            "supplier_id": post.owner_id,
            "supplier_kind": post.owner_kind,
            "supplier_name": post.owner_name,
            "delivery_place": data.get("delivery_place") or "",
            "delivery_region": offer_buyer_region,
        }
        if not parties["delivery_place"]:
            raise serializers.ValidationError({"delivery_place": ["Where should it be delivered?"]})
    contract = Contract.objects.create(
        post=post,
        crop=post.crop,
        unit=post.unit,
        grade=post.grade,
        currency=post.currency,
        quantity=data["quantity"],
        price_per_unit=data.get("price_per_unit") or post.price_per_unit,
        deliver_by=data.get("deliver_by") or post.deliver_by,
        **parties,
    )
    _event(contract, parties["offered_by"], Kind.OFFERED, data.get("note", ""))
    return contract


def _agreed(data: dict) -> None:
    if data.get("agree") is not True:
        raise serializers.ValidationError({"agree": ["Tick to agree to these terms."]})


def _delivery(contract: Contract, data: dict) -> Delivery:
    try:
        return contract.deliveries.get(pk=data.get("delivery"))
    except (Delivery.DoesNotExist, ValueError, TypeError):
        raise serializers.ValidationError({"delivery": ["Which delivery?"]}) from None


def _sign(contract: Contract, side: str, now) -> None:
    if side == Side.BUYER:
        contract.buyer_signed_at = now
    else:
        contract.supplier_signed_at = now


def _complete_if_done(contract: Contract) -> None:
    deliveries = list(contract.deliveries.all())
    if (
        deliveries
        and received(contract) >= contract.quantity
        and all(d.payment_confirmed_at for d in deliveries)
    ):
        contract.status = S.COMPLETED
        _event(contract, Side.SUPPLIER, Kind.COMPLETED)


def _set_shares(contract: Contract, rows) -> None:
    if contract.supplier_kind != Contract.SupplierKind.COOPERATIVE:
        raise _problem("Only a cooperative shares its contract among members.")
    if contract.status not in (S.SIGNING, S.ACTIVE):
        raise _problem("Shares are set once the offer is accepted.")
    if not isinstance(rows, list):
        raise serializers.ValidationError({"shares": ["A list of members and quantities."]})
    cooperative = CooperativeProfile.objects.get(user_id=contract.supplier_id)
    members = {
        m.farmer_id: m.farmer
        for m in Membership.objects.filter(
            cooperative=cooperative, status=Membership.Status.CONFIRMED
        ).select_related("farmer__user")
    }
    shares, total = [], ZERO
    for row in rows:
        item = ShareSerializer(data=row)
        item.is_valid(raise_exception=True)
        farmer = members.get(item.validated_data["farmer"])
        if farmer is None:
            raise serializers.ValidationError({"shares": ["Only confirmed members get a share."]})
        if any(s.farmer_id == farmer.pk for s in shares):
            raise serializers.ValidationError({"shares": ["Each member once."]})
        total += item.validated_data["quantity"]
        shares.append(
            Share(
                contract=contract,
                farmer=farmer,
                farmer_name=farmer.user.display_name or "A member",
                quantity=item.validated_data["quantity"],
            )
        )
    if total > contract.quantity:
        raise serializers.ValidationError(
            {"shares": [f"The shares add up to more than {contract.quantity.normalize():f}."]}
        )
    contract.shares.all().delete()
    Share.objects.bulk_create(shares)


ACTIONS = (
    "accept",
    "decline",
    "withdraw",
    "sign",
    "cancel",
    "shares",
    "deliver",
    "receive",
    "paid",
    "confirm-payment",
    "message",
)


@transaction.atomic
def act(contract: Contract, user, action: str, data: dict) -> Contract:
    """One step on the contract by its buyer or supplier. Raises ValidationError
    (400) when it isn't theirs to take now."""
    contract = Contract.objects.select_for_update().get(pk=contract.pk)
    side = side_of(contract, user)
    if side is None:
        raise PermissionError("Only the buyer and the supplier can change this contract.")
    status = contract.status
    text = (data.get("text") or "").strip()
    now = timezone.now()

    if action == "message":
        if not text:
            raise serializers.ValidationError({"text": ["Write a message."]})
        _event(contract, side, Kind.MESSAGE, text)

    elif action == "accept":
        if not (status == S.OFFERED and side == poster_of(contract)):
            raise _problem("Only whoever posted accepts an offer.")
        _agreed(data)
        if contract.post_id:
            post = Post.objects.select_for_update().get(pk=contract.post_id)
            if contract.quantity > post.quantity - taken(post):
                raise _problem(
                    "That's more than is left on your post. Decline it, or close the post."
                )
        _sign(contract, side, now)
        contract.status = S.SIGNING
        _event(contract, side, Kind.ACCEPTED, text)

    elif action == "decline":
        if not (status == S.OFFERED and side == poster_of(contract)):
            raise _problem("Only whoever posted declines an offer.")
        contract.status = S.DECLINED
        _event(contract, side, Kind.DECLINED, text)

    elif action == "withdraw":
        if not (status in (S.OFFERED, S.SIGNING) and side == contract.offered_by):
            raise _problem("An offer can be withdrawn by whoever made it, until it's signed.")
        contract.status = S.WITHDRAWN
        contract.shares.all().delete()
        _event(contract, side, Kind.WITHDRAWN, text)

    elif action == "sign":
        if not (status == S.SIGNING and side == contract.offered_by):
            raise _problem("Whoever made the offer signs, once it's accepted.")
        _agreed(data)
        _sign(contract, side, now)
        contract.status = S.ACTIVE
        _event(contract, side, Kind.SIGNED)

    elif action == "cancel":
        if not (status == S.ACTIVE and not contract.deliveries.exists()):
            raise _problem("A contract can be cancelled only before anything is delivered.")
        if not text:
            raise serializers.ValidationError({"text": ["Say why, for the other side."]})
        contract.status = S.CANCELLED
        _event(contract, side, Kind.CANCELLED, text)

    elif action == "shares":
        if side != Side.SUPPLIER:
            raise _problem("Only the cooperative sets its members' shares.")
        _set_shares(contract, data.get("shares"))
        _event(contract, side, Kind.SHARES)

    elif action == "deliver":
        if not (status == S.ACTIVE and side == Side.SUPPLIER):
            raise _problem("The supplier records deliveries on an active contract.")
        item = DeliverySerializer(data=data)
        item.is_valid(raise_exception=True)
        left = contract.quantity - delivered(contract)
        if item.validated_data["quantity"] > left:
            raise serializers.ValidationError(
                {"quantity": [f"Only {left.normalize():f} {contract.unit} left to deliver."]}
            )
        Delivery.objects.create(contract=contract, **item.validated_data)
        _event(contract, side, Kind.DELIVERED, item.validated_data.get("note", ""))

    elif action == "receive":
        delivery = _delivery(contract, data)
        if not (status == S.ACTIVE and side == Side.BUYER and not delivery.received_at):
            raise _problem("The buyer confirms receiving a delivery, once.")
        delivery.received_at = now
        delivery.save(update_fields=["received_at"])
        _event(contract, side, Kind.RECEIVED)
        _complete_if_done(contract)

    elif action == "paid":
        delivery = _delivery(contract, data)
        if not (status == S.ACTIVE and side == Side.BUYER and not delivery.paid_method):
            raise _problem("The buyer marks a delivery paid, once.")
        method = data.get("method")
        if method not in Delivery.Payment.values:
            raise serializers.ValidationError({"method": ["Cash, mobile money or bank?"]})
        delivery.paid_method, delivery.paid_on = method, timezone.localdate()
        delivery.save(update_fields=["paid_method", "paid_on"])
        _event(contract, side, Kind.PAID)

    elif action == "confirm-payment":
        delivery = _delivery(contract, data)
        if not (
            status == S.ACTIVE
            and side == Side.SUPPLIER
            and delivery.paid_method
            and not delivery.payment_confirmed_at
        ):
            raise _problem("The supplier confirms a payment once the buyer has marked it paid.")
        delivery.payment_confirmed_at = now
        delivery.save(update_fields=["payment_confirmed_at"])
        _event(contract, side, Kind.PAYMENT_CONFIRMED)
        _complete_if_done(contract)

    else:
        raise serializers.ValidationError({"action": [f"One of: {', '.join(ACTIONS)}."]})

    contract.save()
    return contract


@transaction.atomic
def close_post(post: Post) -> Post:
    """No more offers; offers not yet accepted end with it."""
    post.status = Post.Status.CLOSED
    post.save(update_fields=["status", "updated_at"])
    by = Side.BUYER if post.side == Post.Side.BUY else Side.SUPPLIER
    for contract in post.contracts.filter(status=S.OFFERED):
        contract.status = S.DECLINED
        contract.save(update_fields=["status", "updated_at"])
        _event(contract, by, Kind.DECLINED, f"{post.owner_name} closed this post.")
    return post


class ShareSerializer(serializers.Serializer):
    farmer = serializers.IntegerField(help_text="The member's farmer profile id")
    quantity = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000")
    )


class DeliverySerializer(serializers.Serializer):
    quantity = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01"), max_value=Decimal("1000000")
    )
    delivered_on = serializers.DateField()
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)
