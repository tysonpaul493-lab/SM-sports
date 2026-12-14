# SM SPORTS — REPOSITORY AUDIT REPORT (PHASE 1)

**Repository:** `https://github.com/tysonpaul493-lab/SM-sports`  
**Workspace Audited:** `e:\sports` (HEAD `5737eb05ad0a5b5ed27c4ab6e4e6fce67b49ba92`) & Monorepo Reference (`2a0592d`)  
**Node Runtime Verified:** Node `v22.14.0`, npm `10.9.2`  
**Database Environment Verified:** Local PostgreSQL not yet installed (PostgreSQL 17 available via `winget`); Docker & Redis are scheduled for complete removal.

---

## 1. Executive Summary

The repository currently exists in a **split state** across git history:
- **HEAD (`5737eb0`, following `76f8da8` and `1395146`):** Converted the project into two standalone Next.js 16 frontend apps (`store/` and `admin/`) running entirely on browser `localStorage` via `local-engine.ts` and hardcoded seed catalogs (`seed-catalog.ts`). The `api/` backend, `packages/*` workspace libraries, `tests/e2e/`, `pnpm-workspace.yaml`, `turbo.json`, `.env.example`, and deployment manifests (`railway.toml`, `render.yaml`) were removed in `76f8da8`.
- **Pre-split Full-Stack Commit (`2a0592d`):** Contained a NestJS 11 + Fastify 5 API (`api/`), shared workspace packages (`packages/config`, `packages/database`, `packages/shared`, `packages/ui`, `packages/validation`), Playwright E2E tests (`tests/e2e/`), Prisma (`@prisma/client`, `prisma`, `@prisma/adapter-pg`), Docker (`docker/`, `docker-compose.yml`), Redis + BullMQ, and Meilisearch.

To meet all production requirements cleanly without rebuilding existing UI:
1. Restore `api/`, `packages/`, and `tests/e2e/` architecture from `2a0592d` while preserving valid frontend UI/layout/image improvements from `5737eb0`.
2. Completely remove **Prisma**, **Docker**, **Redis**, **BullMQ**, **Meilisearch**, and the frontend **`local-engine.ts` / `seed-catalog.ts`** runtime simulation.
3. Implement **Drizzle ORM + PostgreSQL (`pg.Pool`)** in `packages/database/`, PostgreSQL full-text + indexed autocomplete search, direct Resend + DB notification dispatch, and Cloudinary server-signed media management.
4. Fix all security, transaction, race-condition, validation, UX, and missing CRUD defects across `api/`, `store/`, and `admin/`.

---

## 2. Current Environment & Root Configuration Findings

### Root & CI/CD
- `package.json`: Currently defines `dev:store`, `dev:admin`, `build:store`, `build:admin`, `build` (with Vercel Root Directory check), and `typecheck`. Missing monorepo workspace coordination (`api`, `packages/*`), Drizzle DB scripts, and clean test runners.
- `.github/workflows/ci.yml`: Currently checks only `storefront` and `admin` builds/typechecks on Node 22 + pnpm; missing backend API typecheck/build/unit/integration tests and database schema verification.
- `store/vercel.json` & `admin/vercel.json`: Currently set `framework: "nextjs"`, `installCommand: "pnpm install --frozen-lockfile"`, `buildCommand: "pnpm build"`. Once shared workspace packages (`@sm-sports/shared`, `@sm-sports/validation`, `@sm-sports/ui`) are restored, both Vercel projects must cleanly resolve monorepo dependencies without broken relative directory changes or local DB dependencies during frontend build.
- `.env.example`: Deleted in `76f8da8`; must be recreated with strict separation between public frontend vars and server-only secrets.

### Windows Tooling Observation
- `pnpm.cmd` (`pnpm@12.29.0` native binary `pnpm.exe`) and `corepack` hang in automated Windows PowerShell sessions. Package management and workspace orchestration in local verification will use `npm`/`node` compatible execution (or JS pnpm runner) verified without hanging, while maintaining valid workspace manifests (`package.json` / `pnpm-workspace.yaml`) and `--frozen-lockfile` CI compatibility.

---

## 3. Storefront Audit (`store/`)

### Architecture & Tech Stack
- Next.js `16.5.1`, React `19.3.1`, Tailwind CSS `^4.3.5`, Radix UI primitives, Lucide icons, Motion `^15.0.2`, Zustand `^5.1.0`, TanStack Query `^5.108.7`, React Hook Form `^7.93.0`, Zod `^3.25.76`.
- Note: `axios` was removed in `76f8da8`; `store/src/lib/api.ts`, `server-api.ts`, and `env.ts` delegate exclusively to `local-engine.ts`.

### Critical Storefront Defects
1. **Fake Local Backend (`store/src/lib/local-engine.ts` + `seed-catalog.ts`):** All reads/writes execute against browser `localStorage`, never calling a shared API or PostgreSQL.
2. **Demo Authentication & Insecure Token Storage:**
   - `store/src/app/login/page.tsx` exposes a **"Fill Demo Customer"** button (`arjun.mehta@example.com` / `Customer@12345`).
   - `store/src/store/commerce.store.ts` persists `accessToken` and `refreshToken` directly in `localStorage` (`sm-sports-storefront`) instead of HTTP-only `SameSite` cookies for refresh tokens.
3. **Simulated Checkout (`store/src/app/checkout/page.tsx`):** Uses a `simRazorpay` modal (`rzp_demo_frontend`), bypasses server signature verification & webhook settlement, hardcodes `"Up to ₹15,000 eligible"` COD threshold, lacks a live promo preview, and skips server checkout item summary for `buyNowItem`.
4. **Hardcoded Marketing Claims & Coupons:**
   - `store/src/app/layout.tsx`, `store/src/app/page.tsx`, `store/src/components/site-header.tsx`, `store/src/components/cart-drawer.tsx` hardcode `'PLAY15'`, `'PLAY15 EXTRA 15% OFF'`, `'18,000+ athletes'`, and `'48h'` dispatch claims instead of reading from CMS/store settings/active database coupons.
5. **Unrelated Fallback Images:** Multiple components (`page.tsx`, `site-header.tsx`, `product-card.tsx`, `product-detail-client.tsx`) fall back to `'/images/campus-cr-guide-1.webp'` when an image is missing.
6. **Interactive UI & Catalog Bugs:**
   - `site-header.tsx`: Header search autocomplete dropdown only renders `results.products`, discarding `results.categories` and `results.brands`. Quick category links are hardcoded.
   - `shop-catalog.tsx`: Uses hardcoded size/color arrays and only preset price ceiling buttons (missing custom min/max price inputs).
   - `product-detail-client.tsx`: Displays out-of-stock variants as selectable, and wishlist heart button only issues `POST` without `DELETE` toggle or shared store sync.
   - `account` & `addresses` pages: Missing inline address edit flow.
   - `returns` page: Hardcodes quantity `1` and condition `'TRIED_ON'` when submitting return requests.

---

## 4. Admin Dashboard Audit (`admin/`)

### Architecture & Tech Stack
- Same Next.js 16 + React 19 + Tailwind + Radix + TanStack Query + Zustand + RHF + Zod stack, plus `recharts` `^3.11.3`.
- Also wired to `admin/src/lib/local-engine.ts` and `admin/src/lib/admin-api.ts` (offline browser simulation).

### Critical Admin Defects
1. **Fake Local Engine & Synthetic Analytics:** `admin/src/lib/local-engine.ts` computes dashboard metrics and multi-period charts via synthetic multipliers rather than PostgreSQL aggregations, and persists admin JWTs (`sm-sports-admin-auth`) in `localStorage`.
2. **Demo Admin Credentials & RBAC Client Bug:**
   - `admin/src/app/login/page.tsx` includes a **"Fill Demo Super Admin"** button (`superadmin@smsports.in` / `Admin@12345`).
   - `admin/src/store/admin-auth.store.ts` has `hasPermission(perm)` checking `u.role` instead of normalized role/permission claims, and leaves `hasPermission` largely unused across routes/buttons.
3. **Products Module (`admin/src/app/products/page.tsx`):**
   - Hardcodes `'/images/sg-super-club-bat-1.webp'` default image on product creation.
   - Missing multi-variant creation/editing UI (size, color, SKU, cost price, MRP, stock), attribute/spec editing, SEO fields (`metaTitle`, `metaDescription`), featured/trending/bestseller toggles, multi-image sorting, image deletion, and archive/delete action.
4. **Inventory Module (`admin/src/app/inventory/page.tsx`):**
   - Missing Supplier create/edit CRUD UI.
   - Purchase Order creation lacks unit cost `<input>` per line item.
   - Stock `ADJUSTMENT` mode forces positive integers and cannot cleanly apply negative adjustments or damaged/reserved tracking.
5. **Orders & Returns (`admin/src/app/orders/page.tsx`):**
   - Missing comprehensive Order Detail drawer/modal (items, addresses, tax split, payment verification, manual reconcile, Shiprocket dispatch + AWB assignment, cancellation, invoice PDF trigger).
   - Missing Return rejection action and return workflow inspection.
6. **Categories, Brands, Coupons (`categories/page.tsx`, `coupons/page.tsx`):**
   - Categories & Brands lack Edit dialogs, category images, and brand logos/banners.
   - Coupons page lacks Edit dialog, enable/disable toggle, start/expiry dates, per-customer/total usage limits, and applicable category selectors.
7. **Marketing, Reports, Settings (`marketing/page.tsx`, `reports/page.tsx`, `settings/page.tsx`):**
   - Marketing hardcodes article cover image/tag/author, hardcodes ticket reply status/channel, and lacks Customer Testimonials CRUD and Newsletter Subscriber management tabs.
   - Reports lack dedicated tabs/exports for all required reports (Sales, GST, Product, Category, Brand, Inventory, Customer, Order, Refund) in CSV, Excel (XLSX), and PDF.
   - Settings lack full editable Store/Tax/GSTIN/Delivery configuration, external integration status badges (Razorpay/Cloudinary/Resend/Shiprocket), and Staff/Roles/Permissions RBAC management UI.

---

## 5. Backend API Audit (`api/` from `2a0592d`)

### Infrastructure Coupling to Remove
- `api/src/infra/prisma/prisma.module.ts`: Coupled to `@prisma/client` and `@prisma/adapter-pg`. Must be replaced completely with Drizzle ORM (`DrizzleModule` / `DrizzleService`).
- `api/src/infra/queue/queue.module.ts`: Coupled to `bullmq` and `ioredis`. Must be replaced with direct synchronous/async service execution backed by PostgreSQL `Notification` and `PaymentWebhookEvent` persistence.
- `api/src/infra/search/search.module.ts`: Coupled to `meilisearch` and BullMQ queues. Must be replaced with PostgreSQL full-text search (`tsvector` + GIN indexes + SKU/Brand/Category `ILIKE` autocomplete).
- `api/src/infra/storage/storage.module.ts`: Falls back to local `../uploads` via `@fastify/static` if Cloudinary is not active; MIME check inspects only PNG/JPEG magic bytes (skipping WebP/AVIF/MP4). Must enforce Cloudinary upload signing, deletion, responsive delivery URLs, and safe MIME validation without local `/uploads` dependency in production.

### Backend Functional, Transactional & Security Bugs
1. **Checkout Race Conditions (`checkout.module.ts`):**
   - Stock checks and coupon `usageLimit` / `perUserLimit` checks do not use row-level locks (`SELECT ... FOR UPDATE`) or atomic conditional SQL updates.
   - External HTTP call `razorpayService.createGatewayOrder()` is invoked **inside** the database transaction, holding row locks over network I/O.
   - `orderNumber` and `invoiceNumber` use `Date.now().toString().slice(-6)` (collision risk under concurrent checkouts).
   - `capturePaymentAtomic` clears the customer cart even during Express `buyNowItem` checkouts.
2. **Coupons (`coupons.module.ts`, `cart.module.ts`):**
   - `applicableCategoryIds` is defined in schema/DB but ignored during discount eligibility validation and omitted from `UpsertCouponDto`.
   - `cart/applyCoupon` does not enforce `perUserLimit`.
   - Hard delete fails if `CouponUsage` records reference the coupon.
3. **Orders & Returns (`orders.module.ts`, `returns.module.ts`):**
   - `updateStatusAdmin` handles `dto.status === 'CANCELLED'` before checking `ORDER_STATUS_TRANSITIONS`, permitting cancellation of already `DELIVERED`/`CANCELLED`/`REFUNDED` orders (double stock restock vulnerability).
   - `cancelOrderCustomer` does not initiate refunds for already-`PAID` orders or send transactional emails.
   - `updateTrackingAdmin` hardcodes Shiprocket tracking URLs even for manual couriers and sends no email notification.
   - `returns` module lacks strict state transitions, `returnWindowDays` enforcement, duplicate per-item return quantity guard, and status update emails.
4. **Products & Categories (`products.module.ts`, `categories.module.ts`, `brands.module.ts`):**
   - `inStock === 'true'` checks `quantityOnHand > 0` instead of `(quantityOnHand - quantityReserved) > 0`.
   - `create()` skips `attributes`, `metaTitle`, `metaDescription`; `update()` ignores `imageUrls` and `variants`.
   - Missing `DELETE /admin/products/:id` archive/delete endpoint and Cloudinary asset cleanup on image deletion.
   - `categories/brands` `remove()` crashes on FK violation instead of checking child/product references cleanly; `UpsertBrandDto` lacks `bannerUrl`.
5. **Security & Auth (`auth/*`, `users.module.ts`, `roles.module.ts`):**
   - Refresh tokens are sent in JSON responses and stored in browser `localStorage` instead of HTTP-only `SameSite` cookies + CSRF/Origin validation.
   - Only global throttling (`120 req/min`) exists; login/password-reset/OTP routes lack tight brute-force rate limits.
   - `User.twoFactorSecret` is stored in plaintext instead of AES-256-GCM encryption via `ENCRYPTION_KEY`.
   - `verifyEmail` ignores token expiration; bcrypt rounds use `10` instead of `12`.
   - `toggleCustomerStatus` does not verify target user is a `CUSTOMER`.
   - `roles.module.ts` allows non-`SUPER_ADMIN` staff management without privilege escalation prevention and lacks staff toggle/deactivate controls.
6. **Analytics, Reports, CMS, Settings, Shipping (`analytics.module.ts`, `reports.module.ts`, `settings.module.ts`, `shipping.module.ts`, `notifications.module.ts`):**
   - `analytics` loads full order rows into Node memory instead of SQL aggregations and blurs estimated vs actual profit.
   - `reports` lacks full coverage of Product, Category, Brand, Customer, Order, Refund reports plus XLSX/PDF outputs.
   - `shipping` uses hardcoded metro prefix heuristics instead of real Shiprocket serviceability/rate/order/AWB/cancel/webhook integration (with manual fallback).
   - `settings` Admin CMS lacks `GET /cms/articles`, `PATCH /admin/cms/articles/:id`, Testimonials CRUD, Newsletter subscriber admin listing/management, and live integration configuration status flags.

---

## 6. Database Schema & Migration Findings (`packages/database` from `2a0592d`)

- `packages/database/prisma/schema.prisma` (996 lines) and `20261212070559_init/migration.sql` (1,227 lines) define **41 PostgreSQL tables** and **17 PostgreSQL enums** (using quoted PascalCase table names and camelCase column names, integer paise amounts, and foreign keys/indexes).
- Because local PostgreSQL starts fresh (user confirmed no pre-existing production DB yet), migrating to Drizzle ORM (`packages/database/src/schema/*.ts`) while **preserving exact table names, column names, enum names, foreign keys, and indexes** guarantees zero schema drift and forward compatibility with any existing database structure.

---

## 7. Remediation Sequence

1. **Phase 2–3 (Infrastructure & Database):** Install local PostgreSQL 17, remove Prisma/Docker/Redis/BullMQ/Meilisearch completely, build `packages/database/` with Drizzle ORM (`pg.Pool`, domain schemas, FTS GIN index migrations, verification scripts, dev-only seed, secure one-time `bootstrap-admin`).
2. **Phase 4 & 7–9 (Backend API):** Restore `api/` on NestJS + Fastify + Drizzle, implement PostgreSQL FTS search, direct Resend dispatch, Cloudinary signed uploads/deletion, cookie+CSRF auth, encrypted 2FA, row-locked checkout/inventory transactions, Shiprocket API + manual shipment flow, real SQL analytics & full multi-format reports.
3. **Phase 5–6 (Storefront & Admin):** Remove `local-engine.ts`, `seed-catalog.ts`, demo login buttons, simulated Razorpay, hardcoded promo strings, and unrelated fallback images; wire every UI screen cleanly to `/api/v1`; implement all missing Storefront/Admin workflows & responsive polish.
4. **Phase 11–14 (Deploy, Test, Verify):** Fix workspace & Vercel configs, clean repository grep audit, run full typecheck/lint/builds/DB migrate & seed/Jest unit & integration/Playwright E2E tests, and issue `FINAL_IMPLEMENTATION_REPORT.md`.
