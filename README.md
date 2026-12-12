# SM Sports — Production Sports Ecommerce Platform

Full-stack, production-oriented sports retail platform built with a Turborepo + pnpm monorepo and Node.js 22.x.

## Architecture

- **`store`** (`@sm-sports/storefront`) — Customer storefront (Next.js 16 App Router, React 19, Tailwind CSS 4, Radix UI, Motion, Zustand, TanStack Query, React Hook Form + Zod, Axios, Razorpay Checkout).
- **`admin`** (`@sm-sports/admin`) — Independent operations & analytics portal (Next.js 16 App Router, RBAC across 8 admin roles, optional TOTP 2FA, Recharts analytics, Monthly Product & GST reports, CSV/Excel exports).
- **`api`** (`@sm-sports/api`) — Modular NestJS 11 backend with Fastify adapter, Passport JWT + refresh token rotation, Swagger OpenAPI (`/api/docs`), Razorpay payments/webhooks/refunds, PDFKit GST tax invoices, Shiprocket shipping, Resend email, Cloudinary/R2 media uploads, plus optional Redis/BullMQ & Meilisearch (with direct inline dispatch and PostgreSQL search fallbacks when omitted).
- **`packages/database`** (`@sm-sports/database`) — PostgreSQL + Prisma 7 ORM (`@prisma/adapter-pg`), migrations, safe production taxonomy seed, and one-time Super Admin bootstrapper.
- **Shared Packages**: `@sm-sports/ui`, `@sm-sports/shared`, `@sm-sports/validation`, `@sm-sports/config`.

## Lightweight Local Setup (Docker Not Required)

Prerequisites: **Node.js 22.x**, **pnpm 12+**, and a reachable **PostgreSQL 16** database (local or managed Neon/Supabase). Redis, Meilisearch, and Docker are strictly optional.

```bash
# 1. Install workspace dependencies
pnpm install --frozen-lockfile

# 2. Configure environment variables
cp .env.example .env
# Set DATABASE_URL (and strong JWT/ENCRYPTION secrets for production)

# 3. Generate Prisma client, apply migrations, and seed database
pnpm db:generate
pnpm db:deploy
pnpm db:seed

# 4. Start API (4000), Storefront (3000), and Admin (3001)
pnpm dev
```

*(Optional Docker helper if you want local containerized Postgres/Redis/Meilisearch: `pnpm infra:up`.)*

## Production Bootstrap (Safe First-Time Setup)

In `NODE_ENV=production`, `pnpm db:seed` seeds roles, permissions, categories, and catalog structure **without** demo admin accounts, sample customers, fake orders, or placeholder GSTIN values. Create the initial Super Admin once using:

```bash
NODE_ENV=production pnpm db:deploy
NODE_ENV=production pnpm db:seed
ADMIN_BOOTSTRAP_EMAIL="owner@yourdomain.com" ADMIN_BOOTSTRAP_PASSWORD="YourStrongPassword123!" pnpm --filter @sm-sports/database bootstrap:admin
```

Then configure Seller Legal Name, GSTIN, State Code, and Support Contact in **Admin -> Settings** before issuing live GST tax invoices.

## Verification & Deployment

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm --filter @sm-sports/api test
pnpm test:e2e
```

See [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md) for Vercel (Storefront + Admin), Railway/Render (NestJS API), and Neon/Supabase environment instructions.
