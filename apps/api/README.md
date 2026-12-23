# AgriFlow API

Django + DRF backend. Currently a bare skeleton — settings split by environment, one health endpoint,
no domain logic yet. See the Platform Blueprint (Sections 1–2) for the intended bounded-context
architecture this grows into.

## Run it (via Docker — recommended, no local Python needed)

```bash
docker compose up -d --build api   # from the repo root; also brings up postgres, redis and mailpit
curl http://localhost:8000/api/v1/health/
```

Emails the local API sends land in Mailpit at http://localhost:8025 (the link is printed in the API's log
too). Packages live in the image (`/opt/venv`), so after a dependency change, `--build` is all it takes.

## Run it locally (needs [uv](https://docs.astral.sh/uv/))

uv installs Python 3.12 itself if needed (pinned in `.python-version`) and the exact dependency versions in
`uv.lock`. CI and the Dockerfile (which Render deploys) install from that same lock.

```bash
cp .env.example .env         # DATABASE_URL points at the compose Postgres on localhost:5433
docker compose up -d postgres redis   # from the repo root
uv sync                      # creates .venv with runtime + dev dependencies
uv run python manage.py migrate
uv run python manage.py runserver
docker compose down          # when you're done
```

## Common tasks

```bash
uv run ruff check .
uv run ruff format .         # CI runs `ruff format --check .`
uv run pytest                # against the compose Postgres, same as CI
uv run python manage.py makemigrations
uv run python manage.py createsuperuser
```

## Dependencies

`pyproject.toml` declares dependencies; `uv.lock` pins every version, and is the only lock file. CI runs
`uv sync --locked`, so it fails if `uv.lock` is out of date with `pyproject.toml`.

```bash
uv add <package>             # runtime dependency (updates pyproject.toml and uv.lock)
uv add --dev <package>       # dev-only tool (dependency-groups.dev)
uv lock --upgrade-package <package>   # bump one package within its version range
```

Everything Django imports at startup must be a runtime dependency. `config/__init__.py` imports the Celery
app, so `celery` and `redis` are runtime dependencies even where no worker runs.

If `docker compose` serves stale packages after a dependency change, the API's virtualenv lives in the
`agriflow_agriflow_api_venv` volume (Compose prefixes the project name): `docker compose down`, then
`docker volume rm agriflow_agriflow_api_venv`, then `docker compose build api`.

`DJANGO_SETTINGS_MODULE` selects the environment: `config.settings.dev` (default for `manage.py`),
`.staging`, or `.prod` (default for `wsgi.py`/`asgi.py`). Never hardcode secrets — everything comes from
the environment; see `.env.example` for what's expected. A local `.env` is only read with the dev settings.

## Sign-up and sign-in (`/api/v1/auth/`)

An account has a phone number, an email, or both, never neither. The first successful sign-in creates it.

| Endpoint | What it does |
| --- | --- |
| `POST otp/request/`, `POST otp/verify/` | Text a code; the code signs in (or signs up). |
| `POST magic-link/request/`, `GET magic-link/verify/?token=` | Email a link; the link signs in (or signs up). The answer is the same whether or not the email has an account. |
| `POST magic-link/code/` | `{email, code}`: the 6-digit code from the same email, for the phone apps. Signs in like the link; using either uses up both. Five tries. |
| `POST me/email/`, `POST email/confirm/` | Add an email: a link is sent to it, and the email is saved once the link is used (signed in or not). |
| `POST me/phone/`, `POST me/phone/confirm/` | Add a phone number: a code is texted to it and must be confirmed. |
| `POST google/` | Continue with Google: `{credential, nonce?}`: the ID token Google sent back, and the `nonce` the app put in its request to Google (the token must carry it; the web apps always send one). Signs in, links an existing account with the same Google-confirmed email, or creates one (named from Google). 400 for a token that isn't genuine or an unconfirmed email; 409 if that email's account is linked to a different Google account. |
| `POST token/refresh/` | New access + refresh tokens; each refresh token works once. |
| `POST token/logout/` | Retires the refresh token. |
| `GET`/`PATCH me/` | The signed-in user. `PATCH` takes `display_name`, `country` (ISO code, e.g. `RW`) and `language` (`en`, `fr`, `rw`, `sw`, `tw`). `needs_onboarding` is true until they've set up their account, and again when the terms change. |

Google sign-in tokens are checked here against Google's published keys (signature, issuer, expiry, and that
they're meant for one of `GOOGLE_CLIENT_IDS`, the web app's client by default; add the mobile apps' later).
The account keeps Google's own ID for the person, so it's found again even if their Google email changes.

Sign-in responses carry `access`, `refresh`, `user` and `created` (true when this sign-in created the
account). Adding a phone number or email that another account uses answers 409. Anything that sends a
text or an email is limited to 5 an hour per caller, and one address gets at most 5 emails an hour.

## Setting up an account (`/api/v1/onboarding/`, `/api/v1/network/`)

After signing up, people set up their account in a few steps, each saved as soon as it's done, so they can
stop and carry on later on any device: who they are (below), country and language, what they do on AgriFlow, a
phone number (optional), and agreeing to the terms and privacy notice.

| Endpoint | What it does |
| --- | --- |
| `GET`/`PUT compliance/personal-details/` | Who they are, as on their ID: `legal_name`, `date_of_birth` (`YYYY-MM-DD`) and `gender` (`woman`, `man`, `prefer_not_to_say`, or empty). Under 18 (worked out from the date of birth, `is_minor`), `guardian_name`, `guardian_relationship` (`parent`, `legal_guardian`, `relative`) and `guardian_phone` are required too; for adults they're kept empty. Private: only the person (here) and staff (`/admin`) see it, never other users or `me/`. The first step is done once these and the public `display_name` are set. |
| `GET onboarding/` | Which steps are done, the `next_step`, whether it's `complete`, and the `terms_version` to show. |
| `POST onboarding/skip-phone/` | They'd rather not add a phone number now; it isn't asked again. |
| `POST onboarding/complete/` | `{terms_version, accept_terms: true}`: records which terms they agreed to and when, and finishes. 409 if a step is missing or the terms changed meanwhile. Also how someone agrees to new terms. |
| `GET network/options/?country=RW` | The pick lists: Rwanda's provinces and districts (`regions` is null for countries without a list, where people type theirs), crops, buyer types and vehicle types. `cooperatives`: the cooperatives on AgriFlow in that country, new ones straight away (`verified: false`), never rejected ones. |
| `GET`/`POST network/profiles/` | The account's roles and their details. `POST {role, ...}` chooses a role (`farmer`, `buyer`, `delivery_partner` or `cooperative`) and grants it together with its profile. 409 if they already have it. |
| `PATCH network/profiles/<role>/` | Edit a profile. |
| `GET network/cooperative/members/` | For a cooperative's manager: the farmers who chose it (waiting first, then members, then declined: name, phone, place, crop names) and the counts. 403 for anyone without a cooperative. A cooperative profile also answers with `members` (`confirmed`, `pending`). |
| `POST network/cooperative/members/<id>/` | `{status: "confirmed" \| "declined"}`: confirms a farmer as a member, or declines them (removing a member declines them). 404 for another cooperative's. |

- **Farmers join cooperatives on AgriFlow.** A farmer profile's `cooperative_id` (from the options' list) asks to
  join that cooperative: a `Membership` that's `pending` until the cooperative confirms it (by its manager,
  `network/cooperative/members/`, or in `/admin`; field agents will confirm members too). Changing cooperative asks again; `null` leaves it. Farmer profiles answer
  with `cooperative` (`id`, `name`, `verified`, `membership`). A cooperative not on AgriFlow yet is typed in
  `cooperative_name` as before.
- **Nobody can give themselves a staff role.** Field agents and admins aren't offered; staff get their roles
  in `/admin` (Users → roles) and skip the role step.
- **A role isn't verification.** Every profile starts `unverified`; staff change `verification` in `/admin`.
- **Private details live in `apps/compliance`,** apart from the sign-in account, for verifying accounts
  (KYC) later. Gender is optional and only for reporting how many women AgriFlow reaches. The privacy notice
  must say what's collected and why before launch.
- **The terms version** is `TERMS_VERSION` (an environment variable, default `2026-11-draft`). Change it
  when the terms or privacy notice change materially, and everyone is asked to agree again.

## Accounts set up for farmers (`/api/v1/network/assisted-farmers/`)

Many farmers have no smartphone. A cooperative's manager, or a field agent (staff role `field_agent`), sets the
account up with them. Staff assign field agents their regions in `/admin` (Field agent areas, from the country's
list of provinces); an agent sets up farmers only there, or anywhere in their country with none assigned. The
account records who manages it (`User.managed_by`) until the
farmer signs in with their own phone number, which hands it over. A managed account may have no phone or email
yet.

| Endpoint | What it does |
| --- | --- |
| `GET assisted-farmers/` | The farmers this person set up and still manages, `photo_uploads` (whether form photos can be stored here) and `areas` (a field agent's regions; empty for anywhere). 403 for anyone else. |
| `POST assisted-farmers/consent-code/` | `{phone_number}`: texts the farmer a code to read out (`debug_code` only with DEBUG). |
| `POST assisted-farmers/` | `{display_name, phone_number?, personal, farm, cooperative_id?, consent_method, consent_code? / signed_paper_form?, request_key?}`: sets up the account, private details, farm and agreement in one go (the same rules as signing up). `request_key` is a UUID the app makes once per form: the same form sent again (a double tap, a retry) returns the account it already set up instead of another. A manager's farmers join their cooperative, confirmed; a field agent picks one or none. |
| `POST assisted-farmers/<id>/phone/` | Adds a phone number to a managed account without one. |
| `POST assisted-farmers/<id>/consent-form/` | Multipart `form_photo`: a photo (or PDF, up to 5 MB) of the signed paper form. Only where `CONSENT_PHOTO_UPLOADS` is on: locally (saved under `apps/api/media/`, never served publicly; staff open it in `/admin`), off on deployed servers until file storage is chosen. |

The agreement (`compliance.AssistedConsent`) is private like the ID details. The paper form's wording is a draft
for legal review, like the privacy notice.

## Harvests (`/api/v1/production/`)

Farmers record what they harvest; a cooperative's manager can record for a confirmed member (many farmers have
no smartphone). Quantities are kept as entered, in `kg`, `tonne`, `bag` or `crate` (bags and crates give
`kg_per_unit`, since they vary), and always also as `quantity_kg`, which every total uses. Grades are `A`, `B`,
`C`, or empty for not graded. Periods are chosen dates (`?from=&to=`, the last three months by default), so any
country's seasons, or growing out of season, fit.

| Endpoint | What it does |
| --- | --- |
| `GET`/`POST production/harvests/` | The signed-in farmer's harvests in the period with `totals` by crop and grade (kg as strings); `POST` records one. 403 for an account without a farmer profile. A harvest can't be in the future. |
| `DELETE production/harvests/<id>/` | Removes one: the farmer any of theirs, a manager those they recorded. |
| `GET production/cooperative/harvests/` | For a cooperative's manager: its confirmed members' harvests in the period, `totals`, and per member. |
| `POST production/cooperative/members/<membership_id>/harvests/` | The manager records a harvest for a confirmed member (404 for anyone else). |

Reference photos of each grade come once there's file storage.

## Marketplace (`/api/v1/market/`)

Anything sold outside a contract: `produce`, `inputs`, `equipment` (for sale by the `piece`, or `for_hire` by the
`day`), `residue`, or `other` (with `other_kind`, what it is in the seller's words). Everyone signed in browses
listings **in their own country**; farmers and cooperatives post (a manager sells as the cooperative); its seller
or staff change or delete one. Prices are `price_per_unit` in the seller's country's currency (`currency`, set by
the API). Region and district default to the seller's profile and must come from the country's list.

| Endpoint | What it does |
| --- | --- |
| `GET market/listings/` | `?category=&crop=&region=&search=&sort=newest\|price-low\|price-high&include_sold=1&mine=1`. Returns `listings` (up to 200), `counts` by category with the other filters (for the tabs) and `can_sell`. Sold ones are hidden unless asked for. |
| `POST market/listings/` | A farmer or cooperative lists something (403 for anyone else). Units must fit the category, produce and residue need a `crop`, only produce has a `grade`. |
| `GET`/`PATCH`/`DELETE market/listings/<id>/` | One listing, with `media`, `is_mine`, `interest_count` and the viewer's own `my_interest`. `PATCH` (e.g. `status`: `available`, `reserved`, `sold`) and `DELETE` for its seller or staff. |
| `POST market/listings/<id>/media/` | Multipart `file`: a photo (JPEG, PNG, WebP, HEIC; up to 10 MB, 8 per listing) or one video (MP4, MOV, WebM; up to 50 MB). The apps shrink photos to 1600 px first, so most are ~300 KB. |
| `PUT market/listings/<id>/media/order/` | `{order: [ids]}`: the first is the cover. `DELETE market/listings/<id>/media/<media_id>/` removes one. |
| `GET`/`POST market/listings/<id>/interest/` | `POST {quantity?, message?}`: tells the seller you're interested (again updates it; not on your own or a sold listing). `GET`: everyone interested, for the seller only. |
| `GET market/orders/` | The viewer's orders (`?side=buying\|selling`, both by default), the ones waiting on them first, and `can_sell`. Each has `side` (the viewer's), `turn` (whose move: `buyer`, `seller` or none), `total`, `counter` while countered, `paid`, and `events` (the timeline and messages). |
| `POST market/orders/` | `{listing, quantity, price_per_unit?, days?, handover: collect\|deliver, handover_on?, note?}`. Only on available listings, not your own, one open order per buyer per listing, no more than is listed; `price_per_unit` is an offer on negotiable listings (others are at the listed price); `days` for hired equipment. |
| `GET market/orders/<id>/` | One order, for its buyer, its seller or staff (404 for anyone else). It keeps a copy of the listing's title, unit and currency, so it reads right after the listing changes or is taken down. |
| `POST market/orders/<id>/actions/` | `{action, ...}`. The seller answers a new order: `accept`, `counter` (`quantity`, `price_per_unit`, `text?`) or `decline` (`text?`); the buyer `accept`s a counter-offer. Accepting takes the quantity off the listing (sold at nothing left; not for hire). `cancel` (`text?`): the buyer before it's accepted, either side after, until it's handed over (the quantity goes back). The seller then marks `hand-over` and `paid` (`method`: `cash`, `mobile-money`), which completes it. `message` (`text`) any time. 400 when it isn't that side's step now; 403 for staff. Deleting a listing cancels its orders not yet accepted. |

Photos and videos are saved under `media/listings/` with random names and are public to anyone with the link.
`LISTING_MEDIA_UPLOADS` switches uploads on: on locally (Django serves `media/listings/` only, never the
consent-form photos), off on deployed servers until file storage is chosen, where listings are saved without
photos and the apps say so.

## Contracts (`/api/v1/contracts/`)

Contracts are commitments for later; the marketplace is for produce that's ready now. Either side starts one with a
**post**: a buyer posts what they're **looking to buy** (`side: buy`), or a farmer or cooperative what they're
**looking to sell** from a coming harvest (`side: sell`). The other side in that country answers with offers for part
or all of it, and each offer the poster accepts is its **own contract** between one buyer and one supplier.
Accepting is the poster's signature, and the contract starts when whoever offered signs too (both send
`agree: true`). Agreed contracts (`signing`, `active`, `completed`) count towards the post's `taken`; offers never
add up to more than it, even when two are accepted at the same moment (the post's row is locked while it's
checked). Money is `price_per_unit` in the country's currency; AgriFlow doesn't move money yet, so payments are
marked.

| Endpoint | What it does |
| --- | --- |
| `GET contracts/posts/` | Open posts in the viewer's country (`?side=buy\|sell`, `?crop=`), or `?mine=1` the viewer's own. Each has `side`, `owner_name`, `owner_kind` (`buyer`, `farmer`, `cooperative`), `taken`, `my_contract` (the viewer's open offer or contract on it) and, for its owner, `offers_waiting`. Also `can_buy` and `can_sell`. |
| `POST contracts/posts/` | `{side: buy\|sell, crop, quantity, unit: kg\|tonne\|bag\|crate, grade?: A\|B\|C, price_per_unit, deliver_by, place, region?, note?, supplier_kind?}`. Buyers post to buy (`place` is where to deliver); farmers and cooperatives post to sell (`place` is where the produce is; `deliver_by` when it can be delivered by). 403 for the wrong role. Region defaults to the poster's. |
| `GET`/`PATCH contracts/posts/<id>/` | One post; its owner also gets its `contracts`. `PATCH {status: closed}` (the owner) stops offers, and declines those still waiting. |
| `GET contracts/` | The viewer's offers and contracts (`?side=buying\|supplying\|member`), waiting on them first. Each has `offered_by`, `side` (`buyer`, `supplier` or `member`), `turn`, `value`, `delivered`, `received`, `shares`, `deliveries` (each with `amount` and its payment) and `events`. |
| `POST contracts/` | An offer on someone else's post: `{post, quantity, price_per_unit?, deliver_by?, delivery_place?, supplier_kind?, note?}` (the post's price and date when left out). Farmers and cooperatives answer posts to buy; buyers answer posts to sell, and give `delivery_place`. One open offer per person per post. |
| `GET contracts/<id>/` | One contract, for its buyer, its supplier, a cooperative member with a share (who sees only their own share) or staff; 404 for anyone else. A cooperative supplier also gets `members`, its confirmed members. |
| `POST contracts/<id>/actions/` | `{action, ...}`. Whoever posted `accept`s (`agree`) or `decline`s an offer; whoever offered `withdraw`s until signing, or `sign`s (`agree`). A cooperative sets `shares` (`[{farmer, quantity}]`, confirmed members only, no more than the contract). On an active contract the supplier records `deliver` (`quantity`, `delivered_on`, `note?`; no more than is left); the buyer marks each `receive` and `paid` (`delivery`, `method`: `cash`, `mobile-money`, `bank`); the supplier `confirm-payment`s. Everything received and confirmed paid completes it. `cancel` (`text`, the reason) by either side before anything is delivered; `message` (`text`) any time. 400 when it isn't that side's step; 403 for members and staff. |

## Deliveries (`/api/v1/deliveries/`)

Transport on an open job board. The buyer or supplier on an active contract, or the buyer or seller on an
accepted marketplace order with `handover: deliver`, asks for it and offers a `fee` (paid outside AgriFlow).
Delivery partners see open jobs picked up in their `service_regions` (anywhere in their country if they haven't
said) and book one; the first to book gets it (the job's row is locked, so a second tap at the same moment is
told it's taken). Once booked, the people on it see each other's phone numbers.

| Endpoint | What it does |
| --- | --- |
| `GET deliveries/jobs/` | `jobs`: the viewer's (asked for, receiving or booked). For delivery partners, `board`: open jobs they can book, from today on, soonest first. Also `is_partner`. |
| `POST deliveries/jobs/` | `{contract\|order, pickup_on, fee, from_region?, from_place?, to_region?, to_place?, note?}`. The load and places come from the contract or order (from the supplier's or listing's place; to the contract's delivery place or the buyer's region). One active job at a time per contract or order. |
| `GET deliveries/jobs/<id>/` | One job, with `role` (`requester`, `receiver`, `partner`, or none for a driver looking at the board) and `phones`. |
| `POST deliveries/jobs/<id>/actions/` | `{action, text?}`. The driver `book`s, `release`s it (within 30 minutes of booking, or up to 7 days before pickup: `release_until`, `can_release`), marks `picked-up` and `delivered`; the receiver `confirm`s it arrived; whoever asked can `cancel` until pickup (with `text`, the reason, once booked). |

## Demo requests (`/api/v1/leads/`)

The public site's "Request a demo" form posts to `POST leads/demo-requests/`, without an account. It needs
`name`, `organisation`, `role` (`buyer`, `farmerGroup`, `partner` or `other`), `country` (ISO code or `other`),
`email` and `consent: true`; `phone`, `message` and `locale` are optional. Each request is saved (staff see
them in the admin under Leads, with a "handled" tick and private notes) and sends two emails:

- to the team, at `DEMO_REQUEST_TO` (comma-separated addresses), with Reply-To set to the person, so answering
  is just replying. Unset, the request is still saved and an error is logged;
- a thank-you to the person (`apps/leads/templates/leads/email/`), at most once a day per address, so the form
  can't be used to flood someone's inbox.

A filled spam trap (`website`) gets the same `201` but saves and sends nothing. Callers are limited to
`DEMO_REQUEST_THROTTLE_RATE` (5 an hour by default). Email failures are logged, never shown: the request is
saved either way.

## Deployed (staging and prod)

Both build on `config/settings/deployed.py`, which has no fallbacks: the server refuses to start if a
secret, the database, the allowed origins or the email settings are missing. Email links (sign in, sign up,
confirm an added email) go out through Brevo (django-anymail); phone codes answer 503 until there's an
SMS provider. The image collects
the admin's static files at build time and serves them with WhiteNoise; `scripts/serve.sh` runs `migrate`
and then gunicorn on `$PORT`.

Emails are rendered from `apps/identity/templates/identity/email/` (`link.html` and `link.txt`, one layout for
all three kinds; the wording per kind is `EMAIL_WORDING` in `apps/identity/channels.py`). The logo is loaded from
the website (`apps/site/public/email/`, at `PUBLIC_SITE_URL`); many email apps block images until asked, so the
wordmark beside it is text and the email reads fine without it. Set `PUBLIC_SITE_URL` once the real domain is live.

With `SENTRY_DSN` set, errors go to Sentry with the user's id and no personal data (see
`config/observability.py`; signed-in requests are tagged by `apps/identity/authentication.py`). Staff can check it works at
`/api/v1/debug/sentry-error/` after signing in at `/admin/`.

Hosting (Render, `render.yaml` in the repo root), the variables to set, and first-time setup are in the
Deployments section of [CONTRIBUTING](../../.github/CONTRIBUTING.md#deployments).
