# AI prompts

## 1. Initial Requirements & Architecture Analysis

### Prompt
Read all existing files (`README.md`, `SUBMISSION.md`, `.gitignore`, and `docs/*`), understand the 10 mandatory goals, initialize Git, and recommend the architecture and folder structure.

### What you got
A structured summary of all 10 goals, a `PROJECT_REFERENCE.md` tracking file, and a 3-tier architecture recommendation (`frontend/` Next.js on Vercel + `backend/` Express/TypeScript on Render + `database/` Supabase PostgreSQL).

### What you corrected
Adjusted the folder layout so all project folders (`frontend/`, `backend/`, `database/`, `docs/`) sit directly inside `c:\Busy_Assignment` rather than inside the extracted zip subfolder.

## 2. Database Schema & Business Logic (`dueEngine.ts` + Express Routes)

### Prompt
Design the Prisma schema for Supabase PostgreSQL and implement Express routes for RBAC, vehicles, strict service lifecycle transitions (`DUE -> BOOKED -> IN_SERVICE -> COMPLETED`), server-side search/pagination, bulk CSV odometer upload, CSV export, 8-week dashboard, immutable timeline, and overdue alerts.

### What you got
Full Prisma schema (`schema.prisma`), `dueEngine.ts`, and modular Express route files (`auth.ts`, `vehicles.ts`, `serviceRecords.ts`, `csv.ts`, `dashboard.ts`, `alerts.ts`).

### What you corrected (Bad Output #1 — Express v5 `req.params` Typing)
Running `tsc` on `backend/` failed with 54 lines of TypeScript errors because `@types/express@5` types `req.params.id` as `string | string[]`, which broke Prisma `include` type narrowing. Fixed by explicitly normalizing `const id = String(req.params.id)` at the top of each route handler.

## 3. Next.js Frontend & Production Build

### Prompt
Build an interactive, animated Next.js App Router frontend with Tailwind CSS, Framer Motion, and Recharts covering Dashboard, Vehicles, Service Records, Service Detail/Timeline, Bulk CSV Upload, and Overdue Alerts.

### What you got
All pages and components (`AppShell`, `StatusBadge`, `AuthContext`, and all 7 app routes).

### What you corrected (Bad Output #2 — `next/font/google` Build Failure)
`next build` failed when `next/font/google` tried to fetch `Inter` from `fonts.googleapis.com` inside an offline build environment. Removed `next/font/google` in `layout.tsx` and switched to Tailwind's `font-sans antialiased` stack so builds succeed deterministically offline and in CI.

## 4. Signup Validation & Production Deployment (Render + Vercel + Supabase)

### Prompt
Add user/technician signup with genuine email validation, password confirmation, show/hide password toggles, and deploy the 3-tier app to Render and Vercel.

### What you got
`POST /api/auth/signup`, updated `/login` UI with Sign In / Create Account tabs, and production deployment configs.

### What you corrected (Bad Output #3 — Broken DNS Delegation & IPv6 Timeout)
1. **Fake/broken email domain (`sam@sa.co`):** `sa.co` returned `SERVFAIL / REFUSED` rather than `ENOTFOUND`, bypassing the initial DNS fallback. Updated `isGenuineEmailDomain()` in `backend/src/routes/auth.ts` to strictly require valid MX records in production (`NODE_ENV=production`).
2. **Render → Supabase timeout:** Render's IPv4-only network timed out against Supabase's IPv6 direct host; switched to Supabase's IPv4 Session Pooler URI.
3. **Edge duplicate password eye icon:** Added `input[type='password']::-ms-reveal { display: none; }` in `globals.css`.
