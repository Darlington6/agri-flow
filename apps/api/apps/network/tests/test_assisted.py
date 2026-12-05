import uuid
from datetime import date

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.compliance.models import AssistedConsent, PersonalDetails
from apps.identity.models import Role, User
from apps.identity.services import request_consent_code, request_otp, verify_otp
from apps.network.admin import FieldAgentAreaForm
from apps.network.models import CooperativeProfile, FarmerProfile, FieldAgentArea, Membership

from .conftest import client_for

pytestmark = pytest.mark.django_db

URL = "/api/v1/network/assisted-farmers/"


def farmer_form(**changes):
    form = {
        "display_name": "Jeanne M.",
        "phone_number": "",
        "personal": {
            "legal_name": "Jeanne Mukamana",
            "date_of_birth": "1980-05-02",
            "gender": "woman",
        },
        "farm": {
            "region": "Northern Province",
            "district": "Musanze",
            "crops": ["irish_potato"],
            "farm_size_hectares": "0.5",
        },
        "consent_method": "paper",
        "signed_paper_form": True,
    }
    form.update(changes)
    return form


@pytest.fixture
def manager(db):
    user = User.objects.create_user(email="manager@example.com", country="RW", language="rw")
    CooperativeProfile.objects.create(
        user=user, name="Abahuzamugambi", region="Northern Province", crops=["irish_potato"]
    )
    return user


@pytest.fixture
def agent(db):
    user = User.objects.create_user(phone_number="+250788000111", country="RW", language="en")
    user.roles.add(Role.objects.get(slug=Role.FIELD_AGENT))
    return user


def test_a_manager_sets_up_a_farmer_without_a_phone_on_a_paper_form(manager):
    response = client_for(manager).post(URL, farmer_form(), format="json")
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Jeanne M."
    assert body["phone_number"] is None
    assert body["cooperative"] == "Abahuzamugambi"
    assert body["consent_method"] == "paper"

    farmer = User.objects.get(pk=body["id"])
    # Managed, set up and agreed, in the manager's country and language.
    assert farmer.managed_by == manager
    assert farmer.needs_onboarding() is False
    assert (farmer.country, farmer.language) == ("RW", "rw")
    assert farmer.roles.filter(slug="farmer").exists()
    assert PersonalDetails.objects.get(user=farmer).legal_name == "Jeanne Mukamana"
    membership = Membership.objects.get(farmer__user=farmer)
    assert membership.status == Membership.Status.CONFIRMED
    assert membership.decided_by == manager
    assert AssistedConsent.objects.get(user=farmer).recorded_by == manager

    assert client_for(manager).get(URL).json()["farmers"][0]["id"] == farmer.pk


def test_by_a_code_the_farmer_reads_out(manager):
    client = client_for(manager)
    sent = client.post(f"{URL}consent-code/", {"phone_number": "+250 788 123 456"}, format="json")
    assert sent.status_code == 202
    code = request_consent_code("+250788123456")  # the latest code counts

    wrong = farmer_form(
        phone_number="+250 788 123 456", consent_method="sms_code", consent_code="000000"
    )
    if code == "000000":
        wrong["consent_code"] = "111111"
    assert client.post(URL, wrong, format="json").status_code == 400
    assert not FarmerProfile.objects.exists()

    form = farmer_form(
        phone_number="+250 788 123 456", consent_method="sms_code", consent_code=code
    )
    response = client.post(URL, form, format="json")
    assert response.status_code == 201
    assert response.json()["phone_number"] == "+250788123456"
    assert AssistedConsent.objects.get().method == "sms_code"


KEY = "6f1c2a1e-6b9b-4c8e-9a51-0d6c7f3b2e10"


def test_the_same_form_sent_twice_sets_up_one_account(manager):
    # A double tap, or a retry after a slow reply (or a failed photo upload).
    client = client_for(manager)
    first = client.post(URL, farmer_form(request_key=KEY), format="json")
    again = client.post(URL, farmer_form(request_key=KEY), format="json")
    assert first.status_code == again.status_code == 201
    assert again.json()["id"] == first.json()["id"]
    assert User.objects.filter(managed_by=manager).count() == 1
    assert len(client.get(URL).json()["farmers"]) == 1

    # Another form (a new key, or none) is another farmer, even with the same name.
    other = client.post(URL, farmer_form(request_key=str(uuid.uuid4())), format="json")
    assert other.json()["id"] != first.json()["id"]
    assert client.post(URL, farmer_form(), format="json").status_code == 201
    assert User.objects.filter(managed_by=manager).count() == 3


def test_a_retry_after_the_code_was_used_returns_the_account(manager):
    code = request_consent_code("+250788123456")
    form = farmer_form(
        phone_number="+250 788 123 456",
        consent_method="sms_code",
        consent_code=code,
        request_key=KEY,
    )
    client = client_for(manager)
    first = client.post(URL, form, format="json")
    # The number now has an account and the code is used, but it's the same form.
    again = client.post(URL, form, format="json")
    assert again.status_code == 201
    assert again.json()["id"] == first.json()["id"]


def test_someone_elses_form_key_isnt_theirs(manager, agent):
    client_for(manager).post(URL, farmer_form(request_key=KEY), format="json")
    response = client_for(agent).post(URL, farmer_form(request_key=KEY), format="json")
    # Not handed someone else's farmer; the key is already taken, so it's refused.
    assert response.status_code == 400
    assert User.objects.filter(managed_by=agent).count() == 0


def test_a_code_needs_a_phone_and_paper_needs_the_tick(manager):
    client = client_for(manager)
    no_phone = client.post(URL, farmer_form(consent_method="sms_code"), format="json")
    assert "consent_method" in no_phone.json()
    unsigned = client.post(URL, farmer_form(signed_paper_form=False), format="json")
    assert "signed_paper_form" in unsigned.json()


def test_the_same_rules_as_signing_up(manager):
    client = client_for(manager)
    minor = farmer_form(
        personal={"legal_name": "Eric H.", "date_of_birth": f"{date.today().year - 15}-01-01"}
    )
    body = client.post(URL, minor, format="json").json()
    assert "guardian_name" in body["personal"]
    no_crops = client.post(
        URL,
        farmer_form(farm={"region": "Northern Province", "district": "Musanze", "crops": []}),
        format="json",
    )
    assert "crops" in no_crops.json()["farm"]
    User.objects.create_user(phone_number="+250788123456")
    taken = client.post(URL, farmer_form(phone_number="+250788123456"), format="json")
    assert "phone_number" in taken.json()
    assert not FarmerProfile.objects.exists()


def test_a_field_agent_chooses_a_cooperative_in_their_country(agent, manager):
    coop = CooperativeProfile.objects.get()
    client = client_for(agent)
    with_coop = client.post(URL, farmer_form(cooperative_id=coop.pk), format="json")
    assert with_coop.json()["cooperative"] == "Abahuzamugambi"
    without = client.post(URL, farmer_form(display_name="Eric H."), format="json")
    assert without.json()["cooperative"] is None

    kenyan = User.objects.create_user(email="ke@example.com", country="KE")
    elsewhere = CooperativeProfile.objects.create(
        user=kenyan, name="Nyeri", region="Central", crops=["tea"]
    )
    assert (
        "cooperative_id"
        in client.post(URL, farmer_form(cooperative_id=elsewhere.pk), format="json").json()
    )


def test_only_managers_and_field_agents(db):
    farmer = User.objects.create_user(email="farmer@example.com", country="RW")
    client = client_for(farmer)
    assert client.get(URL).status_code == 403
    assert client.post(URL, farmer_form(), format="json").status_code == 403
    assert (
        client.post(
            f"{URL}consent-code/", {"phone_number": "+250788123456"}, format="json"
        ).status_code
        == 403
    )


def test_adding_a_phone_then_the_farmer_takes_the_account_over(manager):
    client = client_for(manager)
    farmer_id = client.post(URL, farmer_form(), format="json").json()["id"]
    response = client.post(
        f"{URL}{farmer_id}/phone/", {"phone_number": "+250 788 555 444"}, format="json"
    )
    assert response.json()["phone_number"] == "+250788555444"
    again = client.post(
        f"{URL}{farmer_id}/phone/", {"phone_number": "+250 788 555 445"}, format="json"
    )
    assert again.status_code == 400

    # The farmer signs in with their own phone: it's theirs now.
    verify_otp("+250788555444", request_otp("+250788555444"))
    farmer = User.objects.get(pk=farmer_id)
    assert farmer.managed_by is None
    assert client.get(URL).json()["farmers"] == []
    # And it's no longer the manager's to change.
    assert (
        client.post(f"{URL}{farmer_id}/phone/", {"phone_number": "+250 788 555 446"}).status_code
        == 404
    )


def test_a_photo_of_the_signed_form(manager, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    settings.CONSENT_PHOTO_UPLOADS = True
    client = client_for(manager)
    farmer_id = client.post(URL, farmer_form(), format="json").json()["id"]
    url = f"{URL}{farmer_id}/consent-form/"

    photo = SimpleUploadedFile("form.jpg", b"\xff\xd8\xff fake jpeg", content_type="image/jpeg")
    response = client.post(url, {"form_photo": photo}, format="multipart")
    assert response.status_code == 200
    assert response.json()["has_form_photo"] is True
    stored = AssistedConsent.objects.get().form_photo.name
    assert stored.startswith("consent-forms/") and "Jeanne" not in stored

    text = SimpleUploadedFile("notes.txt", b"hello", content_type="text/plain")
    assert client.post(url, {"form_photo": text}, format="multipart").status_code == 400

    settings.CONSENT_PHOTO_UPLOADS = False
    again = SimpleUploadedFile("form.jpg", b"\xff\xd8\xff", content_type="image/jpeg")
    assert client.post(url, {"form_photo": again}, format="multipart").status_code == 403


def test_a_field_agent_sets_up_farmers_only_in_their_regions(agent):
    client = client_for(agent)
    # None assigned: anywhere in their country.
    assert client.get(URL).json()["areas"] == []
    assert client.post(URL, farmer_form(), format="json").status_code == 201

    FieldAgentArea.objects.create(agent=agent, region="Western Province")
    FieldAgentArea.objects.create(agent=agent, region="Southern Province")
    assert client.get(URL).json()["areas"] == ["Southern Province", "Western Province"]
    outside = client.post(URL, farmer_form(display_name="Eric H."), format="json")
    assert outside.status_code == 400
    assert outside.json()["farm"]["region"] == [
        "You set up farmers in Southern Province, Western Province."
    ]
    inside = farmer_form(
        display_name="Eric H.",
        farm={"region": "Western Province", "district": "Rubavu", "crops": ["beans"]},
    )
    assert client.post(URL, inside, format="json").status_code == 201


def test_a_managers_members_arent_limited_by_region(manager):
    assert client_for(manager).get(URL).json()["areas"] == []


def test_staff_assign_regions_from_the_countrys_list_to_field_agents(agent):
    assert FieldAgentAreaForm({"agent": agent.pk, "region": "Western Province"}).is_valid()
    made_up = FieldAgentAreaForm({"agent": agent.pk, "region": "Atlantis"})
    assert not made_up.is_valid()
    assert "region" in made_up.errors
    farmer = User.objects.create_user(email="f@example.com", country="RW")
    not_an_agent = FieldAgentAreaForm({"agent": farmer.pk, "region": "Western Province"})
    assert not not_an_agent.is_valid()
    assert "agent" in not_an_agent.errors
