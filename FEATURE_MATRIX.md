# SM SPORTS — FEATURE MATRIX (PHASE 1)

**Scope:** Every Storefront (`store/`), Admin (`admin/`), and Backend API (`api/` from `2a0592d`) feature evaluated across UI presence, runtime execution, real API/DB wiring, bugs/risks, and required fixes.

---

## 1. Customer Storefront Features (`store/`)

| Area | Feature | UI Implemented | Current Execution | Real API / DB | Missing Functionality / Bugs | Required Fix |
|---|---|---|---|---|---|---|
| **A. Homepage** | Dynamic Hero, Campaign Banners, Categories, Brands, Sections | Yes (`store/src/app/page.tsx`, `hero-slider.tsx`) | Calls `localServerQuery` -> `local-engine.ts` | No | Hardcodes `'18,000+ athletes'`, `'48h'`, `'PLAY15 EXTRA 15% OFF'`, fallback `'/images/campus-cr-guide-1.webp'` | Wire SSR fetch to `/api/v1/cms/homepage` + `/products` + `/categories` + `/brands` + `/coupons/active`; remove hardcoded promos & unrelated fallback |
| | Newsletter Subscription | Yes (`newsletter-form.tsx`) | Local `localStorage` append | No | Not saved to PostgreSQL or Resend list | Wire to `POST /api/v1/notifications/newsletter` backed by `NewsletterSubscriber` |
| | Header & Navigation | Yes (`site-header.tsx`, `site-footer.tsx`) | Local state + `local-engine.ts` | No | Hardcoded `'PLAY15'` announcement, hardcoded quick categories, search dropdown ignores `categories` & `brands` | Load nav/promos from API; render categories & brands in autocomplete dropdown; remove unrelated fallback image |
| **B. Shop & Catalogue** | Search, Autocomplete, Filters, Sort, Pagination, Mobile Drawer | Yes (`shop-catalog.tsx`, `shop/`, `category/[slug]/`, `brands/[slug]/`) | Calls `local-engine.ts` | No | Hardcoded size/color filter chips, no min/max price range inputs (only preset ceiling buttons) | Wire `/api/v1/products` (PostgreSQL FTS + GIN + facets) and `/products/search/autocomplete`; add min/max INR price filter inputs |
| **C. Product Details** | Gallery, Zoom, Lightbox, Specs, Size Guide, Reviews, Related | Yes (`product-detail-client.tsx`, `products/[slug]/page.tsx`) | Calls `local-engine.ts` | No | Shows out-of-stock variants as selectable, wishlist button lacks delete toggle/sync, fallback `'/images/campus-cr-guide-1.webp'` | Disable/hide non-purchasable 0-stock variants, fix wishlist toggle + sync, add verified Cloudinary/product fallback placeholder |
| | Delivery Estimate / PIN Check | Yes (`product-detail-client.tsx`) | Calls `/shipping/estimate?pincode=` in local-engine | No | Fake metro heuristic | Wire backend `GET /api/v1/shipping/estimate` (Shiprocket serviceability when configured + clear fallback config status) |
| **D. Cart & Wishlist** | Guest Cart, Auth Cart Merge, Coupons, Wishlist | Yes (`cart-drawer.tsx`, `cart/page.tsx`, `use-cart.ts`, `account/wishlist/page.tsx`) | Browser `localStorage` | No | `PLAY15` placeholder in `cart-drawer.tsx`; coupons bypass `applicableCategoryIds` & `perUserLimit` on API | Wire `/api/v1/cart*` & `/api/v1/wishlist*`; enforce backend-only pricing, guest merge on login, category/user coupon limits |
| **E. Auth & Account** | Register, Login, Logout, Email Verify, Password Reset | Yes (`account/login/`, `register/`, `verify-email/`, `forgot-password/`, `reset-password/`) | `local-engine.ts` + plaintext localStorage tokens | No | `Fill Demo Customer` button; tokens stored in `localStorage`; backend bcrypt rounds 10 & expiry ignored on verifyEmail | Remove demo button; use HTTP-only `SameSite` cookie for refresh token + CSRF check; enforce verify expiry & bcrypt cost 12 |
| | Profile, Password Change, Addresses, Support, Notifications | Yes (`account/`, `addresses/`, `support/`, `notifications/`) | `local-engine.ts` | No | Address page lacks Edit flow; Compare uses Zustand only | Wire `/api/v1/users/me*`, `/support/tickets*`, `/notifications/my*`; add Address Edit form |
| **F. Checkout & Payment** | Address, Coupon, GST/Shipping Calc, Payment | Yes (`checkout/page.tsx`) | Simulated modal `simRazorpay` (`rzp_demo_frontend`) | No | Fake payment confirmation; hardcoded `'Up to ₹15,000 eligible'`; Express BuyNow preview missing; backend tx/stock race conditions | Integrate real Razorpay Checkout SDK + `/checkout` + `/payments/razorpay/verify` + webhook idempotency; load real COD config from `/settings`; fix row locks |
| **G. Orders & Returns** | Tracking Timeline, Invoice PDF, Cancel, Returns, Refunds | Yes (`orders/[orderNumber]/`, `account/orders/`, `returns/`, `refunds/`) | `local-engine.ts` + client Blob PDF | No | Return form hardcodes `quantity: 1` & condition `'TRIED_ON'`; backend cancel lacks PAID refund flow & transition checks | Wire real APIs; add per-item qty & condition selector in return UI; enforce valid order/return state transitions & restock/refund rules |

---

## 2. Admin Dashboard Features (`admin/`)

| Area | Feature | UI Implemented | Current Execution | Real API / DB | Missing Functionality / Bugs | Required Fix |
|---|---|---|---|---|---|---|
| **Auth** | Admin Login & 2FA | Yes (`admin/src/app/login/page.tsx`) | `local-engine.ts` | No | `Fill Demo Super Admin` button; localStorage token; 2FA UI breaks on 401; `role` vs `roleSlug` mismatch in `useAdminAuthStore` | Remove demo button; HTTP-only refresh cookie; fix 2FA challenge/TOTP AES-GCM secret & `roleSlug`/permissions RBAC checks |
| **A. Dashboard** | Revenue, KPIs, Charts, Date Filters, Export | Yes (`admin/src/app/page.tsx`) | `local-engine.ts` synthetic multipliers | No | Fake historical weights, synthetic margin assumption, `.xlsx` exports TSV with `.xls` MIME, ignores `hasPermission` | Wire SQL-aggregated `/admin/analytics/overview` & `/revenue`; distinguish `actualProfitPaise` vs `estimatedProfitPaise`; real CSV/XLSX/PDF export |
| **B. Products** | List, Filter, Create, Edit, Images, Archive | Yes (`admin/src/app/products/page.tsx`) | `local-engine.ts` | No | Hardcodes `'/images/sg-super-club-bat-1.webp'` on create; lacks variants/attributes/SEO/flags editor, image delete/multi-upload, delete/archive | Add Cloudinary signed direct upload + image delete/reorder; variant, spec attribute, SEO & flag forms; backend `DELETE /admin/products/:id` |
| **C. Categories & Brands** | List, Create, Delete | Yes (`admin/src/app/categories/page.tsx`) | `local-engine.ts` | No | Missing Edit forms, category image URL, brand logo & banner URLs, active/featured toggles, sort order | Add Edit dialogs + media fields + status/sort controls; wire safe FK delete checks |
| **D. Inventory** | Stock Levels, Alerts, Movements, Adjust, Suppliers, POs | Yes (`admin/src/app/inventory/page.tsx`) | `local-engine.ts` | No | Missing Supplier Create/Edit UI; PO form lacks unitCost `<input>`; Adjustment forces positive qty; no damaged/warehouse view | Add Supplier CRUD, PO unit cost input, +/- stock adjustment + damaged stock & permanent `StockMovement` ledger audit |
| **E. Orders & Payments** | Filter, Search, Status, Tracking, Invoice, Refunds, Returns | Yes (`admin/src/app/orders/page.tsx`) | `local-engine.ts` | No | Missing Order Detail modal (items/tax/payment verify/reconcile/Shiprocket dispatch/cancel), Return reject UI, state guard bugs | Add full Order Detail modal + valid transitions + Shiprocket dispatch/manual tracking + Reconcile + Reject Return + audit logging |
| **F. Customers** | List, Search, Profile Drawer, Status Toggle, Support Link | Yes (`admin/src/app/customers/page.tsx`) | `local-engine.ts` | No | Missing customer-only guard on backend status toggle; no inline support history link | Add backend `CUSTOMER` role assertion + order/spending/support history view |
| **G. Coupons & Marketing** | Coupons, Banners, Articles, Reviews, Tickets, Notifications | Yes (`coupons/page.tsx`, `marketing/page.tsx`) | `local-engine.ts` | No | Coupons lack Edit/toggle/dates/limits/categories; Marketing hardcodes article image/tag/author, ticket status, lacks Testimonials & Newsletter | Build full Coupon CRUD, Article edit + Cloudinary/media fields, Testimonials CRUD, Newsletter list/toggle, Ticket status+reply |
| **H. Reports** | Reports & Exports | Partial (`reports/page.tsx`) | `local-engine.ts` (2 tabs only) | No | Missing Sales, Product, Category, Brand, Inventory, Customer, Order, Refund report tabs & genuine XLSX/PDF exports | Implement all 9 SQL report endpoints + true `.xlsx` (ExcelJS/SheetJS or valid OOXML) / CSV / PDF exports |
| **I. Settings & RBAC** | Store, Tax, Integrations, Roles, Staff, 2FA, Audit Logs | Partial (`settings/page.tsx`) | `local-engine.ts` | No | Roles/Staff read-only; integration statuses (Razorpay/Cloudinary/Resend/Shiprocket) missing; 2FA returns static secret | Persist Store/Tax/Delivery settings to PostgreSQL; add Staff CRUD, Role permission matrix, TOTP 2FA QR + encrypted secret, paginated Audit logs |

---

## 3. Backend Modules Inventory (`api/src/modules/` from `2a0592d`)

| Module | Endpoints Status | DB / Infra Migration Required |
|---|---|---|
| `app.module.ts` (`health`) | Exists (`GET /health`) | Replace Prisma/Redis/Meilisearch checks with PostgreSQL `pg.Pool` + optional integration flags |
| `auth` | Exists (10 routes) | Migrate Prisma -> Drizzle; HTTP-only refresh cookies; brute-force rate limits; bcrypt 12; encrypted TOTP |
| `users`, `roles`, `audit` | Exists | Migrate to Drizzle; add customer-role check, staff create/update/deactivate, super-admin guard, audit filtering |
| `categories`, `brands`, `products`, `variants` | Exists | Migrate to Drizzle; PostgreSQL FTS search & GIN indexing; Cloudinary signing & asset delete; full variant/attr/SEO/soft-delete |
| `inventory`, `suppliers` | Exists | Migrate to Drizzle; atomic ledger adjustments, warehouse/damaged fields, supplier update & PO validation |
| `cart`, `wishlist`, `coupons` | Exists | Migrate to Drizzle; enforce `applicableCategoryIds` & `perUserLimit`; safe coupon soft-disable |
| `checkout`, `razorpay`, `payments`, `refunds` | Exists | Migrate to Drizzle; `FOR UPDATE` locks, move Razorpay HTTP outside DB tx, webhook idempotency & signature validation |
| `orders`, `shipping`, `returns`, `reviews` | Exists | Migrate to Drizzle; fix cancel state transition + paid-order refund; real Shiprocket API + webhook; return window & qty checks |
| `notifications`, `settings` | Exists | Remove BullMQ/Redis; direct Resend dispatch + DB logging; add `/cms/articles` list, `/cms/articles/:id`, testimonials & newsletter admin |
| `analytics`, `reports` | Exists | Replace in-memory loops with SQL aggregations; distinguish actual vs estimated profit; all 9 reports + CSV/XLSX/PDF |
