# SM Sports — Production Sports Ecommerce Platform

Full-stack, production-oriented sports retail platform built with a Turborepo + pnpm monorepo.

## Architecture

- **`store`** — Customer storefront (Next.js 16 App Router, React 19, Tailwind CSS 4, Radix UI, Motion, Zustand, TanStack Query, React Hook Form + Zod, Axios, Razorpay Checkout).
- **`admin`** — Independent operations & analytics portal (Next.js 16 App Router, RBAC across 8 admin roles, TOTP 2FA, Recharts revenue & profit analytics, Monthly Product & GST reports, CSV/Excel exports).
- **`api`** — Modular NestJS 11 backend with Fastify adapter, Passport JWT + refresh token rotation, Swagger OpenAPI (`/api/docs`), BullMQ background queues, Meilisearch product search, Redis caching, Razorpay payments/webhooks/refunds, PDFKit GST tax invoices, and Shiprocket shipping integration.
- **`packages/database`** — PostgreSQL + Prisma 7 ORM (`@prisma/adapter-pg`) with 41 normalized models, migrations, and seed data.
- **`packages/ui`**, **`packages/shared`**, **`packages/validation`**, **`packages/config`**.

## Quick Start

```bash
# 1. Start PostgreSQL, Redis, and Meilisearch (Docker)
docker compose up -d postgres redis meilisearch

# 2. Install workspace dependencies
pnpm install

# 3. Copy environment template
cp .env.example .env

# 4. Generate Prisma client, run migrations, and seed database
pnpm db:generate
pnpm db:migrate
pnpm db:seed

# 5. Start API (4000), Storefront (3000), and Admin (3001)
pnpm dev
```

## Verification

```bash
pnpm typecheck
pnpm build
pnpm --filter @sm-sports/api test
pnpm test:e2e
```
