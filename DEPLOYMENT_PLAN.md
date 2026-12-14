# SM SPORTS — PRODUCTION DEPLOYMENT PLAN (PHASE 1)

**Architecture:** 2 Independent Next.js 16 Frontends (Vercel) + 1 NestJS/Fastify API (Railway/Render) + Managed PostgreSQL (Neon/Supabase) + Cloudinary (Media) + Resend (Email) + Optional Shiprocket (Shipping).  
**Zero Docker Policy:** No `Dockerfile`, `docker-compose.yml`, Redis, BullMQ, or Meilisearch in local development or production.

---

## 1. Topology & Domains

| Service | Host | Root Directory | Build / Start Strategy |
|---|---|---|---|
| **Customer Storefront** (`sm-sports-storefront`) | Vercel (Project 1) | `store` | Next.js App Router on Node `22.x`; workspace packages resolved via Next.js `transpilePackages` |
| **Admin Dashboard** (`sm-sports-admin`) | Vercel (Project 2) | `admin` | Next.js App Router on Node `22.x`; workspace packages resolved via Next.js `transpilePackages` |
| **Backend API** (`sm-sports-api`) | Railway or Render (persistent Node service) | Repo root (building `packages/shared`, `packages/validation`, `packages/database`, `api`) | NestJS 11 + Fastify 5 on Node `22.x`; runs `drizzle-kit migrate` or release pre-command + `node api/dist/main.js` |
| **Database** | Neon or Supabase PostgreSQL | Managed service | Pooled PostgreSQL 16/17 with SSL (`?sslmode=require`); local dev uses PostgreSQL 17 on localhost |

---

## 2. Vercel Monorepo Configuration Audit (`store/vercel.json` & `admin/vercel.json`)

- **Why `1395146` / `5737eb0` had issues previously:** In `2a0592d`, `store/vercel.json` changed working directories (`cd ..`) inside commands, which conflicts cleanly with Vercel's **Root Directory = `store` / `admin`** when output directories or duplicated `cd ..` occur.
- **Clean Workspace-Aware Solution when Root Directory is `store` (or `admin`):**
  - Keep **Root Directory** set to `store` (Project 1) and `admin` (Project 2) in Vercel Project Settings, with Vercel's **"Include source files outside of the Root Directory in the Build Step"** enabled (default on Vercel).
  - Use a workspace-aware `vercel.json` (no duplicated directory changes and no local database dependency during `next build`):
    - **Store (`store/vercel.json`)**:
      - `framework: "nextjs"`
      - `installCommand: "pnpm --dir .. install --frozen-lockfile"` (installs workspace lockfile cleanly from root without leaving cwd shifted if chained, or `cd .. && pnpm install --frozen-lockfile` while `buildCommand` runs `pnpm build` inside `store`!).
      - Wait: setting `next.config.ts` with `transpilePackages: ['@sm-sports/shared', '@sm-sports/validation', '@sm-sports/ui']` allows `pnpm build` (`next build`) in `store/` and `admin/` to compile `@sm-sports/*` workspace TS sources directly via Next.js SWC without extra pre-build scripts or `cd ..` inside `buildCommand`!
  - Let's verify exact `pnpm --dir ..` vs `pnpm install --frozen-lockfile` lockfile behavior during Phase 11 testing.
  - Neither `store` nor `admin` requires `DATABASE_URL` at build or runtime (`page.tsx` uses dynamic/revalidate API fetches that fall back gracefully at build time only when prerendering if explicitly configured `force-dynamic`, or fail loudly in runtime browser/server requests if `NEXT_PUBLIC_API_URL` is absent in production!). Wait: check Phase 11: *"Never use production localhost fallbacks. Production startup must fail clearly if a required secret or API URL is missing."* Ensure `store/` pages that hit `/api/v1` during SSR use `export const dynamic = 'force-dynamic'` (or safe build-time API configuration) so `next build` succeeds without hitting localhost while runtime requests enforce `NEXT_PUBLIC_API_URL`!

---

## 3. Environment Variables Inventory

### Storefront (`store/` — Vercel Project 1)
- `NEXT_PUBLIC_API_URL` — Required in production (`https://api.yourdomain.com`)
- `NEXT_PUBLIC_STOREFRONT_URL` — Production storefront HTTPS URL
- `NEXT_PUBLIC_ADMIN_URL` — Optional cross-link URL to Admin portal
- `NEXT_PUBLIC_RAZORPAY_KEY_ID` — Razorpay public Key ID (`rzp_live_...` / test `rzp_test_...`)

### Admin Dashboard (`admin/` — Vercel Project 2)
- `NEXT_PUBLIC_API_URL` — Required in production (`https://api.yourdomain.com`)
- `NEXT_PUBLIC_ADMIN_URL` — Production admin HTTPS URL
- `NEXT_PUBLIC_STOREFRONT_URL` — Storefront HTTPS URL ("View Live Store" link)

### Backend API (`api/` — Railway / Render)
- `NODE_ENV=production`
- `PORT=4000`
- `API_PREFIX=api/v1`
- `DATABASE_URL` — Required PostgreSQL connection string (`postgresql://...`)
- `DB_SSL=true` (when using managed cloud Postgres)
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` — Required 32+ char secrets
- `ENCRYPTION_KEY` — Required 32+ char secret for 2FA secret encryption & webhook/config security
- `CORS_ORIGINS` — Comma-separated HTTPS origins (`https://store.example.com,https://admin.example.com`)
- `COOKIE_DOMAIN` / `COOKIE_SAMESITE` — Cookie settings for HTTP-only refresh tokens across domains
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_WEBHOOK_TOKEN` (optional until configured)

---

## 4. Production Health, Migrations & Webhook Cutover

1. **Database Rollout:** Run `drizzle-kit migrate` against managed PostgreSQL, followed by `bootstrap-admin` (one-time interactive/env Super Admin creation). Never run demo seeders in production.
2. **Health Endpoint (`GET /api/v1/health`):** Verifies PostgreSQL pool connectivity (`SELECT 1`) and accurately reports integration configuration status (`razorpay`, `cloudinary`, `resend`, `shiprocket`) without revealing credentials.
3. **Razorpay Webhook:** Register `https://<api-domain>/api/v1/payments/razorpay/webhook` in Razorpay Dashboard for `payment.captured`, `payment.failed`, `refund.processed`, `refund.failed` using `RAZORPAY_WEBHOOK_SECRET`.
4. **Shiprocket Webhook (Optional):** Register `https://<api-domain>/api/v1/shipping/webhook` when Shiprocket credentials are enabled.
