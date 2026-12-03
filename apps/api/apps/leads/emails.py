"""The two emails a demo request sends: one to the team (DEMO_REQUEST_TO),
replying to the person, and a short thank-you to the person. Failures are
logged, never raised: the request is saved either way, and staff see it in
the admin.
"""

import logging
from datetime import timedelta

from django.conf import settings
from django.core.mail import EmailMessage, send_mail
from django.template.loader import render_to_string
from django.utils import timezone

from .models import DemoRequest

logger = logging.getLogger("agriflow.leads")


def notify_team(demo: DemoRequest, admin_url: str) -> None:
    recipients = settings.DEMO_REQUEST_TO
    if not recipients:
        logger.error(
            "DEMO_REQUEST_TO isn't set: demo request %s was saved but nobody was emailed", demo.pk
        )
        return
    context = {"demo": demo, "admin_url": admin_url}
    try:
        EmailMessage(
            subject=f"Demo request: {demo.organisation} ({demo.get_role_display()})",
            body=render_to_string("leads/email/new_request.txt", context),
            to=recipients,
            reply_to=[demo.email],
        ).send()
    except Exception:
        logger.exception("Couldn't email the team about demo request %s", demo.pk)


def thank(demo: DemoRequest) -> None:
    # Anyone can type any address into the form, so one thank-you a day per
    # address at most: the form can't be used to flood someone's inbox.
    since = timezone.now() - timedelta(days=1)
    earlier = DemoRequest.objects.filter(email=demo.email, created_at__gte=since).exclude(
        pk=demo.pk
    )
    if earlier.exists():
        return
    site = settings.PUBLIC_SITE_URL
    context = {
        "name": demo.name,
        "subject": "Thanks for your interest in AgriFlow",
        "site_url": site,
        "logo_url": f"{site}/email/agriflow-mark-reversed.png",
    }
    try:
        send_mail(
            subject=context["subject"],
            message=render_to_string("leads/email/thanks.txt", context),
            html_message=render_to_string("leads/email/thanks.html", context),
            from_email=None,  # DEFAULT_FROM_EMAIL
            recipient_list=[demo.email],
        )
    except Exception:
        logger.exception("Couldn't send the thank-you for demo request %s", demo.pk)
