from django.conf import settings
from django.db.models import Count, Q
from rest_framework import serializers

from apps.identity.models import Role
from apps.network.models import CooperativeProfile, FarmerProfile

from .models import Listing, ListingMedia

# ISO 4217, for the countries AgriFlow plans to work in first (as the apps'
# lib/market.ts). A listing is priced in its seller's country's currency.
CURRENCY_BY_COUNTRY = {
    "BI": "BIF",
    "CD": "CDF",
    "ET": "ETB",
    "GH": "GHS",
    "KE": "KES",
    "MW": "MWK",
    "NG": "NGN",
    "RW": "RWF",
    "TZ": "TZS",
    "UG": "UGX",
    "ZA": "ZAR",
    "ZM": "ZMW",
}

NOT_A_SELLER = "Only farmers and cooperatives sell on the marketplace."


class NotASeller(Exception):
    pass


def currency_for(country: str) -> str:
    return CURRENCY_BY_COUNTRY.get((country or "").upper(), "USD")


def seller_for(user, kind: str | None = None) -> dict:
    """Who the account sells as: its cooperative (for a manager) or its farm.
    `kind` picks one when it has both."""
    cooperative = CooperativeProfile.objects.filter(user=user).first()
    farm = FarmerProfile.objects.filter(user=user).first()
    if cooperative and kind != Listing.SellerKind.FARMER:
        return {
            "kind": Listing.SellerKind.COOPERATIVE,
            "region": cooperative.region,
            "district": cooperative.district,
        }
    if farm:
        return {"kind": Listing.SellerKind.FARMER, "region": farm.region, "district": farm.district}
    raise NotASeller(NOT_A_SELLER)


def is_staff(user) -> bool:
    return (
        user.is_staff
        or user.roles.filter(slug__in=(Role.PLATFORM_ADMIN, Role.SUPER_ADMIN)).exists()
    )


def can_change(user, listing: Listing) -> bool:
    """Its seller, or staff (to take something down)."""
    return listing.seller_id == user.pk or is_staff(user)


def seller_name(listing: Listing) -> str:
    if listing.seller_kind == Listing.SellerKind.COOPERATIVE:
        cooperative = CooperativeProfile.objects.filter(user_id=listing.seller_id).first()
        if cooperative:
            return cooperative.name
    return listing.seller.display_name or "A farmer"


def browse(user, params):
    """Listings in the viewer's country, filtered like the apps' marketplace,
    and how many each category holds with the other filters (for the tabs)."""
    listings = Listing.objects.filter(country=user.country)
    if params.get("crop"):
        listings = listings.filter(crop=params["crop"])
    if params.get("region"):
        listings = listings.filter(region=params["region"])
    if params.get("mine") in ("1", "true"):
        listings = listings.filter(seller=user)
    if params.get("include_sold") not in ("1", "true"):
        listings = listings.exclude(status=Listing.Status.SOLD)
    for word in (params.get("search") or "").split()[:8]:
        listings = listings.filter(
            Q(title__icontains=word)
            | Q(description__icontains=word)
            | Q(other_kind__icontains=word)
            | Q(district__icontains=word)
            | Q(region__icontains=word)
            | Q(crop__icontains=word)
            | Q(seller__display_name__icontains=word)
        )
    rows = listings.order_by().values("category").annotate(n=Count("id"))
    counts = {row["category"]: row["n"] for row in rows}
    counts["all"] = sum(counts.values())
    if params.get("category"):
        listings = listings.filter(category=params["category"])
    order = {"price-low": "price_per_unit", "price-high": "-price_per_unit"}.get(
        params.get("sort"), "-created_at"
    )
    listings = (
        listings.select_related("seller")
        .prefetch_related("media")
        .annotate(interest_count=Count("interests"))
        .order_by(order, "-id")
    )
    return listings, counts


PHOTO_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}
VIDEO_TYPES = {"video/mp4", "video/quicktime", "video/webm"}


def add_media(listing: Listing, upload) -> ListingMedia:
    """A photo or the video, where uploads are on, within the limits the
    apps show (they shrink photos first, so these are generous)."""
    if not settings.LISTING_MEDIA_UPLOADS:
        raise serializers.ValidationError({"file": ["Photo uploads aren't switched on here yet."]})
    if upload.content_type in PHOTO_TYPES:
        kind, limit, most = ListingMedia.Kind.IMAGE, settings.LISTING_PHOTO_MAX_BYTES, 8
    elif upload.content_type in VIDEO_TYPES:
        kind, limit, most = ListingMedia.Kind.VIDEO, settings.LISTING_VIDEO_MAX_BYTES, 1
    else:
        raise serializers.ValidationError(
            {"file": ["Send a photo (JPEG, PNG, WebP or HEIC) or a video (MP4, MOV or WebM)."]}
        )
    if upload.size > limit:
        raise serializers.ValidationError(
            {"file": [f"That's larger than {limit // (1024 * 1024)} MB."]}
        )
    if listing.media.filter(kind=kind).count() >= most:
        full = "Up to 8 photos." if kind == ListingMedia.Kind.IMAGE else "One video per listing."
        raise serializers.ValidationError({"file": [full]})
    last = listing.media.order_by("-position").first()
    return ListingMedia.objects.create(
        listing=listing, kind=kind, file=upload, position=(last.position + 1) if last else 0
    )


def reorder(listing: Listing, ids: list[int]) -> None:
    """Puts the media in this order (the first is the cover)."""
    media = {m.pk: m for m in listing.media.all()}
    if sorted(ids) != sorted(media):
        raise serializers.ValidationError({"order": ["List every photo and video once."]})
    for position, pk in enumerate(ids):
        if media[pk].position != position:
            media[pk].position = position
            media[pk].save(update_fields=["position"])
