from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import Listing, ListingInterest
from .serializers import InterestSerializer, ListingSerializer

MAX_RESULTS = 200


def _listing(request, listing_id: int) -> Listing:
    """A listing in the viewer's country (others aren't theirs to see)."""
    return get_object_or_404(
        Listing.objects.select_related("seller").prefetch_related("media"),
        pk=listing_id,
        country=request.user.country,
    )


def _forbidden(message: str) -> Response:
    return Response({"detail": message}, status=status.HTTP_403_FORBIDDEN)


class ListingListView(APIView):
    """GET: what's for sale in the viewer's country (?category=&crop=&region=
    &search=&sort=newest|price-low|price-high&include_sold=1&mine=1).
    POST: a farmer or cooperative lists something."""

    def get(self, request):
        listings, counts = services.browse(request.user, request.query_params)
        context = {"request": request, "country": request.user.country}
        return Response(
            {
                "can_sell": _can_sell(request.user),
                "counts": counts,
                "listings": ListingSerializer(
                    listings[:MAX_RESULTS], many=True, context=context
                ).data,
            }
        )

    def post(self, request):
        try:
            seller = services.seller_for(request.user, request.data.get("seller_kind"))
        except services.NotASeller as exc:
            return _forbidden(str(exc))
        data = request.data.copy()
        data.setdefault("region", seller["region"])
        data.setdefault("district", seller["district"])
        context = {"request": request, "country": request.user.country}
        serializer = ListingSerializer(data=data, context=context)
        serializer.is_valid(raise_exception=True)
        listing = serializer.save(
            seller=request.user,
            seller_kind=seller["kind"],
            country=request.user.country,
            currency=services.currency_for(request.user.country),
        )
        return Response(
            ListingSerializer(listing, context=context).data, status=status.HTTP_201_CREATED
        )


def _can_sell(user) -> bool:
    try:
        services.seller_for(user)
    except services.NotASeller:
        return False
    return True


class ListingDetailView(APIView):
    """GET one listing; PATCH or DELETE it (its seller, or staff)."""

    def get(self, request, listing_id: int):
        listing = _listing(request, listing_id)
        context = {"request": request, "country": request.user.country}
        return Response(ListingSerializer(listing, context=context).data)

    def patch(self, request, listing_id: int):
        listing = _listing(request, listing_id)
        if not services.can_change(request.user, listing):
            return _forbidden("Only its seller can change this listing.")
        context = {"request": request, "country": listing.country}
        serializer = ListingSerializer(listing, data=request.data, partial=True, context=context)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(ListingSerializer(_listing(request, listing_id), context=context).data)

    def delete(self, request, listing_id: int):
        listing = _listing(request, listing_id)
        if not services.can_change(request.user, listing):
            return _forbidden("Only its seller can delete this listing.")
        for media in listing.media.all():
            media.file.delete(save=False)
        listing.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ListingMediaView(APIView):
    """POST (multipart `file`): adds a photo or the video. PUT {order: [ids]}:
    reorders them, the first being the cover."""

    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, listing_id: int):
        listing = _listing(request, listing_id)
        if not services.can_change(request.user, listing):
            return _forbidden("Only its seller can add photos.")
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"file": ["Choose a photo or video."]}, status=400)
        services.add_media(listing, upload)
        context = {"request": request, "country": listing.country}
        return Response(
            ListingSerializer(_listing(request, listing_id), context=context).data,
            status=status.HTTP_201_CREATED,
        )


class ListingMediaOrderView(APIView):
    def put(self, request, listing_id: int):
        listing = _listing(request, listing_id)
        if not services.can_change(request.user, listing):
            return _forbidden("Only its seller can change the photos.")
        ids = request.data.get("order")
        if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
            return Response({"order": ["Send the ids in order."]}, status=400)
        services.reorder(listing, ids)
        context = {"request": request, "country": listing.country}
        return Response(ListingSerializer(_listing(request, listing_id), context=context).data)


class ListingMediaItemView(APIView):
    def delete(self, request, listing_id: int, media_id: int):
        listing = _listing(request, listing_id)
        if not services.can_change(request.user, listing):
            return _forbidden("Only its seller can remove photos.")
        media = get_object_or_404(listing.media, pk=media_id)
        media.file.delete(save=False)
        media.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ListingInterestView(APIView):
    """POST {quantity?, message?}: tells the seller you're interested (again
    updates it). GET: everyone interested, for the seller only."""

    def get(self, request, listing_id: int):
        listing = _listing(request, listing_id)
        if not services.can_change(request.user, listing):
            return _forbidden("Only its seller sees who's interested.")
        interests = listing.interests.select_related("user")
        return Response(InterestSerializer(interests, many=True).data)

    def post(self, request, listing_id: int):
        listing = _listing(request, listing_id)
        if listing.seller_id == request.user.pk:
            return Response({"detail": "This is your own listing."}, status=400)
        if listing.status == Listing.Status.SOLD:
            return Response({"detail": "This has been sold."}, status=400)
        current = ListingInterest.objects.filter(listing=listing, user=request.user).first()
        serializer = InterestSerializer(current, data=request.data, partial=current is not None)
        serializer.is_valid(raise_exception=True)
        interest = serializer.save(listing=listing, user=request.user)
        return Response(
            InterestSerializer(interest).data,
            status=status.HTTP_200_OK if current else status.HTTP_201_CREATED,
        )
