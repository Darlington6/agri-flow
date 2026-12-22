from django.urls import path

from . import views

urlpatterns = [
    path("contracts/posts/", views.PostListView.as_view(), name="contract-posts"),
    path("contracts/posts/<int:post_id>/", views.PostDetailView.as_view(), name="contract-post"),
    path("contracts/", views.ContractListView.as_view(), name="contracts"),
    path("contracts/<int:contract_id>/", views.ContractDetailView.as_view(), name="contract"),
    path(
        "contracts/<int:contract_id>/actions/",
        views.ContractActionView.as_view(),
        name="contract-actions",
    ),
]
