from django.urls import path

from . import views

urlpatterns = [
    path("market/listings/", views.ListingListView.as_view(), name="listings"),
    path("market/listings/<int:listing_id>/", views.ListingDetailView.as_view(), name="listing"),
    path(
        "market/listings/<int:listing_id>/media/",
        views.ListingMediaView.as_view(),
        name="listing-media",
    ),
    path(
        "market/listings/<int:listing_id>/media/order/",
        views.ListingMediaOrderView.as_view(),
        name="listing-media-order",
    ),
    path(
        "market/listings/<int:listing_id>/media/<int:media_id>/",
        views.ListingMediaItemView.as_view(),
        name="listing-media-item",
    ),
    path(
        "market/listings/<int:listing_id>/interest/",
        views.ListingInterestView.as_view(),
        name="listing-interest",
    ),
]
