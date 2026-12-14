# SM Sports — Production Ecommerce Platform & Admin Operations Suite

SM Sports is a full-stack Indian sports equipment ecommerce platform powered by a shared NestJS/Fastify API and PostgreSQL database (via Drizzle ORM), serving two independent Next.js 16 applications:

- `store/` — **SM Sports Customer Storefront** (Next.js App Router, Tailwind CSS, Radix UI, Motion, TanStack Query, Zustand, React Hook Form + Zod)
- `admin/` — **SM Sports Admin Dashboard** (Next.js App Router, Recharts, TanStack Query, RBAC, GST/Inventory/Financial Reporting)
- `api/` — **NestJS 11 + Fastify 5 Modular Monolithic API** (`/api/v1` prefix, Swagger docs, Drizzle ORM, PostgreSQL Full-Text Search, Razorpay, Cloudinary, Resend, optional Shiprocket)
- `packages/database/` — **Drizzle ORM Schema & Migrations** (`drizzle-orm`, `drizzle-kit`, `pg.Pool`, 42 PostgreSQL tables, 17 enums, GIN FTS indexes, RBAC seed & Super Admin bootstrap CLI)
- `packages/shared/` — Monetary paise formatters, GST breakdown helpers, order transition guards, RBAC slug constants, and shared DTO types
- `packages/validation/` — Zod schemas shared across frontend and backend boundaries
- `packages/ui/` — Shared design system components and brand crest

---

## Requirements & Architecture

- **Database**: PostgreSQL 15+ (local installation or managed Neon / Supabase PostgreSQL) connected directly with `pg` and Drizzle ORM. No Prisma, no Docker, no Redis, and no Meilisearch required.
- **Catalogue Search**: PostgreSQL `to_tsvector` + GIN full-text search indexes and prefix autocomplete across products, SKUs, categories, and brands.
- **Media, Payments, Email & Shipping**:
  - **Razorpay**: Server-side order creation, HMAC signature verification, webhook idempotency (`PaymentWebhookEvent`), and refunds.
  - **Cloudinary**: Server-signed uploads, MIME + magic-byte validation, gallery ordering, and remote asset cleanup.
  - **Resend**: Transactional verification, password reset, order, dispatch, and refund emails.
  - **Shiprocket**: Optional courier serviceability, dispatch, webhook sync, and cancellation (falls back cleanly to manual AWB tracking when unset).

---

## Local Setup (Without Docker)

1. Ensure **Node.js 22.x**, **pnpm 9.15+**, and **PostgreSQL** are installed locally.
2. Copy environment configuration and configure your database + secrets:

```bash
cp .env.example .env
```

3. Install workspace dependencies and build shared packages:

```bash
pnpm install
pnpm --filter @sm-sports/shared build
pnpm --filter @sm-sports/validation build
pnpm --filter @sm-sports/database build
```

4. Run SQL migrations, seed RBAC & catalog, and provision the initial Super Admin (one-time bootstrap):

```bash
pnpm --filter @sm-sports/database db:migrate
pnpm --filter @sm-sports/database db:seed
pnpm --filter @sm-sports/database db:verify

# Provision initial Super Admin via one-time environment credentials:
ADMIN_BOOTSTRAP_EMAIL=owner@your-domain.com ADMIN_BOOTSTRAP_PASSWORD="YourStrongPassword!1" pnpm --filter @sm-sports/database bootstrap:admin
```

5. Start the API (`:4000`), Customer Storefront (`:3000`), and Admin Console (`:3001`):

```bash
pnpm --filter @sm-sports/api dev
pnpm --filter @sm-sports/storefront dev
pnpm --filter @sm-sports/admin dev
```

---

## Database Migrations

```bash
pnpm --filter @sm-sports/database db:generate   # Generate new SQL migration from Drizzle schema
pnpm --filter @sm-sports/database db:migrate    # Apply pending migrations safely
pnpm --filter @sm-sports/database db:verify     # Verify tables, enums, foreign keys, and GIN indexes
```

---

## Verification & Tests

```bash
pnpm typecheck
pnpm lint
pnpm --filter @sm-sports/api test               # Jest unit + PostgreSQL integration tests
pnpm --filter @sm-sports/storefront build
pnpm --filter @sm-sports/admin build
pnpm --filter @sm-sports/e2e test:e2e           # Playwright end-to-end tests across store + admin + api
```
