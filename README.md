# Ahoum Sessions

A marketplace for live wellness sessions. People sign in with Google, browse sessions and
book a seat. Creators publish sessions, control availability and see who has booked.

**Live demo: https://ahoum-sessions.vercel.app**

Built for the Ahoum SpiritualTech full-stack assignment: React, Django REST Framework, PostgreSQL and
Nginx, started with one Docker command.

- [Quick start](#quick-start)
- [OAuth setup](#oauth-setup)
- [Demo flow](#demo-flow)
- [Features](#features)
- [Architecture](#architecture)
- [API](#api)
- [Development and tests](#development-and-tests)
- [Going to production](#going-to-production)

## Quick start

You need Docker with Compose v2.24 or newer.

```bash
git clone https://github.com/himanshu-gupta15/ahoum-sessions.git
cd ahoum-sessions
cp .env.example .env
docker-compose up --build
```

Open **http://localhost:8090**. The catalog already contains sample sessions.

To sign in, add Google credentials to `.env` ([OAuth setup](#oauth-setup)) and run
`docker-compose up -d` again. To try everything without credentials, use the
[mock provider](#run-it-without-oauth-credentials).

The backend container applies migrations, creates the storage bucket and adds the sample data each
time it starts, so there are no manual steps. `docker-compose down` stops the app and keeps the data;
`docker-compose down -v` also deletes the data.

### Environment variables

Every variable is documented in [.env.example](.env.example). The ones that matter first:

| Variable | Purpose |
|---|---|
| `HTTP_PORT`, `FRONTEND_URL` | Port and public address. OAuth redirect URIs are derived from `FRONTEND_URL`, so change both together. |
| `DJANGO_SECRET_KEY` | Signs login tokens. Generate one with `openssl rand -base64 48`. |
| `POSTGRES_*`, `S3_*` | Credentials for the bundled database and image storage. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth app. Sign-in is disabled until both are set. |
| `RAZORPAY_*` | Optional test-mode payments. Without them, paid sessions are booked without a charge. |
| `SEED_DEMO_DATA` | Adds sample sessions on first start. |

`POSTGRES_PASSWORD` is stored in the database volume on first start. To change it later, either
change it in Postgres too or reset with `docker-compose down -v`.

## OAuth setup

1. Open [Google Cloud Console](https://console.cloud.google.com/apis/credentials) and create or pick a project.
2. Configure the OAuth consent screen: user type **External**, scopes `openid`, `email`, `profile`.
   While the app is in testing mode, add your own address as a test user.
3. **Create credentials → OAuth client ID → Web application**.
4. Add this authorised redirect URI, exactly:
   `http://localhost:8090/auth/callback/google`
5. Copy the client ID and secret to `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`.

Then run `docker-compose up -d` so the backend picks up the new values.

### Run it without OAuth credentials

An overlay file adds a small stand-in for Google. The app still runs its real OAuth code
(state, PKCE, code exchange); only the provider on the other end is fake and lets you pick any name
and email.

```bash
docker-compose -f docker-compose.yml -f docker-compose.e2e.yml up --build
```

Never use this overlay on a server other people can reach.

## Demo flow

Use two browsers (or one private window) to be two people at once.

1. **Sign in as a creator.** Choose *Sign in*, select *I want to teach*, continue with Google.
   An existing user can upgrade under *Teach on Ahoum*.
2. **Create a session.** In *Creator studio*, choose *New session*, fill in the form, optionally upload
   a cover, and choose *Create session*. It is in the catalog immediately.
3. **Sign in as a user** in the other browser, keeping *I want to join sessions* selected.
4. **Browse.** Search for your session or filter by category.
5. **Book.** Open it, choose *Book now*, then *Confirm booking*.
6. **View the booking** under *My bookings*, with its joining link. You can cancel until it starts.
7. **Back as the creator**, the *Bookings* tab shows who booked. Switch the session to
   *Bookings closed* and the catalog stops offering it.

## Features

**Accounts.** Google sign-in, using the verified email address. Two roles, user and creator.
Profile with name, bio and avatar.

**Catalog.** Public, with search, category and availability filters, sorting and pagination. Times are
shown in the visitor's time zone.

**Booking.** Confirmation step, active and past bookings, cancellation until the start time. Duplicate
and over-capacity bookings are impossible, even for simultaneous requests.

**Creator studio.** Totals, session create/edit/delete, availability (open, closed, draft), and a list
of attendees.

**Bonus.** Razorpay test-mode checkout with webhook and refunds, image uploads to MinIO, and rate
limits on sensitive endpoints.

### Decisions worth knowing

- **Creators can also book** other creators' sessions, but never their own. Creator-only features are
  closed to users.
- **The role is self-service.** It is chosen at sign-up or upgraded later. Signing in again never changes it,
  and the profile endpoint cannot set it.
- **Deleting a session** hides it, cancels its upcoming bookings and refunds paid ones. Past bookings
  keep their history.
- **Unpaid bookings** hold a seat for 15 minutes. If a payment arrives after the seat is gone, it is refunded.

## Architecture

```text
                    ┌────────────────────── Docker Compose ──────────────────────┐
                    │                                                            │
 Browser ── :8090 ──┼─► proxy (Nginx) ──► /              frontend (React, static)│
                    │        │                                                   │
                    │        ├──────────► /api, /admin   backend (Django, DRF) ──┼─► Google / Razorpay
                    │        │                              │            │       │
                    │        └──────────► /media         storage (MinIO) │       │
                    │                                                    ▼       │
                    │                                            db (PostgreSQL) │
                    └────────────────────────────────────────────────────────────┘
```

Only the proxy publishes a port. The browser sees a single origin, so no CORS setup is needed and
cookies stay first-party. Every service has a health check, and services start in dependency order.

### Sign-in

1. The backend creates the provider URL with a random `state` and a PKCE challenge, and keeps the
   matching values in a signed, HttpOnly, 10-minute cookie.
2. The provider redirects to the frontend, which posts `code` and `state` to the backend.
3. The backend checks `state`, exchanges the code using the client secret, and reads the verified email.
4. It returns a 15-minute **access JWT**, kept in memory only, and sets a 7-day **refresh JWT** as an
   HttpOnly cookie. Refresh tokens rotate on every use and are revoked at sign-out.

The cookie-authenticated endpoints also require an `X-Requested-With` header, which other sites cannot
send. Roles are read from the database on every request, never trusted from the token.

### Data model

| Table | Holds | Notable constraints |
|---|---|---|
| `User` | email, name, bio, avatar, role | unique email, valid role |
| `OAuthAccount` | provider identity → user | unique (provider, provider id) |
| `Session` | creator, schedule, price, capacity, status | price ≥ 0, capacity ≥ 1, ends after start; indexes for catalog and creator queries |
| `Booking` | user, session, status, price at booking | **one live booking per user and session** (partial unique index) |
| `Payment` | booking, Razorpay order and status | one per booking, unique order id |

Booking runs in a transaction that locks the session row, so concurrent requests for the last seat are
handled one at a time.

### Folder structure

```text
backend/
  config/            settings and root URLs
  apps/accounts/     users, OAuth, JWT, profile
  apps/catalog/      sessions, filters, ownership, sample data
  apps/bookings/     booking rules (services.py), creator overview
  apps/payments/     Razorpay client, payment and refund handling
  apps/common/       errors, pagination, permissions, image validation, storage
  tests/
frontend/src/
  api/               HTTP client with token refresh, one module per resource
  components/        shared components; ui/ has the basic building blocks
  context/, hooks/   authentication state, data loading, payment
  lib/               formatting, form helpers, Razorpay loader
  pages/             one file per page; creator/ is the studio
  test/              page-level tests
nginx/nginx.conf     reverse proxy
e2e/                 browser test and mock OAuth provider
docker-compose.yml         the application
docker-compose.e2e.yml     overlay with the mock OAuth provider
docker-compose.test.yml    backend tests
vercel.json, api/          hosted demo on Vercel
```

## API

All paths start with `/api`. Send the access token as `Authorization: Bearer <token>`.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /auth/oauth/{provider}/start/?role=` | public | Provider URL for sign-in |
| `POST /auth/oauth/` | public | Exchange `provider`, `code`, `state` for tokens |
| `POST /auth/token/refresh/` | cookie | New access token |
| `POST /auth/logout/` | cookie | Revoke the refresh token |
| `GET /auth/me/` | signed in | Current user |
| `GET`, `PATCH /profile/` | signed in | Read or update name, bio, avatar |
| `POST /profile/become-creator/` | signed in | Upgrade to creator |
| `GET /sessions/` | public | Upcoming sessions |
| `GET /sessions/{id}/` | public | Session details |
| `POST /sessions/` | creator | Create |
| `PUT`, `PATCH`, `DELETE /sessions/{id}/` | owner | Change or delete |
| `GET /bookings/?scope=active\|past` | signed in | Own bookings |
| `POST /bookings/` | signed in | Book: `{"session": 1}` |
| `GET /bookings/{id}/` | own booking | Booking details |
| `PATCH /bookings/{id}/cancel/` | own booking | Cancel |
| `POST /bookings/{id}/verify-payment/` | own booking | Confirm a Razorpay checkout |
| `GET /creator/dashboard/` | creator | Totals and recent bookings |
| `GET /creator/sessions/`, `/creator/sessions/{id}/` | creator | Own sessions, drafts included |
| `GET /creator/bookings/?scope=&session=` | creator | Bookings for own sessions |
| `POST /payments/razorpay/webhook/` | signature | Payment events |
| `GET /config/`, `GET /health/` | public | Enabled integrations, health |

`GET /sessions/` accepts `search`, `category`, `min_price`, `max_price`, `available=true`, `ordering`
(`starts_at`, `price`, `created_at`, `duration_minutes`; prefix `-` to reverse), `page` and `page_size`
(at most 50).

Lists return `{count, next, previous, results}`. Errors always have one shape:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Choose a time in the future.",
    "details": { "starts_at": ["Choose a time in the future."] }
  }
}
```

Status codes: `400` invalid input, `401` not signed in, `403` wrong role or not the owner, `404` not found
or not visible to you, `409` conflict (`already_booked`, `sold_out`, `session_closed`…), `429` rate limited,
`502` Google or Razorpay is unavailable.

## Development and tests

```bash
# Backend: lint, migration check and tests, against a temporary PostgreSQL
docker compose -f docker-compose.test.yml run --rm --build backend-tests

# Frontend: type check, lint, tests
cd frontend && npm ci && npm run typecheck && npm run lint && npm test

# Browser test of the demo flow. Needs Google Chrome and the stack running with docker-compose.e2e.yml
cd e2e && npm ci && npm test
```

For frontend work with hot reload, set `FRONTEND_URL=http://localhost:5173`, start the stack, then run
`npm run dev` in `frontend/`. Requests to `/api` are forwarded to the stack. Sign-in then needs
`http://localhost:5173/auth/callback/...` as a redirect URI at the provider.

### Database migrations

Migrations run on every start. To work with them by hand:

```bash
docker compose exec backend python manage.py showmigrations
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py createsuperuser   # for /admin/
```

After changing a model, generate the migration on your machine, so the file lands in the repository:

```bash
docker compose run --rm --no-deps --user root --entrypoint python \
  -v ./backend:/app backend manage.py makemigrations
```

### Payments

1. Create **test mode** API keys in the [Razorpay dashboard](https://dashboard.razorpay.com/app/keys) and set
   `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. Optional: add a webhook for `payment.captured` pointing to `https://<your-host>/api/payments/razorpay/webhook/`
   and set `RAZORPAY_WEBHOOK_SECRET`. It confirms bookings when someone closes the tab right after paying.

A refund that fails is kept as "in progress". Run
`docker compose exec backend python manage.py process_refunds` on a schedule to retry.

## Going to production

- Set a random `DJANGO_SECRET_KEY` and new database and storage passwords.
- Terminate TLS in front of the proxy, and set `FRONTEND_URL=https://...` and `DJANGO_ALLOWED_HOSTS`.
  Cookies become `Secure` automatically.
- Behind another proxy or load balancer, configure Nginx's `real_ip` module with its address. Otherwise all
  visitors share one rate limit.
- Set `SEED_DEMO_DATA=False`.
- Image storage uses a community build of MinIO, because the project stopped publishing official images.
  To use another S3-compatible service, change `S3_ENDPOINT_URL` in `docker-compose.yml` and the `storage`
  upstream in `nginx/nginx.conf`.

### The hosted demo

Docker Compose is the main way to run the app. The live demo runs the same code on Vercel's free plan: the
frontend as static files, and Django as a function ([api/index.py](api/index.py), [vercel.json](vercel.json)).
PostgreSQL is hosted by Neon. There is no MinIO, so `MEDIA_IN_DATABASE=True` keeps uploaded images in Postgres.
Vercel rejects requests above 4.5 MB, so images there must be slightly smaller than the usual 5 MB.

To deploy your own copy:

1. Create a Vercel project and connect a Neon database, which sets `POSTGRES_HOST`, `POSTGRES_USER` and
   `POSTGRES_PASSWORD`.
2. Set `POSTGRES_DB`, `PGSSLMODE=require`, `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `FRONTEND_URL`,
   `MEDIA_IN_DATABASE=True`, `WHITENOISE_USE_FINDERS=True` and the Google credentials.
3. Run `migrate`, `createcachetable` and optionally `seed_demo` against that database from your machine. Do this
   after every change to the models; Vercel does not run migrations.
4. Run `vercel deploy --prod`, and add `{FRONTEND_URL}/auth/callback/google` as a redirect URI in Google Cloud Console.
