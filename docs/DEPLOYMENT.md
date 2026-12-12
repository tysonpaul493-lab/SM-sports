# SM Sports — Production Deployment Guide

## 1. Frontend Deployment (Vercel)

Deploy **Storefront** and **Admin** as two independent Vercel projects pointing to this monorepo:

1. **Admin Project**:
   - Root Directory: `admin` (`admin/vercel.json` preconfigured for Turborepo monorepo build)
   - Env vars: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_STOREFRONT_URL`, `NEXT_PUBLIC_ADMIN_URL`
2. **Storefront Project**:
   - Root Directory: `store` (`store/vercel.json` preconfigured for Turborepo monorepo build)
   - Env vars: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `NEXT_PUBLIC_STOREFRONT_URL`, `NEXT_PUBLIC_ADMIN_URL`

   > Note: Once both projects are deployed on Vercel, copy your Admin Vercel URL (e.g., `https://sm-sports-admin.vercel.app`) into `NEXT_PUBLIC_ADMIN_URL` on the **Storefront** project so the footer/staff `Admin Portal` links open your live Admin Console, and copy your Storefront Vercel URL into `NEXT_PUBLIC_STOREFRONT_URL` on **Admin** and `CORS_ORIGINS` on **API**.

## 2. Backend & Workers (Railway or Render)

Deploy `api` using `docker/api.Dockerfile` (`railway.toml` and `render.yaml` included):

- Configure `DATABASE_URL` (Managed PostgreSQL 16 with automated daily snapshots)
- Configure `REDIS_URL` (Managed Redis for BullMQ queues and public catalog caching)
- Configure `MEILISEARCH_HOST` and `MEILISEARCH_API_KEY`
- Configure `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (64-char random secrets)
- Configure `CORS_ORIGINS=https://shop.yourdomain.com,https://admin.yourdomain.com`
- Run `pnpm --filter @sm-sports/database db:deploy` on release hook

## 3. Razorpay Production Checklist

1. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` (never expose secret keys to Next.js client bundles).
2. Register Webhook URL: `https://api.yourdomain.com/api/v1/payments/razorpay/webhook`
3. Enable events: `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`.
4. Verify GSTIN (`StoreSettings.gstin`), seller state code, and invoice prefix in Admin → Settings.
