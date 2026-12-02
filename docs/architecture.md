# Architecture

## 1. Moving Pieces & How They Communicate

This system is a **3-tier web application** organized into `frontend/`, `backend/`, and `database/`:

1. **Frontend (`frontend/` — Next.js App Router, TypeScript, Tailwind CSS, Framer Motion, Recharts)**
   - Renders the interactive UI: Dashboard, Fleet Vehicles, Service Records (server-side search/filter/sort/pagination), Service Detail & Immutable Timeline, Bulk Odometer CSV Upload, and Overdue Alerts.
   - Communicates with the backend over HTTPS JSON REST endpoints (`NEXT_PUBLIC_API_URL`) using `fetch` with `Authorization: Bearer <jwt>` and `credentials: 'include'`.

2. **Backend API (`backend/` — Node.js, Express, TypeScript, Prisma ORM, Zod)**
   - Enforces authentication (`bcryptjs` + signed JWT), role-based access control (`FLEET_MANAGER` vs `TECHNICIAN`), the strict service lifecycle state machine (`DUE -> BOOKED -> IN_SERVICE -> COMPLETED`), automatic Due evaluation (`dueEngine.ts`), CSV parsing/export, and append-only audit logging.
   - Talks to PostgreSQL via Prisma Client using pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connections.

3. **Database (`database/` + Supabase PostgreSQL)**
   - Stores all relational entities (`users`, `vehicles`, `service_records`, `service_assignments`, `service_timeline_events`, `odometer_logs`, `alert_dismissals`) with foreign keys, unique constraints, and indexes.

## 2. Where Each Piece Runs

| Layer | Folder | Hosting Provider |
|---|---|---|
| Frontend | `frontend/` | **Vercel** (Free Hobby Tier) |
| Backend API | `backend/` | **Render** (Free Web Service) |
| Database | `database/` + `backend/prisma/` | **Supabase** (Free Managed PostgreSQL) |

## 3. End-to-End Request Path (Example: Completing a Service Record)

1. A technician opens `/services/[id]` in the browser and clicks **Complete Service & Reset Intervals** with `completedOdometer = 112600`.
2. Next.js sends `POST ${NEXT_PUBLIC_API_URL}/api/service-records/:id/transition` with `{ targetStatus: "COMPLETED", completedOdometer: 112600 }` and the JWT `Authorization` header.
3. Express `requireAuth` verifies the JWT and attaches `req.user`.
4. The route handler checks `canAccessRecord()` to confirm the technician is assigned to this record (returning `403` otherwise) and validates the state transition (`IN_SERVICE -> COMPLETED` is allowed; any other move returns `400` with an explanation).
5. Inside a single `prisma.$transaction`:
   - `service_records.status` is updated to `COMPLETED` with `completedAt` and `completedOdometer`.
   - `vehicles.currentOdometer`, `lastServiceDate`, and `lastServiceOdometer` are reset to the completion values.
   - An `odometer_logs` row is inserted if the odometer increased.
   - An immutable `service_timeline_events` row (`STATUS_CHANGED`: `IN_SERVICE -> COMPLETED`) is appended.
6. Express returns `200 OK` with the updated record; the frontend refreshes the lifecycle stepper, timeline, and navigation alert badge.

## 4. What We Decided *Not* to Build

- **Stretch goals** (fuel tracking, parts inventory, driver trip logs, GPS integration) — deliberately excluded to keep all 10 mandatory goals solid and well-tested within the 12-hour budget.
- **Email/SMS push notifications** — overdue alerts are surfaced in-app via the navigation badge and `/alerts` page rather than external SMTP/Twilio integrations.
- **Self-registration / password reset** — accounts are seeded and role-scoped (`FLEET_MANAGER`, `TECHNICIAN`) so demo reviewers can sign in immediately without email verification friction.
