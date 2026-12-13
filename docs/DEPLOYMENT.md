# Vercel Deployment Guide (Frontend-Only Standalone)

Both `store/` and `admin/` are completely self-contained Next.js 16 projects with their own `package.json`, `pnpm-lock.yaml`, UI components, validation schemas, and assets. No monorepo root install, backend API, PostgreSQL database, or Docker service is required.

---

## 1. Deploy SM Sports Storefront

1. Open Vercel Dashboard → **Add New... → Project** → import `tysonpaul493-lab/SM-sports`.
2. **Project Name**: `sm-sports-storefront`
3. **Root Directory**: click **Edit** → select `store`
4. **Framework Preset**: `Next.js` (enforced by `store/vercel.json`)
5. **Node.js Version**: `22.x`
6. Turn **OFF** any custom **Install Command**, **Build Command**, and **Output Directory** overrides (`store/vercel.json` configures `pnpm install --frozen-lockfile` and `pnpm build` automatically).
7. Click **Deploy**.

---

## 2. Deploy SM Sports Admin

1. Open Vercel Dashboard → **Add New... → Project** → import `tysonpaul493-lab/SM-sports`.
2. **Project Name**: `sm-sports-admin`
3. **Root Directory**: click **Edit** → select `admin`
4. **Framework Preset**: `Next.js` (enforced by `admin/vercel.json`)
5. **Node.js Version**: `22.x`
6. Turn **OFF** any custom **Install Command**, **Build Command**, and **Output Directory** overrides (`admin/vercel.json` configures `pnpm install --frozen-lockfile` and `pnpm build` automatically).
7. Click **Deploy**.

---

## 3. Optional Cross-App Links

After both deployments receive `.vercel.app` URLs, set optional environment variables in Vercel Project Settings:

**Storefront Project**:
- `NEXT_PUBLIC_STOREFRONT_URL=https://<your-store>.vercel.app`
- `NEXT_PUBLIC_ADMIN_URL=https://<your-admin>.vercel.app`

**Admin Project**:
- `NEXT_PUBLIC_STOREFRONT_URL=https://<your-store>.vercel.app`
- `NEXT_PUBLIC_ADMIN_URL=https://<your-admin>.vercel.app`

Redeploy once after adding environment variables so static build links pick up live URLs.
