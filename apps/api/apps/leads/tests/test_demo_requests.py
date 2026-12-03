import pytest
from django.core import mail
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.identity.models import User
from apps.leads.models import DemoRequest
from apps.leads.views import DemoRequestThrottle

pytestmark = pytest.mark.django_db

URL = "/api/v1/leads/demo-requests/"
TEAM = ["team@agriflow.test"]


def form(**fields):
    # What apps/site/src/lib/demoRequest.ts sends.
    return {
        "name": "Didier Habimana",
        "organisation": "Kigali Fresh Foods",
        "role": "buyer",
        "country": "RW",
        "email": "Didier@Example.com ",
        "phone": "+250 788 123 456",
        "message": "Potato contracts for next season.",
        "consent": True,
        "locale": "en",
        **fields,
    }


@pytest.fixture(autouse=True)
def team(settings):
    settings.DEMO_REQUEST_TO = TEAM
    cache.clear()  # throttle counts


def send(**fields):
    return APIClient().post(URL, form(**fields), format="json")


def test_saves_the_request_and_emails_the_team_and_the_person():
    response = send()

    assert response.status_code == 201
    demo = DemoRequest.objects.get()
    assert demo.email == "didier@example.com"
    assert demo.organisation == "Kigali Fresh Foods"
    assert not demo.handled

    to_team, thanks = mail.outbox
    assert to_team.to == TEAM
    assert to_team.reply_to == ["didier@example.com"]  # reply goes straight to them
    assert to_team.subject == "Demo request: Kigali Fresh Foods (Food buyer)"
    assert "Potato contracts for next season." in to_team.body
    assert f"/admin/leads/demorequest/{demo.pk}/change/" in to_team.body

    assert thanks.to == ["didier@example.com"]
    assert thanks.subject == "Thanks for your interest in AgriFlow"
    assert "Thanks, Didier Habimana" in thanks.alternatives[0][0]


def test_needs_no_account():
    # The site's visitors aren't signed in; a stale token mustn't matter either.
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION="Bearer not-a-token")
    assert client.post(URL, form(), format="json").status_code == 201


def test_optional_fields_can_be_left_out():
    response = send(phone="", message="", locale="")
    assert response.status_code == 201


@pytest.mark.parametrize(
    "fields, field",
    [
        ({"consent": False}, "consent"),
        ({"role": "investor"}, "role"),
        ({"country": "Rwanda"}, "country"),
        ({"country": "rw"}, "country"),
        ({"email": "not-an-email"}, "email"),
        ({"name": ""}, "name"),
        ({"organisation": ""}, "organisation"),
        ({"message": "x" * 2001}, "message"),
    ],
)
def test_refuses_what_the_form_wouldnt_send(fields, field):
    response = send(**fields)

    assert response.status_code == 400
    assert field in response.json()
    assert not DemoRequest.objects.exists()
    assert not mail.outbox


def test_other_country_is_allowed():
    assert send(country="other").status_code == 201


def test_a_filled_spam_trap_looks_sent_but_saves_and_sends_nothing():
    response = send(website="https://spam.example")

    assert response.status_code == 201
    assert not DemoRequest.objects.exists()
    assert not mail.outbox


def test_one_thank_you_a_day_per_address():
    send()
    send(message="Also avocados.")

    assert DemoRequest.objects.count() == 2
    assert [m.to for m in mail.outbox] == [TEAM, ["didier@example.com"], TEAM]


def test_saved_even_when_no_team_address_is_set(settings, caplog):
    settings.DEMO_REQUEST_TO = []

    assert send().status_code == 201
    assert DemoRequest.objects.exists()
    assert [m.to for m in mail.outbox] == [["didier@example.com"]]
    assert "DEMO_REQUEST_TO isn't set" in caplog.text


def test_saved_even_when_email_fails(monkeypatch):
    def broken(*args, **kwargs):
        raise ConnectionError("Brevo is down")

    monkeypatch.setattr("django.core.mail.message.EmailMessage.send", broken)

    assert send().status_code == 201
    assert DemoRequest.objects.exists()


def test_limited_per_caller(monkeypatch):
    # DRF reads the rates once, when the throttle class is defined.
    monkeypatch.setattr(DemoRequestThrottle, "THROTTLE_RATES", {"demo_request": "2/hour"})

    assert send().status_code == 201
    assert send().status_code == 201
    assert send().status_code == 429


def test_staff_see_requests_in_the_admin():
    send()
    staff = User.objects.create_superuser(
        phone_number="+250788000111", password="a-long-passphrase"
    )
    client = APIClient()
    client.force_login(staff)

    page = client.get("/admin/leads/demorequest/")

    assert page.status_code == 200
    assert b"Kigali Fresh Foods" in page.content
