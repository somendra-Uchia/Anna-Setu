# AnnaSetu (अन्नसेतु) — Surplus Food Rescue & Distribution Platform

A **Phase 1 donation-first** multi-role surplus food rescue, allocation, logistics, and traceability platform designed for India.

> **Core Principle:** Food safety always takes priority over completing a transaction. Operational countdown timers support timely coordination and do not independently certify or guarantee food safety.

---

## 1. Architecture Overview

Built as a maintainable **modular monolith** on the workspace's production stack:

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 with exact custom design tokens (`#173F32` forest green, `#216A4A` action green, `#F6F4EC` warm ivory, `#FFFFFF` surface)
- **Typography:** Manrope (headings), Inter (body), Noto Sans Devanagari (Hindi fallback)
- **Database:** PostgreSQL with Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`)
- **Maps:** OpenStreetMap + Leaflet (client-only dynamic import, zero paid key required)
- **Validation:** Zod on all API endpoints
- **Replaceable Provider Interfaces (`src/lib/providers.ts`):**
  - `OtpProvider` — clearly labelled `MockOtpProvider` for local/preview (`ALLOW_MOCK_OTP=true`), swappable to MSG91/Twilio
  - `StorageProvider` — `LocalStorageProvider` (`./storage/uploads`) with MIME/size validation & private prefixing, swappable to S3
  - `RoutingProvider` — `HaversineRoutingProvider` (explicitly labelled *approx. straight-line*, never presented as road ETA), swappable to OSRM/OpenRouteService

### Note on Stack Choice
The repository template provides Next.js App Router + PostgreSQL + Drizzle ORM. All domain boundaries (identity, safety engine, geo matching, transactional allocation, logistics state machine, audit/impact) are cleanly separated under `src/lib/` and `src/app/api/`.

---

## 2. Setup Instructions

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (see .env.example)
cp .env.example .env

# 3. Push Drizzle schema to PostgreSQL
npx drizzle-kit push --force

# 4. Seed safety rules + clearly labelled demo data (idempotent)
npx tsx src/db/seed.ts

# 5. Run development server (or build & start for production)
npm run dev
```

---

## 3. Demo Credentials (Development Mock OTP)

All seeded records are tagged `is_demo = true` and kept strictly separate from live verified impact metrics. Visit `/auth` and click any demo account (or enter the phone number) to request a **Development Mock OTP** (displayed on screen; no SMS sent):

| Role | Name / Organisation | Phone | Status |
|---|---|---|---|
| **Admin / Inspector** | Meera Nair | `+91 9000000001` | Approved |
| **Supplier** | Shubha Mangala Convention Hall | `+91 9000000002` | Approved |
| **Supplier #2** | Kaveri Heritage Caterers | `+91 9000000006` | Approved |
| **Supplier (Pending)** | Royal Orchid Banquet | `+91 9000000007` | Pending |
| **NGO / Receiver** | Asha Kiran Community Kitchen | `+91 9000000003` | Approved |
| **NGO #2** | Karuna Shelter & Old-Age Home | `+91 9000000008` | Approved |
| **NGO (Pending)** | Seva Sadan Children's Trust | `+91 9000000009` | Pending |
| **Volunteer** | Arjun Gowda (Auto-rickshaw) | `+91 9000000004` | Approved |
| **Volunteer #2** | Kavita Rao (Car) | `+91 9000000005` | Approved |

---

## 4. Database Schema (`src/db/schema.ts`)

All timestamps are stored in UTC (`timestamptz`) and formatted in `Asia/Kolkata` (IST).

- **Identity:** `users`, `sessions` (HMAC-SHA256 hashed tokens), `otp_requests` (rate-limited), `organisations`, `organisation_documents`, `consent_records`
- **Locations:** `locations` (indexed `latitude`/`longitude`, gate notes, default flag)
- **Food & Safety:** `safety_configs` (admin-editable rules per category & storage type), `food_listings` (immediate & pre-event), `food_batches` (with PostgreSQL `CHECK` constraint enforcing `remaining >= 0`, `allocated >= 0`, and `allocated + remaining = total`), `food_safety_checks`
- **Logistics:** `ngo_capacities`, `allocations`, `volunteer_tasks`, `uploaded_evidence`
- **Trust & Impact:** `verification_records`, `notifications`, `impact_records` (created **only** on NGO-confirmed delivery), `disputes`, `audit_logs`

---

## 5. Key API Endpoints

- **Auth:** `POST /api/auth/request-otp`, `POST /api/auth/verify-otp`, `POST /api/auth/logout`, `GET|PATCH /api/auth/me`, `POST /api/auth/onboard`
- **Uploads:** `POST /api/uploads`, `GET /api/uploads/[filename]` (private docs require owner or admin session)
- **Organisations:** `GET|PATCH /api/organisations`, `POST /api/organisations/verification`, `GET|POST|DELETE /api/organisations/locations`
- **Listings & Safety:** `GET|POST /api/listings`, `GET|PATCH /api/listings/[id]`, `GET /api/listings/[id]/batches`, `POST /api/listings/[id]/safety`
- **Discovery:** `GET /api/food/nearby`, `GET /api/food/search`
- **Allocations:** `GET|POST /api/allocations` (uses `SELECT ... FOR UPDATE` row locking inside a transaction), `GET|PATCH /api/allocations/[id]` (NGO receipt confirmation), `POST /api/allocations/[id]/cancel`
- **NGO:** `GET|PUT /api/ngo/capacity`, `GET /api/ngo/incoming`
- **Volunteers:** `GET /api/volunteer/tasks`, `PATCH /api/volunteer/tasks/[id]` (enforced state machine), `POST /api/volunteer/tasks/[id]/pickup`, `POST /api/volunteer/tasks/[id]/delivery`
- **Trust & Public:** `GET|PATCH /api/notifications`, `GET|POST /api/disputes`, `GET /api/trace/[batchCode]` (public, zero PII), `GET /api/impact` (separates `real` vs `demo`)
- **Admin (RBAC enforced):** `/api/admin/verifications`, `/api/admin/listings`, `/api/admin/disputes`, `/api/admin/analytics`, `/api/admin/safety-config`, `/api/admin/tasks/assign`

---

## 6. Testing

Run the automated end-to-end verification script against a running server (`http://127.0.0.1:3000`):

```bash
npx tsx scripts/verify-e2e.ts
```

It tests:
1. OTP authentication & role-based access control (including blocking unverified suppliers)
2. Server-side food-safety rejection (returned plates & out-of-range temperature)
3. Eligible multi-dish listing creation & Safe-Till computation
4. **Concurrent** partial allocation requests verifying zero over-allocation
5. Volunteer state-machine enforcement, pickup with temperature & photo evidence, delivery with evidence
6. NGO receipt confirmation & verified impact record creation
7. Public `/api/trace/[batchCode]` PII leak check (no phone numbers/emails/private addresses)
8. Admin verification & live analytics

---

## 7. Known Limitations & Planned Phases

- **Phase 1 Only:** Channel B (discounted commercial marketplace, UPI payments, cross-subsidy ledger, sponsors, QR label printing) and Phase 3 (WhatsApp Business, missed-call/voice, offline-first volunteer sync, caterer waste analytics) are intentionally excluded until legal and operational review.
- **Mock OTP:** In production, set `ALLOW_MOCK_OTP=false` and configure a real SMS provider in `src/lib/providers.ts`.
- **Geospatial:** Uses indexed `doublePrecision` coordinates with Haversine distance (explicitly labelled approximate). Upgrade to PostGIS + OSRM/OpenRouteService when deploying multi-city road routing.
- **File Storage:** Local disk (`./storage/uploads`) in development; swap `getStorageProvider()` to S3-compatible storage in production.
