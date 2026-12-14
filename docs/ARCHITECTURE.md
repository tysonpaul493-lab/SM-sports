# Architecture Overview

```
SM-sports/
├── api/                        # NestJS 11 + Fastify 5 API (/api/v1)
│   ├── src/common/             # Env validation, AES-256-GCM crypto, RFC-6265 cookie helper, guards
│   ├── src/infra/              # DrizzleService (pg.Pool), DatabaseSearchService (PG FTS), StorageService (Cloudinary), EmailDispatcherService (Resend)
│   └── src/modules/            # 24 modular business domains (auth, products, cart, checkout, payments, orders, shipping, returns, inventory, suppliers, analytics, reports, cms/settings, roles, audit)
├── store/                      # Next.js 16 Customer Storefront (:3000)
├── admin/                      # Next.js 16 Admin Operations Console (:3001)
├── packages/
│   ├── database/               # Drizzle ORM schema (28 domain files), drizzle/ SQL migrations, seed & bootstrap scripts
│   ├── shared/                 # Monetary paise/INR helpers, GST calculator, ORDER_STATUS_TRANSITIONS, RBAC constants
│   ├── validation/             # Shared Zod schemas
│   ├── ui/                     # Brand logo & Motion primitives
│   └── config/                 # Shared TypeScript presets
└── tests/e2e/                  # Playwright full-stack browser test suite
```

## Key Architectural Guarantees

- **Single Source of Truth**: Both `store/` and `admin/` consume the exact same `/api/v1` backend and PostgreSQL database via Drizzle ORM.
- **Transactional Integrity**: Checkout stock reservations, order item creation, coupon usage tracking, payment capture/refunds, stock adjustments, and PO receiving execute inside PostgreSQL transactions with row locks (`FOR UPDATE`).
- **Cookie + Token Auth**: Refresh tokens are issued in HTTP-only cookies with Origin verification on refresh/logout and access tokens held solely in client memory.
- **Zero Non-Essential Infrastructure**: Full-text search uses PostgreSQL GIN `tsvector` indexes; image uploads stream directly to Cloudinary with server-signed policies and MIME/magic-byte inspection.
