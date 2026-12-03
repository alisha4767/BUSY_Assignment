# Project Reference — Fleet Maintenance (Assignment 08)

> **Purpose:** Single source of truth for project requirements, 3-tier architecture, folder structure, credentials checklist, and live progress so any agent or developer can pick up seamlessly.

---

## 1. Assignment Overview & Timeline
- **Scenario:** Replace wall-calendar + whiteboard tracking for a delivery fleet with one unified Fleet Maintenance system.
- **Expected Effort:** ~12 hours
- **Submission Deadline:** Thursday, December 3, 2026
- **Submission Form:** https://forms.gle/uR54czVkSxWJsoPRA
- **Required Deliverables:**
  1. Public GitHub repository with **incremental, meaningful commits** (never a single squash/initial commit at the end).
  2. Live deployed URL (free tier) seeded with realistic demo data.
  3. Completed `SUBMISSION.md` (links, demo credentials, stack, self-assessment, reflection).
  4. Completed `docs/` files (`architecture.md`, `schema.md`, `plan.md`, `decisions.md`, `ai-prompts.md`).

---

## 2. Chosen 3-Tier Architecture & Folder Structure

```
c:\Busy_Assignment\
├── frontend/          # Next.js (App Router, TypeScript) + Tailwind CSS + Framer Motion + Recharts -> Vercel
├── backend/           # Express + TypeScript + Prisma ORM + Zod + JWT + CSV -> Render
├── database/          # SQL schema reference, seed scripts, sample CSVs -> Supabase (PostgreSQL)
├── docs/              # architecture.md, schema.md, plan.md, decisions.md, ai-prompts.md
├── README.md          # Assignment brief (keep intact or add setup section)
├── SUBMISSION.md      # Final submission summary
├── PROJECT_REFERENCE.md
└── .gitignore
```

- **Frontend (`frontend/` on Vercel):**
  - Next.js (App Router, TypeScript), Tailwind CSS, Framer Motion (smooth UI transitions & animations), Lucide icons, Recharts (8-week completion chart & breakdowns).
  - Communicates with the Express API via `NEXT_PUBLIC_API_URL` (with credentials/JWT).
- **Backend (`backend/` on Render):**
  - Node.js + Express + TypeScript, Prisma ORM, Zod validation, `bcryptjs` password hashing, `jsonwebtoken` (HTTP-only cookie / Bearer auth), `multer` + `csv-parse` for bulk odometer CSV, `csv-stringify` for service history export.
  - Enforces all RBAC, service lifecycle state machine (`Due -> Booked -> In Service -> Completed`), overdue grace-period rules, immutable audit timeline, and server-side search/filter/sort/pagination.
- **Database (`database/` + Supabase PostgreSQL):**
  - Managed PostgreSQL on Supabase (`DATABASE_URL` pooled + `DIRECT_URL` direct for Prisma migrations).

---

## 3. Core Requirements (10 Mandatory Goals)

| # | Goal | Key Rules & Server-Side Enforcement | Status |
|---|------|--------------------------------------|--------|
| 1 | **Accounts & Roles** | Email + password login. `fleet_manager` vs `technician` enforced on Express API. | Done |
| 2 | **Vehicles** | Registration number, make & model, current odometer, date interval (days), mileage interval. Edit, archive, restore (preserves history). | Done |
| 3 | **Service Records** | Belongs to 1 vehicle; description + assigned technicians. Created by manager; description editable by assigned tech/manager; assignments by manager only. | Done |
| 4 | **Service Lifecycle** | Strict `Due -> Booked -> In Service -> Completed`. Auto-Due on date OR mileage interval; Due past grace period = Overdue. Completed resets both counters. Illegal moves rejected by server. | Done |
| 5 | **Assignment** | Many-to-many techs <-> records. Manager only assigns/unassigns. Techs see unified list of assigned records. | Done |
| 6 | **Finding Service Records** | Server-side text search (description), filters (vehicle, status, technician), sort (scheduled date, status, last update), pagination + total count. | Done |
| 7 | **Bulk Odometer CSV & Export** | Per-row report: valid rows update odometer (+ Due check); lower/invalid rows rejected with reason; partial success allowed. Separate CSV export of service history. | Done |
| 8 | **Dashboard** | KPIs (due, in service, completed this week, overdue), breakdowns by status & technician, 8-week completed services chart. | Done |
| 9 | **Immutable Timeline** | Append-only audit log (created, status changes, assignments, notes). Cannot be edited or deleted. | Done |
| 10 | **Overdue Service Alerts** | Overdue alerts list + nav badge. Manager can dismiss per vehicle; reappears if vehicle becomes due & overdue again on next cycle. | Done |

---

## 4. Needed From User (Links & Environment Variables)

1. **GitHub:** Public repository URL (e.g. `https://github.com/<username>/fleet-maintenance`) + git push access.
2. **Supabase:**
   - Project URL / Dashboard link (optional)
   - `DATABASE_URL` (Connection pooling URI)
   - `DIRECT_URL` (Direct connection URI for migrations)
3. **Render:**
   - Account ready to deploy `backend/` as a Web Service (Node.js) -> gives us `BACKEND_URL` (e.g. `https://<app>.onrender.com`).
4. **Vercel:**
   - Account ready to deploy `frontend/` (Next.js, Root Directory: `frontend`) -> gives us `FRONTEND_URL` (e.g. `https://<app>.vercel.app`) for CORS & `SUBMISSION.md`.

*(Never commit `.env` files or secrets to GitHub!)*

---

## 5. Git & Progress Log

- **Repository Root:** `c:\Busy_Assignment`
- **GitHub Remote (`origin`):** `https://github.com/alisha4767/BUSY_Assignment.git`
- **Live Frontend (Vercel):** `https://busy-assignment-five.vercel.app`
- **Live Backend (Render):** `https://fleetflow-api-kgd7.onrender.com`
- **Current Branch:** `main`
- **Completed:**
  - `[2026-12-02]` Read and analyzed all assignment files (`README.md`, `SUBMISSION.md`, `.gitignore`, `docs/*`).
  - `[2026-12-02]` Initialized Git repository and created baseline commit (`4c0ccb4`).
  - `[2026-12-02]` Moved all project files directly into `c:\Busy_Assignment` and removed nested folder.
  - `[2026-12-02]` Updated `PROJECT_REFERENCE.md` for 3-tier architecture (`frontend/`, `backend/`, `database/`).
- **Next Steps (Awaiting User Permission + Links):**
  1. Connect GitHub remote (`origin`).
  2. Scaffold `database/`, `backend/`, and `frontend/` folders with incremental git commits.
  3. Build & test all 10 features locally, update `docs/*` and `SUBMISSION.md`, and deploy to Supabase + Render + Vercel.
