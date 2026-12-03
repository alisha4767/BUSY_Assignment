# Decisions

## Decision 1 — 3-Tier Split vs Monolithic Next.js Full-Stack

- **Chose:** 3-tier architecture (`frontend/` Next.js on Vercel + `backend/` Express/TypeScript on Render + `database/` Supabase PostgreSQL).
- **Rejected:** Putting API routes inside Next.js (`app/api/*`).
- **Why:** Clean separation of concerns between the UI layer (`frontend/`), domain/RBAC/CSV API (`backend/`), and PostgreSQL (`database/`). Makes the Express backend independently deployable, testable, and easy to inspect.
- **Trade-off:** Requires CORS configuration and dual deployment (Render + Vercel), plus Render free tier can cold-start after idle.

## Decision 2 — Bearer JWT + HTTP-Only Cookie vs Cookie-Only Auth

- **Chose:** Return a signed JWT in `POST /api/auth/login` (stored in `localStorage` and sent via `Authorization: Bearer <token>`) **in addition** to setting an HTTP-only `fm_token` cookie.
- **Rejected:** Relying exclusively on `Set-Cookie` across Vercel (`*.vercel.app`) and Render (`*.onrender.com`).
- **Why:** Modern browsers increasingly block third-party cookies across separate domains (`vercel.app` -> `onrender.com`). Supporting `Authorization: Bearer` alongside cookies guarantees authentication works reliably in all browsers when deployed across two hosts.
- **Later reversed:** Initially planned cookie-only auth (`credentials: 'include'`), then reversed to dual Bearer + cookie once the 3-tier cross-origin deployment (Vercel + Render) was chosen.

## Decision 3 — Keying `AlertDismissal` to `serviceRecordId` Instead of `vehicleId`

- **Chose:** `alert_dismissals.service_record_id` (`@unique`) linked to the specific overdue `ServiceRecord`.
- **Rejected:** Storing a `dismissed_until` or `alert_dismissed` boolean directly on `vehicles`.
- **Why:** Goal 10 requires that if a fleet manager dismisses an overdue alert for a vehicle, it stays dismissed for *that* cycle, **but returns** if the vehicle completes service, becomes due again on its next cycle, and passes the grace period unbooked. Keying dismissals to `serviceRecordId` models this rule naturally with zero extra reset logic.

## Decision 4 — Prisma ORM + PostgreSQL Transactions vs Raw SQL

- **Chose:** Prisma ORM (`schema.prisma` + `prisma.$transaction`).
- **Rejected:** Writing raw `pg` SQL queries by hand.
- **Why:** Service completion, bulk CSV odometer updates, and technician assignments each touch 2–4 tables (`vehicles`, `service_records`, `odometer_logs`, `service_timeline_events`) and must succeed or roll back atomically. Prisma gives us type-safe queries, clean migrations, and concise transactions.

## Decision 5 — System Font Stack vs `next/font/google`

- **Chose:** Tailwind's `font-sans antialiased` system font stack.
- **Rejected:** Fetching `Inter` at build time via `next/font/google`.
- **Why:** `next/font/google` makes external network requests to `fonts.googleapis.com` during `next build`, which fails in offline/sandboxed build environments. Using system fonts keeps builds deterministic and fast everywhere.

## Decision 6 — Supabase Session Pooler vs Direct Connection on Render

- **Chose:** Supabase Session Pooler (`aws-1-ap-northeast-2.pooler.supabase.com:5432`) for `DATABASE_URL` and `DIRECT_URL` on Render.
- **Rejected:** Supabase Direct Connection (`db.<project>.supabase.co:5432`).
- **Why:** Render's free tier only supports IPv4 outbound networking, while Supabase's direct host is IPv6-only, causing production login/signup requests to time out. Switching to the IPv4-compatible Session Pooler resolved the timeout immediately.
