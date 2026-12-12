# SM Sports — Platform Architecture & Operations Guide

## 1. Monorepo Architecture

- `store`: Next.js 16 App Router (React 19, Tailwind CSS 4, Zustand, TanStack Query, React Hook Form + Zod, Axios, Razorpay Checkout).
- `admin`: Independent Next.js 16 App Router Operations Console (RBAC, 2FA, Recharts Revenue & Profit Analytics, Monthly Product & GST Reports, Inventory/Suppliers/Orders/Refunds/CMS).
- `api`: NestJS 11 + Fastify HTTP adapter (`rawBody: true`), Passport JWT + Refresh Token Rotation with family reuse detection, BullMQ workers, Meilisearch indexing, Redis caching, Razorpay SDK, PDFKit GST invoice generator, ExcelJS workbook exporter, Swagger (`/api/docs`).
- `packages/database`: Prisma 7 + `@prisma/adapter-pg` PostgreSQL schema (41 models across Identity/RBAC, Catalog, Inventory/Suppliers/POs, Cart/Checkout/Orders/Payments/Webhooks/Refunds, Shipping/Returns, Reviews/Notifications/CMS/Support/Audit/Settings).
- `packages/shared`, `packages/validation`, `packages/ui`, `packages/config`.

## 2. Demo Seeded Credentials (Development Only)

- Super Admin: `superadmin@smsports.in` / `Admin@12345`
- Inventory Manager: `inventory@smsports.in` / `Admin@12345`
- Order Manager: `orders@smsports.in` / `Admin@12345`
- Customer (Mumbai): `arjun.mehta@example.com` / `Customer@12345`
- Customer (Bengaluru): `priya.sharma@example.com` / `Customer@12345`
