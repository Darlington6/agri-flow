from django.db.models import Case, IntegerField, Q, Value, When
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.market.services import is_staff
from apps.network.models import CooperativeProfile, Membership

from . import services
from .models import Contract, Post
from .serializers import ContractSerializer, OfferSerializer, PostSerializer

MAX_RESULTS = 200


def _forbidden(message: str) -> Response:
    return Response({"detail": message}, status=status.HTTP_403_FORBIDDEN)


def _contracts():
    return Contract.objects.select_related("buyer", "supplier").prefetch_related(
        "deliveries", "events", "shares__farmer"
    )


def _can(user) -> dict:
    return {"can_buy": services.is_buyer(user), "can_sell": services.can_supply(user)}


class PostListView(APIView):
    """GET: open posts in the viewer's country (?side=buy|sell, ?crop=), or
    ?mine=1 the viewer's own. POST: a buyer posts what they're looking to
    buy (side buy), or a farmer or cooperative what they're looking to sell
    (side sell)."""

    def get(self, request):
        posts = services.posts_for(request.user, request.query_params)
        return Response(
            {
                **_can(request.user),
                "posts": PostSerializer(
                    posts[:MAX_RESULTS], many=True, context={"request": request}
                ).data,
            }
        )

    def post(self, request):
        form = PostSerializer(data=request.data, context={"request": request})
        form.is_valid(raise_exception=True)
        try:
            post = services.create_post(request.user, form.validated_data)
        except PermissionError as exc:
            return _forbidden(str(exc))
        return Response(
            PostSerializer(post, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class PostDetailView(APIView):
    """GET: one post in the viewer's country, with its offers and contracts
    for its owner. PATCH {status: closed}: the owner closes it."""

    def _post(self, request, post_id: int) -> Post:
        return get_object_or_404(Post, pk=post_id, country=request.user.country)

    def get(self, request, post_id: int):
        post = self._post(request, post_id)
        if post.status == Post.Status.CLOSED and post.owner_id != request.user.pk:
            raise Http404
        body = PostSerializer(post, context={"request": request}).data
        if post.owner_id == request.user.pk:
            body["contracts"] = ContractSerializer(
                _contracts().filter(post=post), many=True, context={"request": request}
            ).data
        return Response(body)

    def patch(self, request, post_id: int):
        post = self._post(request, post_id)
        if post.owner_id != request.user.pk:
            return _forbidden("Only whoever posted it can close it.")
        if request.data.get("status") != Post.Status.CLOSED:
            return Response(
                {"status": ["Only closing is possible."]}, status=status.HTTP_400_BAD_REQUEST
            )
        post = services.close_post(post)
        return Response(PostSerializer(post, context={"request": request}).data)


class ContractListView(APIView):
    """GET: the viewer's contracts and offers (?side=buying|supplying|member),
    those waiting on them first. POST: an offer on someone else's post."""

    def get(self, request):
        user = request.user
        side = request.query_params.get("side")
        mine = {
            "buying": Q(buyer=user),
            "supplying": Q(supplier=user),
            "member": Q(shares__farmer__user=user),
        }.get(side, Q(buyer=user) | Q(supplier=user) | Q(shares__farmer__user=user))
        contracts = _contracts().filter(mine).distinct()
        offered, signing = Contract.Status.OFFERED, Contract.Status.SIGNING
        waiting = Case(
            When(status=offered, offered_by="supplier", buyer=user, then=Value(0)),
            When(status=offered, offered_by="buyer", supplier=user, then=Value(0)),
            When(status=signing, offered_by="supplier", supplier=user, then=Value(0)),
            When(status=signing, offered_by="buyer", buyer=user, then=Value(0)),
            When(status=Contract.Status.ACTIVE, then=Value(1)),
            default=Value(2),
            output_field=IntegerField(),
        )
        contracts = contracts.annotate(waiting=waiting).order_by("waiting", "-updated_at")
        return Response(
            {
                **_can(user),
                "contracts": ContractSerializer(
                    contracts[:MAX_RESULTS], many=True, context={"request": request}
                ).data,
            }
        )

    def post(self, request):
        form = OfferSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        post = get_object_or_404(Post, pk=form.validated_data["post"], country=request.user.country)
        try:
            contract = services.offer(request.user, post, form.validated_data)
        except PermissionError as exc:
            return _forbidden(str(exc))
        return Response(
            ContractSerializer(contract, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


def _visible_contract(request, contract_id: int) -> Contract:
    """The buyer, the supplier, a member with a share, or staff; else 404."""
    contract = get_object_or_404(_contracts(), pk=contract_id)
    user = request.user
    if services.side_of(contract, user) or services.is_member_of(contract, user) or is_staff(user):
        return contract
    raise Http404


class ContractDetailView(APIView):
    """GET: one contract. Its cooperative supplier also gets `members`, the
    confirmed members it can share it among."""

    def get(self, request, contract_id: int):
        contract = _visible_contract(request, contract_id)
        body = ContractSerializer(contract, context={"request": request}).data
        if (
            contract.supplier_id == request.user.pk
            and contract.supplier_kind == Contract.SupplierKind.COOPERATIVE
        ):
            cooperative = CooperativeProfile.objects.filter(user=request.user).first()
            body["members"] = [
                {"farmer": m.farmer_id, "name": m.farmer.user.display_name or "A member"}
                for m in Membership.objects.filter(
                    cooperative=cooperative, status=Membership.Status.CONFIRMED
                ).select_related("farmer__user")
            ]
        return Response(body)


class ContractActionView(APIView):
    """POST {action, ...}: one step by the buyer or the supplier (see
    services.ACTIONS). Staff see contracts without changing them."""

    def post(self, request, contract_id: int):
        contract = _visible_contract(request, contract_id)
        try:
            contract = services.act(
                contract, request.user, str(request.data.get("action", "")), request.data
            )
        except PermissionError as exc:
            return _forbidden(str(exc))
        contract = _contracts().get(pk=contract.pk)
        return Response(ContractSerializer(contract, context={"request": request}).data)
