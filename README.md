# SM Sports — Standalone Sports Ecommerce & Admin Suite

SM Sports consists of two **100% independent, frontend-only Next.js 16 applications** with zero backend server, database, Docker, or monorepo workspace dependencies:

- `store/` — **SM Sports Customer Storefront** (App Router, Tailwind CSS 4, Motion, Zustand, Zod)
- `admin/` — **SM Sports Admin Dashboard** (App Router, Tailwind CSS 4, Recharts, TanStack Query, Motion)

Both apps ship with built-in Indian sports catalog data (15 categories, 56+ SKUs, SG, SS, Nivia, Yonex, Campus, Boldfit, Cosco, Konex) and persist interactive state (`cart`, `wishlist`, `orders`, `reviews`, `products`, `inventory`, `coupons`, `banners`, `settings`) in browser `localStorage`.

---

## Independent Local Development

### Customer Storefront (`http://localhost:3000`)

```bash
cd store
pnpm install
pnpm dev
```

Demo Customer Account: `arjun.mehta@example.com` / `Customer@12345`

### Admin Dashboard (`http://localhost:3001`)

```bash
cd admin
pnpm install
pnpm dev
```

Demo Super Admin Account: `superadmin@smsports.in` / `Admin@12345`

---

## Vercel Deployment (Zero Backend Required)

Deploy each folder as an independent Vercel Project using default Next.js settings (no custom install/build command overrides):

| Project | Root Directory | Framework Preset | Node.js |
|---|---|---|---|
| **SM Sports Storefront** | `store` | Next.js | 22.x |
| **SM Sports Admin** | `admin` | Next.js | 22.x |

Optional cross-link environment variables:
- Storefront: `NEXT_PUBLIC_STOREFRONT_URL`, `NEXT_PUBLIC_ADMIN_URL`
- Admin: `NEXT_PUBLIC_STOREFRONT_URL`, `NEXT_PUBLIC_ADMIN_URL`
