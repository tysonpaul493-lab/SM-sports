# Production Deployment Guide

SM Sports deploys cleanly as three coordinated components using managed PostgreSQL (Neon or Supabase):
1. **Storefront (`store/`)** — Vercel Project 1 (`Root Directory: store`)
2. **Admin Console (`admin/`)** — Vercel Project 2 (`Root Directory: admin`)
3. **Backend API (`api/`)** — Railway (`railway.toml`) or Render (`render.yaml`) Node 22.x service (no Docker required)

---

## 1. Managed PostgreSQL Setup

1. Provision a PostgreSQL 16/17 database on **Neon** or **Supabase** (pooling enabled, TLS required).
2. Run Drizzle migrations and initial non-credential seed from a secure operator terminal:

```bash
export DATABASE_URL="postgresql://user:password@host/dbname?sslmode=require"
export DB_SSL="true"
pnpm --filter @sm-sports/database db:migrate
pnpm --filter @sm-sports/database db:seed
pnpm --filter @sm-sports/database db:verify
```

3. Provision the initial Super Admin account once (no demo accounts exist in production seeds):

```bash
ADMIN_BOOTSTRAP_EMAIL="owner@your-domain.com" \
ADMIN_BOOTSTRAP_PASSWORD="YourStrongUniquePassword!99" \
ADMIN_BOOTSTRAP_FIRST_NAME="Store" \
ADMIN_BOOTSTRAP_LAST_NAME="Owner" \
pnpm --filter @sm-sports/database bootstrap:admin
```

---

## 2. Backend API Deployment (Railway or Render)

Use `railway.toml` (Railway) or `render.yaml` (Render) with Node 22.x:

Required Environment Variables:
- `NODE_ENV=production`
- `DATABASE_URL` (PostgreSQL connection string)
- `DB_SSL=true`
- `JWT_ACCESS_SECRET` (min 32 random chars)
- `JWT_REFRESH_SECRET` (min 32 random chars)
- `ENCRYPTION_KEY` (min 32 random chars)
- `API_PUBLIC_URL=https://api.your-domain.com`
- `STOREFRONT_URL=https://store.your-domain.com`
- `ADMIN_URL=https://admin.your-domain.com`
- `CORS_ORIGINS=https://store.your-domain.com,https://admin.your-domain.com`
- `COOKIE_SECURE=true` (`COOKIE_SAMESITE=none` if API & frontends are on different domains; `COOKIE_DOMAIN` if sharing apex domain)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `RESEND_API_KEY`, `EMAIL_FROM`
- Optional: `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_WEBHOOK_TOKEN`

Configure Razorpay Dashboard Webhook URL to:
`https://api.your-domain.com/api/v1/payments/razorpay/webhook`

Verify deployment health at:
`GET https://api.your-domain.com/api/v1/health`

---

## 3. Vercel Storefront & Admin Deployment

Create **two independent Vercel Projects** connected to `tysonpaul493-lab/SM-sports` using Node.js `22.x`:

### Project A — Storefront
- **Root Directory**: `store`
- **Framework Preset**: `Next.js` (`store/vercel.json` handles workspace install & builds without `cd ..` duplication)
- **Environment Variables**:
  - `NEXT_PUBLIC_API_URL=https://api.your-domain.com/api/v1`
  - `NEXT_PUBLIC_STOREFRONT_URL=https://store.your-domain.com`
  - `NEXT_PUBLIC_ADMIN_URL=https://admin.your-domain.com`
  - `NEXT_PUBLIC_RAZORPAY_KEY_ID=<your-razorpay-key-id>`

### Project B — Admin Console
- **Root Directory**: `admin`
- **Framework Preset**: `Next.js` (`admin/vercel.json` handles workspace install & builds without `cd ..` duplication)
- **Environment Variables**:
  - `NEXT_PUBLIC_API_URL=https://api.your-domain.com/api/v1`
  - `NEXT_PUBLIC_STOREFRONT_URL=https://store.your-domain.com`
  - `NEXT_PUBLIC_ADMIN_URL=https://admin.your-domain.com`
