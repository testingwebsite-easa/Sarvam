# SARVAM 2027 — Intercollegiate Cultural Festival

Multi-page web application for **SARVAM 2027**, hosted by **EASA College of Engineering and Technology (Autonomous)**, Coimbatore — *THE STAGE IS YOURS. A Celebration of Culture, Creativity & Talent.*

## Tech Stack

- **Frontend:** React 19, Vite 8, React Router DOM 7, Tailwind CSS v4, GSAP + ScrollTrigger, Framer Motion, Lenis Smooth Scroll, Lucide React, React Three Fiber + Three.js
- **Backend:** Express 5, Supabase PostgreSQL (`@supabase/supabase-js`), Zod v4 validation, Helmet security headers, Express Rate Limit

---

## Multi-Page Routes

- `/` — Home (Cultural Chaos Hero, Festival Marquee, Story Preview, Featured Events, Highlights, Registration CTA)
- `/about` — About SARVAM (History, Storytelling, Cultural Photography, Configurable Stats, Objectives, Organizing Committee)
- `/events` — All Events (Poster-style cards, Category Filtering, Search)
- `/events/:slug` — Event Details (Full-width banner, Rules, Eligibility, Fees, Venue/Timing, Coordinator Desk)
- `/schedule` — Festival Schedule (Interactive ScrollTrigger Timeline with Day & Track Filters)
- `/gallery` — Photo & Video Gallery (Animated Masonry Grid, Photo/Reel Filter Tabs, Fullscreen Lightbox)
- `/registration` — Event Registration (Multi-step Form, Team Roster, Validation, Live Duplicate Check, Digital Pass)
- `/sponsors` — Sponsors & Partners (Dual-Track Marquee, Tiers, Live Sponsorship Enquiry)
- `/contact` — Contact & Campus Map (Coordinators, EASA Address, Transit Map, Direct Inquiry Form)
- `/rules` — General Rules & Guidelines
- `/login` — Organizer Sign-In (Supabase Auth Email/Password, Magic Link & Reset + Organizer Credential fallback)
- `/admin` — Protected Organizer Dashboard (`<ProtectedRoute requireOrganizer>`, redirects to `/login` when unauthenticated; unlisted from public nav)
- `*` — Custom 404 Page

## Organizer Dashboard & Supabase Auth (`/login` & `/admin`)

`/admin` is wrapped in `<ProtectedRoute requireOrganizer>` on the frontend and enforced by `requireAdmin` on every `/api/admin/*` route on the backend.

- **Supabase Auth (Recommended):** Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (frontend) plus `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `SUPABASE_JWKS_URL` (backend, verified via `@supabase/server`). Grant organizer permissions strictly via server-side `app_metadata.role = "organizer"` (never `user_metadata`) or `ADMIN_ORGANIZER_EMAILS`.
- **Fallback / Android Scanner Login:** Username `admin` / Password `sarvam2027admin` (seeded only when `admin_users` is empty; change immediately via **Inquiries & Security** or `.env`).
- **Capabilities:** Inspect/filter/export registrations to CSV, edit event rules/fees/time slots live, manage Day 01/Day 02 schedule timelines, review inquiries, and update organizer password.

---

## Quick Start

```bash
npm install
npm run dev      # Vite dev server (5173) + Express API (3001)
```

### Production Build & Load-Balanced Server
```bash
npm run build
npm start          # Single production server on port 3001
npm run start:lb   # Built-in Layer-7 Least-Connections Load Balancer -> worker pool (3101..3104)
npm run start:cluster # Multi-core Node cluster mode (round-robin)
npm run dev:lb     # Vite dev frontend proxied into the multi-worker Load Balancer
```

- **Nginx Upstream Load Balancer:** Ready-to-deploy config at [`deploy/nginx.conf`](deploy/nginx.conf) (`least_conn`, health checks, `proxy_next_upstream` failover, static caching).
- **PM2 Cluster:** [`ecosystem.config.cjs`](ecosystem.config.cjs) (`instances: 'max'`, `exec_mode: 'cluster'`).
- **Health & Readiness Endpoints:** `GET /api/health`, `GET /api/health/live`, `GET /api/health/ready`, `GET /api/lb/health`, and authenticated `GET /api/admin/lb-status`.

## Security Hardening & Audit

```bash
npm run security:check   # Launches isolated multi-worker server & tests 12 security defenses
```

- **WAF & Injection Guard:** Blocks SQL injection (`SQLI_ATTEMPT`), XSS/script/event-handler payloads (`XSS_ATTEMPT`), prototype pollution (`__proto__`, `constructor`), path probes (`.env`, `.git`, `.sqlite`, traversal), parameter pollution, and oversized bodies (`413`).
- **Auth & CSRF Protection:** Shared Supabase persistent brute-force login lockout (`5` failed attempts -> `15m` lock), `token_version` cross-worker session revocation on password change or manual revoke, `SameSite=Strict` + `HttpOnly` cookies, Fetch-Metadata (`Sec-Fetch-Site`), Origin/Content-Type checks, and double-submit `X-CSRF-Token` validation on admin mutations.
- **Auto-IP Quarantine & Organizer Security Console:** Repeated malicious probes (`>= 6` high/critical hits) automatically quarantine the source IP; `/admin` → **Inquiries & Security** shows live blocked counts, quarantined IPs with one-click unblock, active lockouts, and recent threat logs.
