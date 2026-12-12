# SM Sports — Production Deployment Guide

This platform runs cleanly without mandatory Docker, Redis, or Meilisearch in production. Storefront and Admin deploy independently on **Vercel**, the NestJS Fastify API deploys on **Railway or Render**, and the database runs on managed PostgreSQL (**Neon** or **Supabase**).

---

## 1. Environment Strategy (Development · Testing · Production)

| Surface | Development | Testing / CI | Production |
|---|---|---|---|
| **Storefront (`store/`)** | `http://localhost:3000` | Next build / Playwright target | Vercel Project: **SM Sports Storefront** (`Root Directory: store`) |
| **Admin (`admin/`)** | `http://localhost:3001` | Next build / Playwright target | Vercel Project: **SM Sports Admin** (`Root Directory: admin`) |
| **API (`api/`)** | `http://localhost:4000/api/v1` | Jest + Supertest | Railway / Render Node 22.x service |
| **Database** | Local Postgres 16 | CI Postgres service container | Managed Neon or Supabase Postgres (`sslmode=require`) |
| **Redis / BullMQ** | Optional (`REDIS_URL` or `DISABLE_REDIS=true`) | Optional | Optional (Upstash Redis); omitted -> inline Resend dispatch |
| **Search** | PostgreSQL fallback (or local Meilisearch) | PostgreSQL fallback | PostgreSQL full-text / ILIKE (or managed Meilisearch) |

---

## 2. Vercel Deployment (Two Independent Projects)

Deploy **Storefront** and **Admin** as two separate Vercel projects connected to the same GitHub repository (`tysonpaul493-lab/SM-sports`).

> **Important Vercel Project Setting**: Under **Settings -> Build and Deployment**, ensure **Include files outside the root directory** is enabled so `cd .. && pnpm install --frozen-lockfile` and Turborepo workspace resolution (`@sm-sports/ui`, `@sm-sports/shared`, `@sm-sports/validation`) succeed cleanly.

### Project A — SM Sports Storefront
- **Framework Preset**: `Next.js`
- **Root Directory**: `store`
- **Node.js Version**: `22.x`
- **Install Command** (set in `store/vercel.json`):
  `cd .. && pnpm install --frozen-lockfile`
- **Build Command** (set in `store/vercel.json`):
  `cd .. && pnpm exec turbo run build --filter=@sm-sports/storefront`
- **Output Directory**: Configured explicitly as `.next` in `store/vercel.json` (never set to `public`, and never deploy from repo root without `Root Directory: store`)
- **Required Environment Variables**:
  - `NEXT_PUBLIC_API_URL` (e.g. `https://api.yourdomain.com/api/v1`)
  - `NEXT_PUBLIC_RAZORPAY_KEY_ID` (Razorpay public Key ID)
  - `NEXT_PUBLIC_STOREFRONT_URL` (e.g. `https://www.yourdomain.com`)
  - `NEXT_PUBLIC_ADMIN_URL` (Optional; enables Admin Portal links in footer/staff view)

### Project B — SM Sports Admin
- **Framework Preset**: `Next.js`
- **Root Directory**: `admin`
- **Node.js Version**: `22.x`
- **Install Command** (set in `admin/vercel.json`):
  `cd .. && pnpm install --frozen-lockfile`
- **Build Command** (set in `admin/vercel.json`):
  `cd .. && pnpm exec turbo run build --filter=@sm-sports/admin`
- **Output Directory**: Configured explicitly as `.next` in `admin/vercel.json` (never set to `public`)
- **Required Environment Variables**:
  - `NEXT_PUBLIC_API_URL` (e.g. `https://api.yourdomain.com/api/v1`)
  - `NEXT_PUBLIC_STOREFRONT_URL` (e.g. `https://www.yourdomain.com`)
  - `NEXT_PUBLIC_ADMIN_URL` (e.g. `https://admin.yourdomain.com`)

*(Note: `STANDALONE_BUILD=true` is only used inside optional `docker/*.Dockerfile` self-hosted container builds and is intentionally off on Vercel.)*

---

## 3. Backend Deployment (Railway or Render — Direct Node.js 22.x, No Docker Required)

Build & run natively with Node 22.x + pnpm (`railway.toml` / `render.yaml`), or optionally via `docker/api.Dockerfile`:

- **Build Command**:
  `pnpm install --frozen-lockfile && pnpm exec turbo run build --filter=@sm-sports/api`
- **Start Command**:
  `node api/dist/src/main.js`
- **Health Check Path**:
  `GET /api/v1/health` (reports PostgreSQL connectivity, storage provider readiness, optional Redis/Meilisearch state, plus Razorpay/Email/Shipping readiness).
- **Mandatory Production Environment Variables**:
  - `NODE_ENV=production`
  - `DATABASE_URL` (Managed PostgreSQL connection string)
  - `JWT_ACCESS_SECRET` (>= 32 random chars)
  - `JWT_REFRESH_SECRET` (>= 32 random chars)
  - `ENCRYPTION_KEY` (>= 32 random chars)
  - `CORS_ORIGINS` (comma-separated live Storefront & Admin HTTPS URLs, e.g. `https://www.yourdomain.com,https://admin.yourdomain.com`)
  - `API_PUBLIC_URL`, `STOREFRONT_URL`, `ADMIN_URL`
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - `STORAGE_PROVIDER=cloudinary`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - `RESEND_API_KEY`, `EMAIL_FROM`
  - Optional: `REDIS_URL` (leave empty or `DISABLE_REDIS=true` to run without Redis), `MEILISEARCH_HOST` + `MEILISEARCH_API_KEY`, `SHIPROCKET_EMAIL` + `SHIPROCKET_PASSWORD`

API startup enforces `validateProductionEnv()` and fails fast with a clear diagnostic if required secrets or `DATABASE_URL`/`CORS_ORIGINS` are missing in `NODE_ENV=production`.

---

## 4. Production Database Initialization & One-Time Admin Setup

1. Run Prisma client generation & migrations against your managed database:
   ```bash
   pnpm --filter @sm-sports/database db:generate
   pnpm --filter @sm-sports/database db:deploy
   ```
2. Seed production taxonomy/roles/categories safely (skips demo passwords, demo customers, fake orders, and placeholder GSTINs):
   ```bash
   NODE_ENV=production pnpm --filter @sm-sports/database db:seed
   ```
3. Bootstrap your single initial Super Admin user once:
   ```bash
   ADMIN_BOOTSTRAP_EMAIL="admin@yourdomain.com" ADMIN_BOOTSTRAP_PASSWORD="ReplaceWithStrongPassword123!" pnpm --filter @sm-sports/database bootstrap:admin
   ```
4. Sign into the Admin portal, enable optional 2FA, and complete **Settings -> Store & GST Identity** (`legalName`, `gstin`, `stateCode`, support email/phone, pickup address). Live GST PDF invoice generation rejects incomplete business identity in production.

---

## 5. Razorpay Live Verification Checklist

1. Keep Test Mode keys until end-to-end checkout, signature verification, and refunds are verified in staging.
2. In Razorpay Dashboard -> **Webhooks**, register:
   `https://api.yourdomain.com/api/v1/payments/razorpay/webhook`
3. Subscribe to events: `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`.
4. Confirm `GET /api/v1/health` reports `"razorpayConfigured": true` and `"postgres": "up"`.
