# AgriFlow

**Climate-Smart Demand-to-Farm Platform.** Turn agricultural demand into reliable, climate-smart supply.

This is an early-stage product moving from **prototype** to real implementation. Real accounts already
work: people sign up and sign in with a phone number (a texted code) or an email (a link), against the
Django API, and can add the other one later. Everything else in the app
(every farmer, buyer, contract, climate figure and financial number) is still simulated demonstration
data, built to tell one coherent, connected story end to end.

**Live:** production deploys from `main`: the app and site on Vercel, the API on Render. See [Deployments](.github/CONTRIBUTING.md#deployments).

**Where it's heading:** one API as the shared data layer behind every client: a public marketing site, a
PWA, and mobile apps (Android and iOS), all using the same account. Prices will show in the user's local
currency.

## The problem

Agricultural production and market demand are poorly coordinated. Smallholder farmers often produce
without reliable knowledge of future demand, while institutional buyers — food processors, hotels,
restaurants, supermarkets, aggregators, exporters — struggle to secure predictable volumes, quality and
delivery.

AgriFlow reverses the traditional model. Instead of farmers producing and hoping to find a buyer, verified
buyer demand drives production planning:

```
Buyer Demand → Contracts → Production → Climate Intelligence → Harvest Forecast
  → Post-Harvest Coordination → Delivery → Payment → Performance Data
```

AgriFlow is not a farmer marketplace, an e-commerce app, a weather app, a farm-management app, a lending
app, or a cold-storage marketplace. It is the coordination layer that connects those capabilities around
verified demand and production contracts.

## Target users

- **Institutional buyers** — predictable supply, quality, delivery visibility, supplier management, traceability.
- **Farmers** — reliable demand, production contracts, climate-risk information, harvest coordination, reliable payment.
- **Field agents / agronomists** — farmer monitoring, field visits, climate-smart-practice verification, issue reporting.
- **Platform operations** — supply visibility, contract management, harvest forecasting, risk alerts, payment tracking.

## Product architecture

Single Vite + React + TypeScript application, structured so a real backend can be dropped in without
touching the UI layer:

```
src/
  types/        Domain types shared across the app (Farmer, Buyer, Contract, ClimateRisk, Payment, ...)
  data/         Mock data fixtures + selector functions — the ONLY place seed data lives
  services/ai/  AIService interface + MockAIService implementation (swap for an LLM-backed service later)
  components/   Layout shell, shared UI primitives, chart components, contract/matching components
  pages/        One component per route
  context/      SessionContext (demo auth) and PlatformDataContext (live in-memory platform state)
  config/brand.ts  Single source of truth for product name/claims, so the brand can be renamed easily
```

Mock data is never hardcoded inside components — every page reads from `src/data/`, which exposes typed
fixtures and small selector functions (`contractsByBuyer`, `farmersByContract`, etc.), mirroring the shape
a real API client would expose.

Anything a user can actually change at runtime (offering on a contract post, signing, recording a delivery,
posting a marketplace listing, booking a transport job, approving KYC) lives in `PlatformDataContext`, not in
component state — it's seeded from the `src/data/` fixtures and exposes action functions (`addContractPost`,
`updateSupplyContract`, `updateTransportJob`, ...), the same shape a real API client's mutations would take; the
rules themselves are pure functions in `src/lib/contracts.ts` and `src/lib/transport.ts`. Every
scope function in `src/lib/scope.ts` and lookup helper in `src/data/` accepts an optional "live list"
argument so pages can pass through the current context state instead of the static seed.

## AI architecture

The AI Copilot (`/copilot`) and the AI cards on the dashboard/contract pages are built against an
`AIService` interface (`src/services/ai/AIService.ts`), not hardcoded into components. The current
implementation, `MockAIService`, generates responses from the structured mock dataset using lookups and
templates — no model call. Swapping in a real LLM later means writing an `LLMAIService` that implements
the same interface; no UI code changes.

The AI is scoped to four jobs against platform data (farmers, contracts, production, harvest forecasts,
climate risk, buyers, payments, post-harvest capacity):

- **Prediction** — what is likely to happen (fulfillment, yield, delivery)
- **Detection** — what is going wrong right now (risk, gaps, missed updates)
- **Recommendation** — what action would address it
- **Explanation** — why a prediction or detection is happening

Farmer Copilot, Buyer Copilot, Operations Copilot, Climate Copilot and production-based Finance
Intelligence are shown as "Coming soon" in the UI — they are not implemented.

## Role-based access

The seven demo roles are not just labels — each is scoped to a distinct nav and dataset, computed in
`src/lib/scope.ts` and `src/lib/permissions.ts`. A route or record outside a role's scope isn't just
hidden from the sidebar — `AppLayout` guards every route against the current role's permissions, and
detail pages additionally guard against out-of-scope individual records (e.g. a buyer trying another
buyer's contract, or a field agent trying a farmer outside their assigned regions), redirecting rather
than rendering.

- **Platform Admin** — full operational nav, unscoped access to every buyer, farmer, contract and
  financial record. This is the day-to-day ops role.
- **Super Admin** — everything Platform Admin has, plus an Executive view (profit/revenue, take rate,
  network growth) that ops staff don't need day to day. `src/lib/permissions.ts` expresses this as
  additive rather than a separate parallel role: `isAdminRole(role)` treats Platform Admin and Super
  Admin as equivalent everywhere except the Executive route, so the two never drift out of sync as
  admin-only features are added.
- **Buyer** — logged in as a specific buyer (Kigali Fresh Foods Ltd. in this demo). Posts what they're looking to
  buy under contract, commits to harvests farmers and cooperatives are selling, and sees only their own contracts,
  harvest forecasts, payments and risk alerts. Farmers and Production are not in their nav or reachable directly.
- **Farmer** — logged in as a specific farmer (Aline Uwase, who has a share of her cooperative's contract AG-204,
  the one the demo Buyer is on). Posts coming harvests to sell under contract and offers to supply what buyers
  want. Their dashboard is a personalized view of their farm, expected harvest, climate-smart practice score and
  payment history. "Farmers" in
  their nav goes straight to their own profile rather than a directory; Demand, Production and Finance
  aren't reachable at all.
- **Cooperative** — logged in as the manager of a farmers' cooperative (Kayonza Growers' Cooperative: seven
  Irish potato and avocado growers in Eastern Province, Aline among them). Sees only its members ("Members" in the
  nav), the cooperative's contracts (signing them, sharing them out among members, recording deliveries), its
  harvests posted to sell, payments and risk alerts. Demand, Production and Finance
  aren't reachable.
- **Field Agent** — assigned to a set of regions (Eastern and Southern Province in this demo). Sees only
  farmers, production cycles, harvests and climate risk within those regions. Demand, Contracts and
  Finance are not in their nav or reachable directly.
- **Delivery Partner** — logged in as a specific delivery partner (Theogene of Eastern Freight Movers in this
  demo, covering the same regions as the AG-204 story). Sees only their own Job Board: available
  jobs ranked for them, and the jobs they've booked. No access to farmers, contracts, or financial data
  beyond their own delivery fees.

### Getting around the demo

- **A first-visit tour** opens the first time each role is explored on a device: who you're playing, the pages
  to start with, and how to switch role. The **Tour** button in the top bar replays it.
- **See how signing up works** (on the demo page, `/try-sign-up`) runs the real account setup screens, saving
  nothing (the phone step gives its code on screen), then opens the demo as the role chosen.

## Interactive features

Beyond the read-only dashboards, the platform implements the actual demand-to-contract workflow and a few
adjacent features requested for a more complete pilot story:

- **Demand → contract matching.** A Farmer's dashboard shows "Open Opportunities" — contracts that still
  need volume — and lets them submit a `MatchRequest` with a proposed quantity. A Buyer or Admin reviews
  pending requests on the contract's detail page and can confirm or decline them; confirming updates the
  contract's supplied quantity and farmer list, updates the parent demand request's status, and generates
  the farmer's production cycle and harvest forecast — the same records a pre-seeded matched farmer has.
  This is the one interactive flow that proves the "demand drives production" loop end to end, rather than
  only showing contracts where matching has already happened. Confirmation authority is currently Platform
  Admin **or** Buyer, as a pragmatic pilot-stage simplification (ops staff mediating matches is realistic
  early on). The longer-term product view is that this should narrow to just the parties actually involved
  in the contract — the buyer accepting or declining a farmer's offer directly, with Admin visibility but
  not approval authority — revisit this once the pilot shows whether buyers want to act on every request
  themselves or lean on ops to triage.
- **KYC.** Farmers and buyers carry a `kycStatus` (Unverified / Pending / Verified), shown as a badge
  wherever they appear. A Farmer or Buyer can submit for verification from Settings; a Platform Admin
  reviews a Verification Queue and approves or rejects. Verified status feeds the climate-smart insurance
  eligibility badge on a farmer's profile.
- **Marketplace.** A separate flow from contracted demand — Produce Surplus (farmers selling above-contract
  harvest instead of losing it), Farm Inputs (seeds, seedlings, fertilizer, equipment), and Farm Residue
  (crop residue for composters). Farmers and Admin can post listings; any role with marketplace access can
  express interest.
- **Delivery coordination — partner self-booking, not admin assignment.** Delivery partners book their own
  jobs from their own Job Board rather than waiting for an admin to assign them, mirroring how a real
  logistics marketplace works. `src/lib/deliveryScore.ts` implements a simple ranking heuristic (region
  match, partner rating, vehicle-fit) — explicitly a placeholder for a real dispatch algorithm, but wired
  symmetrically both ways: a Delivery Partner sees jobs ranked for them and books directly, while a Buyer
  or Admin sees the same scoring surfaced as read-only "Recommended partners" on the contract's delivery
  card. Admin/Super Admin retain a manual "assign (override)" path for edge cases, but it's explicitly
  labeled as the exception, not the primary flow. Commission per job rolls up into both the Finance page
  and the Executive revenue view.
- **In-contract chat + call.** Once a contract exists, the Buyer, Farmer and Admin can message each other
  from the contract detail page (a real, if ephemeral, per-contract thread). "Call" is an honest stub — it
  shows a brief calling animation, then states that in-app voice is coming soon and surfaces the
  counterparty's phone number instead of pretending to place a real call.
- **Insurance.** Not a real feature yet — a farmer's profile shows a computed "Production Readiness Score"
  (reliability + climate-smart adoption) and an eligibility badge for a future climate-smart insurance
  pilot, with the application flow itself marked "Coming soon."
- **Executive revenue view (Super Admin only).** A separate view from the operational Finance page —
  platform take rate, revenue broken down by source (transaction fees, buyer subscriptions, delivery
  commission, financing referrals — the last two either derived from live in-session data or marked "not
  live yet" rather than faked), and a 6-month network growth trend. Modeled as the kind of internal
  analytics a platform operator needs but that would clutter an ops-focused Admin dashboard — the reason
  for splitting Super Admin out as its own role rather than adding a toggle to Platform Admin.

## Technology stack

**App (`apps/app`):** Expo (SDK 58) with Expo Router and TypeScript: one codebase for iOS, Android and the web.
Real features are built here from now on; see [apps/app/README.md](apps/app/README.md).

**Web (`apps/web`):** React + TypeScript + Vite, Tailwind CSS v4, React Router, Recharts, Lucide icons.

**Public site (`apps/site`):** Astro (static, pre-rendered HTML), Tailwind CSS v4, built-in i18n.

**API (`apps/api`):** Django + Django REST Framework, JWT auth (simplejwt), drf-spectacular (OpenAPI),
Postgres, Redis + Celery. Python 3.12, dependencies managed with [uv](https://docs.astral.sh/uv/).

**Tooling:** pnpm workspaces + Turborepo, GitHub Actions CI, Dependabot. Hosting: Vercel for the web app and the
public site (two projects), Render for the API (Docker, Frankfurt) with Neon Postgres and Brevo for email.

## Repo structure

This is a monorepo (pnpm workspaces + Turborepo), scaffolded per the Platform Blueprint as the first step
of moving from prototype to real implementation:

```
apps/
  app/   the Expo app for iOS, Android and the web: where real features are built from now on, with
         translations and offline use from the start. See apps/app/README.md
  site/  the public website (Astro): every page pre-rendered for search engines; English now, with
         French, Kinyarwanda, Swahili and Twi ready to add. See apps/site/README.md
  web/   the frontend described in this README: platform screens on mock data, plus real sign-in. It stays
         as the demo until those screens move into apps/app
  api/   Django + DRF backend: identity (users, roles, sign-up/sign-in by phone code or email link, JWT, /me),
         network (farmer, buyer, delivery partner and cooperative profiles) and account setup,
         health check, OpenAPI schema and docs at /api/v1/docs/
packages/
  types/          shared domain types, hand-maintained today; generated from the API's OpenAPI
                  schema as more endpoints land
  design-tokens/  visual identity: the shared colour palette (theme.css, used by apps/web and
                  apps/site), type tokens, and the AgriFlow logo files in assets/logos/
  media/          every photo we ship (photos/) and its licence (src/index.ts), shared by the site
                  and the app; app/ holds the app's copies, sized ahead of time
  ui/             empty stub; shared components migrate here deliberately, one at a time
  config/         shared tsconfig/lint base
```

See the Platform Blueprint for the full architecture this is working toward.

## Running locally

**The public website** (static; no backend needed):

```bash
pnpm install
pnpm --filter @agriflow/site dev    # http://localhost:4321
```

**Just the web app** (demo roles on mock data; no backend needed):

```bash
pnpm install
pnpm --filter @agriflow/web dev     # http://localhost:5173 — pick a demo role at /login
```

**The Expo app**: `npm run dev` starts it too (Metro on :8081). Press `w` in its terminal for the web
version, or open it on a phone with Expo Go. Details in [apps/app/README.md](apps/app/README.md).

**Web app + API** (adds real sign-in at `/signin`). `npm run dev` starts the site and the apps only, so
start the API first:

```bash
docker compose up -d --build postgres redis mailpit api   # API on http://localhost:8000 (docs at /api/v1/docs/)
docker compose exec api python manage.py migrate   # first run, and after pulling new migrations
npm run dev                               # site on :4321, web app on :5173, Expo on :8081 (API at :8000)
docker compose down                       # when you're done
```

`--build` picks up new API dependencies after a pull; without it, an old image can fail to start with "No
module named …".

Locally, nothing is really sent. **Emails** (with their design) land in Mailpit, a local inbox at
**http://localhost:8025**. **Phone codes** and email links are also printed in the API's terminal
(`docker compose logs -f api`), shown in a "Dev mode" box on the sign-in screen, and logged in the browser's
developer console. None of that happens in staging or production.

**Everything in containers** (Postgres, Redis, API, Celery worker, production build of the web app):

```bash
docker compose up        # api: http://localhost:8000/api/v1/health/   web: http://localhost:4173
```

To run the API outside Docker with uv, see [apps/api/README.md](apps/api/README.md).

**Before pushing**, run what CI runs (lint, format, typecheck, build, tests, the API's checks and tests, and
both security audits) in one go:

```bash
npm run check
```

The API steps use `apps/api/.venv`; the Python audit makes its own small venv outside the repo on the first
run. An audit can still fail after a push when a new advisory is published; the weekly Audit workflow catches
that.

## Current prototype limitations

- Two ways in: `/signin` is **real** sign-up and sign-in (Google, phone code or email link, JWT, against the API),
  followed by account setup at `/welcome` and a home page at `/home`, while `/login` is still the demo role
  picker that sets a local session. The platform screens behind it use the demo session and mock data; they
  aren't connected to real accounts yet.
  The Platform Admin and Super Admin demo roles only appear locally and on preview deployments, not in
  production.
- **No SMS provider yet.** Email links are sent through Brevo in staging and production, but phone codes
  can't be texted there: phone sign-up and adding a phone number answer "not available yet" until an SMS
  provider (e.g. Africa's Talking) is connected. Locally, codes and links are written to the API's log.
- No backend for platform data: all data lives in `PlatformDataContext`, seeded from `src/data/`, and resets on reload. New
  demand requests, confirmed matches, chat messages, marketplace listings, delivery assignments and KYC
  status changes all persist for the session (they behave identically across every page while you're using
  the app) but are lost on refresh, just like the pattern already noted for demand request creation.
- No live weather/satellite integration — climate figures are illustrative mock data.
- No live payment processing — MTN Mobile Money, Telecel Cash, AirtelTigo Money and Bank Transfer are
  shown as planned channels only.
- No real chat/voice infrastructure — messaging is a real per-contract thread but stored only in memory;
  "Call" is a UI stub, not a VoIP integration.
- The Farmer Network page shows a representative sample of farmers; network-wide KPI tiles (e.g. "384
  active farmers") represent the full simulated pilot network, not literally every record in the sample.
- The delivery ranking in `src/lib/deliveryScore.ts` is a simple, explicitly-labeled heuristic (region
  match + rating + vehicle fit), not a real dispatch/logistics optimization algorithm.
- Executive revenue figures (`src/data/executive.ts`) are illustrative mock data for the growth trend and
  subscription line; only the delivery-commission figure is derived from live in-session bookings.

## Planned production architecture

Decided and underway; see `apps/api` above and the Platform Blueprint for the full picture:

- **Django + Django REST Framework** (in place), serving the shapes currently hand-defined in
  `apps/web/src/types/` (and mirrored in `packages/types/`). Those become generated from the API's OpenAPI
  schema as domain endpoints land.
- **Authentication** (done: sign-up and sign-in by phone code or email link, adding the other later, JWT
  with server-side logout, roles; email through Brevo; account setup with self-chosen roles; continue with
  Google). Next: an SMS provider,
  and server-side role-based access control replacing the demo session behind the platform screens.
- **Clients:** this web app becomes the public marketing site; the platform itself moves to a PWA and
  mobile apps, all on the same API and the same accounts.
- **Multi-currency:** money stored as amount + currency code, shown in the user's local currency.
- Integration with a weather/satellite data provider for `ClimateRisk` data.
- Integration with MTN MoMo, Telecel Cash and AirtelTigo Money APIs for real payment processing.
- An `LLMAIService` implementation of the existing `AIService` interface.
- A real delivery-dispatch/optimization service behind the same `rankPartnersForJob` / `rankJobsForPartner`
  interface, replacing the current heuristic without changing how the UI consumes it.
- A real analytics/reporting pipeline behind the Executive view, replacing the mock revenue and growth
  trend data with computed figures from actual transaction and subscription records.

All current agricultural, financial and network metrics in this prototype are simulated demonstration
data for evaluation purposes — not real farmers, buyers, contracts, revenue or impact.
