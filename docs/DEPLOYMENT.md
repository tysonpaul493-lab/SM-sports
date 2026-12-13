# Vercel Deployment Guide (Frontend-Only Standalone)

Both `store/` and `admin/` are completely self-contained Next.js 16 projects with their own `package.json`, `pnpm-lock.yaml`, UI components, validation schemas, and assets. No monorepo root install, backend API, PostgreSQL database, or Docker service is required.

---

## 1. Deploy SM Sports Storefront

1. Open Vercel Dashboard → **Add New... → Project** → import `tysonpaul493-lab/SM-sports`.
2. **Project Name**: `sm-sports-storefront`
3. **Root Directory**: click **Edit** → select `store`
4. **Framework Preset**: `Next.js` (auto-detected)
5. **Node.js Version**: `22.x`
6. Leave **Install Command**, **Build Command**, and **Output Directory** as default (do **not** customize or point Output Directory to `public`).
7. Click **Deploy**.

---

## 2. Deploy SM Sports Admin

1. Open Vercel Dashboard → **Add New... → Project** → import `tysonpaul493-lab/SM-sports`.
2. **Project Name**: `sm-sports-admin`
3. **Root Directory**: click **Edit** → select `admin`
4. **Framework Preset**: `Next.js` (auto-detected)
5. **Node.js Version**: `22.x`
6. Leave **Install Command**, **Build Command**, and **Output Directory** as default.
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
