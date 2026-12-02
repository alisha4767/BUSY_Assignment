# Plan

## 1. Work Breakdown & Sequencing

1. **Session 1 — Requirements, Git Setup & Architecture:** Read the brief, initialize Git, create `PROJECT_REFERENCE.md`, and connect Supabase PostgreSQL + GitHub remote.
2. **Session 2 — Database & Backend Core:** Design Prisma schema (`database/` + `backend/prisma/`), push to Supabase, implement Express auth/RBAC, vehicles CRUD + archive/restore, and due-evaluation engine.
3. **Session 3 — Service Lifecycle, Search, CSV, Dashboard & Alerts:** Implement strict state machine transitions, immutable audit timeline, server-side search/filter/sort/pagination, bulk CSV upload + export, 8-week dashboard aggregations, and overdue alert dismissals.
4. **Session 4 — Frontend UI & Animations:** Scaffold Next.js App Router + Tailwind + Framer Motion + Recharts, build all pages (`/login`, `/`, `/vehicles`, `/vehicles/[id]`, `/services`, `/services/[id]`, `/odometer-csv`, `/alerts`), and verify production builds.
5. **Session 5 — End-to-End Verification, Documentation & Deployment:** Seed realistic 8-week demo data, test both roles end-to-end, complete `docs/*` and `SUBMISSION.md`, and deploy to Render + Vercel.

## 2. Why This Order?

Building database schema -> backend business rules -> frontend UI -> deployment ensured that server-side RBAC, monotonic odometer checks, and state machine rejections were rock-solid before wiring the UI, avoiding rework.

## 3. Estimated vs Actual Time

- **Estimated:** ~12 hours total across planning, backend, frontend, testing, documentation, and deployment.
- **Actual:** Tracked in `SUBMISSION.md` upon final deployment.

## 4. What Was Cut

- All optional stretch ideas (trip logs, fuel tracking, parts inventory) were intentionally left out so 100% of effort went into the 10 mandatory goals and documentation.
