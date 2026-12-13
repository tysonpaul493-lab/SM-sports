# Architecture Overview (Frontend Standalone)

```
SM-sports/
├── store/                  # Standalone Next.js 16 Customer Storefront (Port 3000)
│   ├── public/images/      # Product, category, hero, and journal photography
│   └── src/
│       ├── app/            # App Router pages (Home, Shop, Product, Cart, Checkout, Orders, Account)
│       ├── components/     # Storefront UI, Mega Menu, Hero Slider, Quick View, Lightbox, Cart Drawer
│       ├── hooks/          # Cart React Query hook
│       ├── lib/            # seed-catalog.ts + local-engine.ts + api/server-api clients
│       ├── packages/       # Self-contained UI, shared money/types, Zod schemas
│       └── store/          # Zustand persisted commerce session
│
└── admin/                  # Standalone Next.js 16 Admin Dashboard (Port 3001)
    ├── public/images/      # Product thumbnails & banners
    └── src/
        ├── app/            # Analytics, Products, Categories/Brands, Inventory, Orders, Customers, Coupons, CMS, Reports, Settings
        ├── components/     # Admin shell, navigation, toast/table feedback states
        ├── lib/            # seed-catalog.ts + local-engine.ts + adminApi client
        ├── packages/       # Self-contained UI, shared money/types, Zod schemas
        └── store/          # Zustand persisted admin auth session
```

## Key Design Characteristics

- **Zero External Infrastructure**: No backend server, no PostgreSQL, no Prisma, no Redis, no Meilisearch, no Docker.
- **Instant Vercel Readiness**: Setting Root Directory to `store` or `admin` in Vercel auto-detects Next.js 16 without monorepo or custom build flags.
- **Full End-to-End Interactivity**: Product filtering/search, cart & coupon promo pricing (`PLAY15`, `WELCOME500`, `FREESHIP`), simulated Razorpay / COD checkout, instant GST PDF invoice generation, and interactive admin analytics/CRUD/CSV exports all run natively in browser state.
