# Submission

Fill this in and commit it. This is the first file we open.

## Links

- **GitHub repository:** https://github.com/alisha4767/BUSY_Assignment
- **Live application:** https://busy-assignment-five.vercel.app
- **Backend API (Render):** https://fleetflow-api-kgd7.onrender.com

## Notes for the reviewer

- **3-tier architecture:** Frontend (`frontend/`) on Vercel, Express + Prisma API (`backend/`) on Render, PostgreSQL (`database/`) on Supabase (connected via IPv4 Session Pooler).
- **Cold start note:** The Render free tier sleeps when idle and the first API request can take ~50–60 seconds to wake up.
- **Demo accounts & Signup:** Use the one-click **Example Demo Accounts** buttons on `/login`, enter the credentials below, or create a new Fleet Manager / Technician account with a genuine email address (validated via DNS MX records).

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Fleet Manager (`FLEET_MANAGER`) | `manager@fleetflow.demo` | `Manager@123` |
| Technician (`TECHNICIAN`) | `alex@fleetflow.demo` | `Tech@123` |
| Technician (`TECHNICIAN`) | `priya@fleetflow.demo` | `Tech@123` |
| Technician (`TECHNICIAN`) | `carlos@fleetflow.demo` | `Tech@123` |

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | Next.js 15 (App Router, TypeScript), Tailwind CSS, Framer Motion, Recharts | Fast, type-safe React UI with smooth animations and interactive 8-week charts. |
| Backend | Node.js, Express, TypeScript, Prisma ORM, Zod, `bcryptjs`, `jsonwebtoken` | Clean separation of business rules, RBAC, state machine enforcement, and CSV processing. |
| Database | Supabase (Managed PostgreSQL) | Relational integrity, foreign keys, unique constraints, and atomic transactions. |
| Hosting | Vercel (Frontend) + Render (Backend) + Supabase (Database) | Free-tier 3-tier deployment with zero secrets committed to Git. |

## Goal checklist

Mark each honestly. Partial is fine — say what is partial.

| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts and roles | Done | Email/password login + server-enforced `FLEET_MANAGER` vs `TECHNICIAN` RBAC across all routes. |
| 2 | Vehicles | Done | Create, edit, archive, restore, intervals, and vehicle detail service/odometer history. |
| 3 | Service records | Done | Tied to 1 vehicle, description editable by manager or assigned tech, assignments by manager only. |
| 4 | Service lifecycle with rules | Done | Strict `DUE -> BOOKED -> IN_SERVICE -> COMPLETED`; auto-Due on date/mileage; illegal moves rejected with 400. |
| 5 | Assignment | Done | Many-to-many techs <-> records; unified technician list across all assigned vehicles. |
| 6 | Finding service records | Done | Server-side search, filters (vehicle, status, technician), sorting, and pagination with total match count. |
| 7 | Bulk odometer CSV & export | Done | Per-row partial-success report rejecting lower/invalid readings + full service history CSV export. |
| 8 | Dashboard | Done | 4 KPI cards, status & technician breakdowns, and 8-week completed services bar chart. |
| 9 | Immutable timeline | Done | Append-only audit log of creation, status changes, assignments, description edits, and notes. |
| 10 | Overdue service alerts | Done | Alerts list + nav count badge; dismissible per service cycle so future overdue cycles reappear. |

## How much time did you actually spend?

~10 hours across architecture, database schema, backend API, animated frontend UI, verification, and documentation.

## What would you do next, with another 12 hours?

- Add automated integration tests (Vitest + Supertest) covering every RBAC boundary, state transition rejection, and CSV edge case.
- Move the date-based due evaluation from `GET /api/vehicles` into a scheduled background cron job.
- Add PostgreSQL `pg_trgm` GIN indexes for fast substring search at 100x scale.

## What are you least happy with in this codebase, and why?

The date-based due check runs inside `GET /api/vehicles` when the fleet list is loaded rather than on a background scheduler, which keeps deployment simple on free tiers but wouldn't scale cleanly to thousands of vehicles.
