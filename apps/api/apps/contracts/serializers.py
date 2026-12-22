from decimal import Decimal

from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers

from apps.network import options

from . import services
from .models import Contract, ContractEvent, Delivery, Post, Share

QUANTITY = {"max_digits": 12, "decimal_places": 2, "min_value": Decimal("0.01")}
PRICE = {
    "max_digits": 14,
    "decimal_places": 2,
    "min_value": Decimal("0.01"),
    "max_value": Decimal("1000000000"),
}


def crop_label(code: str) -> str:
    return dict(options.CROPS).get(code, "")


def _number(value: Decimal) -> str:
    return f"{value.quantize(Decimal('0.01'))}"


class PostSerializer(serializers.ModelSerializer):
    """A post to buy or to sell, with how much agreed contracts take up; for
    anyone else, their open offer or contract on it; for its owner, how many
    offers wait."""

    quantity = serializers.DecimalField(**QUANTITY, max_value=Decimal("1000000"))
    price_per_unit = serializers.DecimalField(**PRICE)
    # Who sells, for an account that's both a farmer and a cooperative manager.
    supplier_kind = serializers.ChoiceField(
        choices=Contract.SupplierKind.choices, required=False, write_only=True
    )
    crop_label = serializers.SerializerMethodField()
    taken = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    my_contract = serializers.SerializerMethodField()
    offers_waiting = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = [
            "id",
            "side",
            "owner_name",
            "owner_kind",
            "supplier_kind",
            "crop",
            "crop_label",
            "quantity",
            "unit",
            "grade",
            "price_per_unit",
            "currency",
            "deliver_by",
            "place",
            "region",
            "note",
            "status",
            "taken",
            "is_mine",
            "my_contract",
            "offers_waiting",
            "created_at",
        ]
        read_only_fields = ["owner_name", "owner_kind", "currency", "status", "created_at"]
        # Where the poster is, unless they say.
        extra_kwargs = {"region": {"required": False}, "note": {"required": False}}

    def _viewer(self):
        return self.context["request"].user

    def get_crop_label(self, post) -> str:
        return crop_label(post.crop)

    def get_taken(self, post) -> str:
        value = getattr(post, "taken_quantity", None)
        return _number(value if value is not None else services.taken(post))

    def get_is_mine(self, post) -> bool:
        return post.owner_id == self._viewer().pk

    def get_my_contract(self, post) -> int | None:
        viewer = self._viewer()
        if post.owner_id == viewer.pk:
            return None
        return (
            post.contracts.filter(Q(buyer=viewer) | Q(supplier=viewer), status__in=Contract.OPEN)
            .values_list("id", flat=True)
            .first()
        )

    def get_offers_waiting(self, post) -> int | None:
        if post.owner_id != self._viewer().pk:
            return None
        return post.contracts.filter(status=Contract.Status.OFFERED).count()

    def validate_crop(self, value):
        if value not in options.codes(options.CROPS):
            raise serializers.ValidationError("Choose a crop from the list.")
        return value

    def validate_deliver_by(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError("Choose a date from today on.")
        return value


class OfferSerializer(serializers.Serializer):
    post = serializers.IntegerField()
    quantity = serializers.DecimalField(**QUANTITY, max_value=Decimal("1000000"))
    # The offer's price; the post's when left out.
    price_per_unit = serializers.DecimalField(**PRICE, required=False)
    deliver_by = serializers.DateField(required=False)
    supplier_kind = serializers.ChoiceField(choices=Contract.SupplierKind.choices, required=False)
    # A buyer answering a post to sell says where it goes.
    delivery_place = serializers.CharField(max_length=150, required=False, allow_blank=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate_deliver_by(self, value):
        if value < timezone.localdate():
            raise serializers.ValidationError("Choose a date from today on.")
        return value


class EventSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()

    class Meta:
        model = ContractEvent
        fields = ["id", "by", "kind", "text", "name", "created_at"]

    def get_name(self, event) -> str:
        contract = event.contract
        if event.by == ContractEvent.Side.SUPPLIER:
            return contract.supplier_name
        return contract.buyer_name


class DeliverySerializer(serializers.ModelSerializer):
    amount = serializers.SerializerMethodField()

    class Meta:
        model = Delivery
        fields = [
            "id",
            "quantity",
            "delivered_on",
            "note",
            "amount",
            "received_at",
            "paid_method",
            "paid_on",
            "payment_confirmed_at",
        ]

    def get_amount(self, delivery) -> str:
        return _number(delivery.amount)


class ShareSerializer(serializers.ModelSerializer):
    class Meta:
        model = Share
        fields = ["farmer", "farmer_name", "quantity"]


class ContractSerializer(serializers.ModelSerializer):
    """A contract as its buyer, its supplier or a member with a share sees
    it: `side` is the viewer's (buyer, supplier or member), `turn` whose move
    it is, `phone` the other side's number once agreed. Members see their own
    share only."""

    crop_label = serializers.SerializerMethodField()
    value = serializers.SerializerMethodField()
    delivered = serializers.SerializerMethodField()
    received = serializers.SerializerMethodField()
    side = serializers.SerializerMethodField()
    turn = serializers.SerializerMethodField()
    shares = serializers.SerializerMethodField()
    phone = serializers.SerializerMethodField()
    deliveries = DeliverySerializer(many=True, read_only=True)
    events = EventSerializer(many=True, read_only=True)

    class Meta:
        model = Contract
        fields = [
            "id",
            "post",
            "offered_by",
            "buyer_name",
            "supplier_name",
            "supplier_kind",
            "crop",
            "crop_label",
            "unit",
            "grade",
            "currency",
            "quantity",
            "price_per_unit",
            "value",
            "deliver_by",
            "delivery_place",
            "delivery_region",
            "buyer_signed_at",
            "supplier_signed_at",
            "status",
            "delivered",
            "received",
            "side",
            "turn",
            "shares",
            "phone",
            "deliveries",
            "events",
            "created_at",
            "updated_at",
        ]

    def _viewer(self):
        return self.context["request"].user

    def get_crop_label(self, contract) -> str:
        return crop_label(contract.crop)

    def get_value(self, contract) -> str:
        return _number(contract.value)

    def get_delivered(self, contract) -> str:
        return _number(services.delivered(contract))

    def get_received(self, contract) -> str:
        return _number(services.received(contract))

    def get_side(self, contract) -> str | None:
        side = services.side_of(contract, self._viewer())
        if side is None and services.is_member_of(contract, self._viewer()):
            return "member"
        return side

    def get_turn(self, contract) -> str | None:
        return services.turn_of(contract)

    def get_phone(self, contract) -> str | None:
        """The other side's number, once there's an agreement to talk about."""
        side = services.side_of(contract, self._viewer())
        if side is None or contract.status not in Contract.AGREED:
            return None
        other = contract.supplier if side == "buyer" else contract.buyer
        return other.phone_number or None

    def get_shares(self, contract) -> list[dict]:
        shares = contract.shares.all()
        if self.get_side(contract) == "member":
            shares = [s for s in shares if s.farmer.user_id == self._viewer().pk]
        return ShareSerializer(shares, many=True).data
