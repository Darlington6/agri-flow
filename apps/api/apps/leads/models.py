"""Demo requests from the public site's "Request a demo" form
(apps/site/src/views/RequestDemoView.astro). The privacy notice's "Demo
requests" section says what's kept and why: only to respond and arrange the
demo.
"""

from django.db import models


class DemoRequest(models.Model):
    class Role(models.TextChoices):
        # The form's choices (apps/site i18n: requestDemo.form.roles).
        BUYER = "buyer", "Food buyer"
        FARMER_GROUP = "farmerGroup", "Farmer or farmer group"
        PARTNER = "partner", "Field agent or transporter"
        OTHER = "other", "Other"

    name = models.CharField(max_length=120)
    organisation = models.CharField(max_length=160)
    role = models.CharField(max_length=20, choices=Role.choices)
    country = models.CharField(max_length=5, help_text="ISO 3166-1 alpha-2, or 'other'")
    email = models.EmailField(max_length=200)
    phone = models.CharField(max_length=40, blank=True)
    message = models.TextField(max_length=2000, blank=True)
    locale = models.CharField(max_length=5, blank=True, help_text="The site language it came from")
    created_at = models.DateTimeField(auto_now_add=True)

    # For the team: who has been answered.
    handled = models.BooleanField(default=False)
    notes = models.TextField(blank=True, help_text="Only staff see this")

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.name}, {self.organisation}"
