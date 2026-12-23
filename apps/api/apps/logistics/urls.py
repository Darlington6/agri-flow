from django.urls import path

from . import views

urlpatterns = [
    path("deliveries/jobs/", views.JobListView.as_view(), name="jobs"),
    path("deliveries/jobs/<int:job_id>/", views.JobDetailView.as_view(), name="job"),
    path(
        "deliveries/jobs/<int:job_id>/actions/", views.JobActionView.as_view(), name="job-actions"
    ),
]
