# Infosys Aptitude Test — Exam Admin Portal

Full-stack exam delivery and live monitoring system built with **Next.js 14 (App Router)**, **Drizzle ORM**, **Vercel Postgres (Neon)**, and **SWR** polling, integrated with the existing standalone `Infosys_Aptitude_Test_Responsive.html`.

## Features

- **Offline-resilient candidate exam** (`/exam` and `/exam.html`, mirrored from `Infosys_Aptitude_Test_Responsive.html`):
  - Preserves all existing `localStorage` state, PIN pool validation, full-screen/tab-switch violation guard, timer, scoring, and answer explanations.
  - Sends non-blocking telemetry calls wrapped in `try/catch`:
    1. `POST /api/attempt/start` on `startExam()` — saves `attemptId` on `ATT`
    2. `POST /api/attempt/heartbeat` every `10s` while the attempt is active
    3. `POST /api/attempt/finish` inside `submitExam()` (`finished` | `violation` | `timed_out`)
- **Password-protected Admin Dashboard** (`/admin`):
  - Single admin password (`ADMIN_PASSWORD`) verified in constant time and stored as a signed HTTP-only cookie (`exam_admin_session`, 24h expiry).
  - Auto-refreshes every **5 seconds** via SWR.
  - Live derived `currently_working` status (`status = 'in_progress' AND last_heartbeat > now() - interval '30 seconds'`) to distinguish active candidates from abandoned tabs.
  - Filter buttons (`All`, `Currently working`, `Finished`, `Violation`, `Timed out`), search by register number or name, expandable per-attempt history rows, and CSV export.

## Project Structure

```text
├── Infosys_Aptitude_Test_Responsive.html  # Patched original exam HTML
├── public/exam.html                       # Copy served at /exam and /exam.html
├── drizzle/0000_init.sql                  # SQL schema (candidates + attempts)
├── drizzle.config.ts                      # Drizzle Kit configuration
├── vercel.json                            # Vercel deployment config
└── src/
    ├── db/
    │   ├── schema.ts                      # Drizzle Postgres schema
    │   └── index.ts                       # Lazy Neon HTTP Drizzle client
    ├── lib/
    │   ├── auth.ts                        # Constant-time password & HMAC cookie auth
    │   ├── cors.ts                        # CORS helper for /api/attempt/*
    │   └── types.ts                       # Shared API response types
    ├── components/
    │   └── AdminDashboard.tsx             # Live SWR dashboard + login UI
    └── app/
        ├── page.tsx                       # Portal landing page (/exam, /admin)
        ├── admin/page.tsx                 # Server-checked admin page
        └── api/
            ├── attempt/start/route.ts     # POST /api/attempt/start
            ├── attempt/heartbeat/route.ts # POST /api/attempt/heartbeat
            ├── attempt/finish/route.ts    # POST /api/attempt/finish
            └── admin/
                ├── login/route.ts         # POST /api/admin/login
                ├── logout/route.ts        # POST /api/admin/logout
                └── candidates/route.ts    # GET /api/admin/candidates
```

## Database Schema

- **`candidates`**: `id`, `register_number` (unique), `name`, `created_at`
- **`attempts`**: `id`, `register_number` (FK), `pin_used`, `status` (`in_progress` | `finished` | `violation` | `timed_out`), `score`, `total_marks`, `started_at`, `finished_at`, `last_heartbeat`, `attempt_number`

## Local Setup

1. Copy `.env.example` to `.env.local` and set:
   - `POSTGRES_URL` (or `DATABASE_URL`) — from Vercel Postgres / Neon
   - `ADMIN_PASSWORD` — strong admin password
2. Install dependencies:
   ```bash
   npm install
   ```
3. Push schema to Postgres:
   ```bash
   npm run db:push
   ```
   *(Or run `drizzle/0000_init.sql` directly in the Neon/Vercel SQL editor.)*
4. Start the dev server:
   ```bash
   npm run dev
   ```
   - Portal: `http://localhost:3000`
   - Candidate Exam: `http://localhost:3000/exam`
   - Admin Dashboard: `http://localhost:3000/admin`

## Deploying to Vercel

1. Push this folder to your GitHub repo (`https://github.com/DK-code06/exam.git`):
   ```bash
   git init
   git add .
   git commit -m "Scaffold exam admin portal"
   git branch -M main
   git remote add origin https://github.com/DK-code06/exam.git
   git push -u origin main
   ```
2. Import the repo in Vercel (or run `vercel`).
3. Create a **Postgres** database via **Storage → Create Database → Postgres (Neon)** and link it to the project so `POSTGRES_URL` is auto-injected.
4. Add `ADMIN_PASSWORD` in **Project Settings → Environment Variables**.
5. Pull env vars locally and push the schema:
   ```bash
   vercel env pull .env.local
   npm run db:push
   ```
6. Deploy to production:
   ```bash
   vercel --prod
   ```

> **Note:** If you host `Infosys_Aptitude_Test_Responsive.html` separately from Vercel (or open it directly from disk), set `API_BASE` near the top of its `<script>` block to your deployed Vercel URL (e.g. `const API_BASE = 'https://your-app.vercel.app';`). CORS headers are already enabled on `/api/attempt/*`.
