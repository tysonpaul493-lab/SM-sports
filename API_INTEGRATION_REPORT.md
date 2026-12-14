# SM SPORTS — API INTEGRATION REPORT (PHASE 1)

**API Prefix:** `/api/v1`  
**Backend Architecture:** NestJS 11 + Fastify 5 (`rawBody: true`, `ValidationPipe`) + Drizzle ORM + PostgreSQL  
**Audit Method:** Matched every Storefront & Admin call site in `e:\sports` against every controller in `api/src/modules` (`2a0592d`).

---

## 1. Integration Status Overview

- **Current Runtime (`5737eb0`):** **0% connected**. `store/src/lib/api.ts`, `store/src/lib/server-api.ts`, and `admin/src/lib/admin-api.ts` call browser `localStorage` stubs (`local-engine.ts`), bypassing Axios/fetch and ignoring backend DTO contracts, HTTP status codes, multipart file streams, and server-side RBAC.
- **Target State:** Remove `local-engine.ts` and `seed-catalog.ts` cleanly; point `store/` and `admin/` at `NEXT_PUBLIC_API_URL` (`/api/v1`) via real HTTP (`fetch` / unified request wrapper with `credentials: 'include'` for HTTP-only refresh cookies + automatic 401 token refresh retry).

---

## 2. Endpoint Contract Matrix & Identified Mismatches

### Auth & Account (`/auth`, `/users`)
| Endpoint | Store / Admin Caller | Audit Findings & Required Corrections |
|---|---|---|
| `POST /auth/register`, `POST /auth/login`, `POST /auth/admin/login` | `account/login`, `account/register`, `admin/login` | Set HTTP-only `refreshToken` cookie + return `{ user, accessToken }` (never force client localStorage refresh token). Enforce `requiresTwoFactor` (`401` vs `{ requiresTwoFactor: true }` mismatch fixed). Remove demo credential autofill buttons. |
| `POST /auth/refresh`, `POST /auth/logout` | API interceptor, `account-shell.tsx`, `admin-shell.tsx` | Read `refreshToken` from HTTP-only cookie (`req.cookies`), rotate token hash in DB, revoke old family, verify Origin/CSRF header. |
| `POST /auth/verify-email`, `forgot-password`, `reset-password` | `account/verify-email`, `forgot-password`, `reset-password` | Enforce `emailVerificationExpiresAt` check; bcrypt cost 12; email reset link via Resend. |
| `POST /auth/2fa/setup`, `2fa/enable`, `2fa/disable` | `admin/settings/page.tsx` | Encrypt `twoFactorSecret` via AES-256-GCM; return valid `otpauthUrl` + QR rendering on frontend; verify real TOTP code on enable/login. |
| `GET/PATCH /users/me`, `POST /users/me/password`, `GET/POST/PATCH/DELETE /users/me/addresses` | `account/page.tsx`, `account/addresses/page.tsx` | Wire address **Edit (`PATCH`)** in Storefront (`addresses/page.tsx` lacked edit UI); return clean user summary. |

### Catalogue, Search & Media (`/products`, `/categories`, `/brands`, `/variants`)
| Endpoint | Store / Admin Caller | Audit Findings & Required Corrections |
|---|---|---|
| `GET /products`, `GET /products/:slug`, `GET /products/search/autocomplete` | Store homepage, `shop-catalog.tsx`, `product-detail-client.tsx`, `site-header.tsx` | Replace Meilisearch query with PostgreSQL FTS + GIN + `ILIKE` autocomplete; fix `inStock` to check `(quantityOnHand - quantityReserved) > 0`; fix header search dropdown to display matching `categories` and `brands` alongside `products`. |
| `GET/POST/PATCH /admin/products`, `PATCH .../status`, `DELETE /admin/products/:id` (NEW) | `admin/products/page.tsx` | Fix backend `create()` to persist `attributes`, `metaTitle`, `metaDescription`, variants; fix `update()` to persist `imageUrls`/variants/flags/SEO; add soft-archive `DELETE /admin/products/:id`; remove hardcoded bat image default in admin UI. |
| `POST /admin/products/:id/images`, `PATCH .../reorder`, `DELETE .../:imageId`, `POST /admin/products/upload-signature` (NEW) | `admin/products/page.tsx` | Replace local `/uploads` dependency with Cloudinary server-side upload signing + Cloudinary multipart proxy & `destroy` deletion; add image delete/reorder buttons to Admin Product editor. |
| `GET /categories`, `GET /categories/:slug`, `GET/POST/PATCH/DELETE /admin/categories*` | Store nav/pages, `admin/categories/page.tsx` | Add `PATCH /admin/categories/:id` UI dialog + image/icon/isFeatured/sortOrder fields; guard backend delete against child categories or assigned products cleanly. |
| `GET /brands`, `GET/POST/PATCH/DELETE /admin/brands*` | Store pages, `admin/categories/page.tsx` | Add `bannerUrl` to `UpsertBrandDto`, add Edit dialog + logo/banner inputs, add audit logs & FK delete guard. |
| `POST/PATCH/DELETE /admin/variants*` | `admin/products/page.tsx` (currently missing UI) | Expose variant creation, size/color/price/MRP/cost/SKU editing, and deletion directly inside Admin Products UI. |

### Cart, Wishlist, Coupons & Checkout (`/cart`, `/wishlist`, `/coupons`, `/checkout`, `/payments`, `/refunds`)
| Endpoint | Store / Admin Caller | Audit Findings & Required Corrections |
|---|---|---|
| `GET/POST/PATCH/DELETE /cart*` | `store/src/hooks/use-cart.ts` | Enforce server-derived prices, `availableStock`, and per-item max quantity; never trust client totals. |
| `GET/POST/DELETE /wishlist*` | `product-card.tsx`, `product-detail-client.tsx`, `account/wishlist/page.tsx` | Fix `product-detail-client.tsx` wishlist toggle (`POST` if not wishlisted else `DELETE`) synced with React Query wishlist cache. |
| `GET /coupons/active`, `GET/POST/PATCH/DELETE /admin/coupons*` | Store homepage/cart, `admin/coupons/page.tsx` | Enforce `applicableCategoryIds` and `perUserLimit` on `/cart/coupon` & `/checkout`; add Edit modal, active toggle, date pickers, limits & categories in Admin UI. |
| `POST /checkout` | `store/src/app/checkout/page.tsx` | Lock inventory rows (`FOR UPDATE`), execute Razorpay gateway creation **outside** DB transaction, compute GST/shipping/COD eligibility from DB `StoreSettings` (remove hardcoded ₹15,000), add live order calculation preview (`POST /checkout/preview`) for Express Buy Now & Cart. |
| `POST /payments/razorpay/verify`, `failed`, `orders/:orderId/retry`, `webhook`, `GET/POST /admin/payments*` | `store/checkout/page.tsx`, `admin/orders/page.tsx` | Replace `simRazorpay` modal with official Razorpay Checkout (`https://checkout.razorpay.com/v1/checkout.js`); ensure webhook signature + idempotency; clear cart ONLY for cart checkouts (not `buyNowItem`); expose Admin payment reconcile UI. |
| `GET /refunds/my`, `GET/POST /admin/refunds` | `account/refunds/page.tsx`, `admin/orders/page.tsx` | Support Razorpay Refund API + status tracking + automatic order/payment status synchronization & email notification. |

### Orders, Shipping, Returns, Inventory & Suppliers (`/orders`, `/shipping`, `/returns`, `/admin/inventory`, `/admin/suppliers`)
| Endpoint | Store / Admin Caller | Audit Findings & Required Corrections |
|---|---|---|
| `GET /orders/my*`, `POST /orders/my/:id/cancel`, `GET /orders/:idOrNumber/invoice`, `GET/PATCH /admin/orders*` | Store orders/detail, `admin/orders/page.tsx` | Enforce strict `ORDER_STATUS_TRANSITIONS` before cancel/restock; trigger refund flow when cancelling `PAID` orders; return dynamic courier tracking URLs; add Admin Order Detail drawer & real PDF invoice download. |
| `GET /shipping/estimate`, `track/:orderNumber`, `POST /admin/shipping/shiprocket/dispatch`, `POST /shipping/webhook` (NEW) | `product-detail-client.tsx`, `orders/[orderNumber]`, `admin/orders/page.tsx` | Implement real Shiprocket API serviceability/rates/dispatch/AWB/cancel/webhook when configured; provide clean manual shipment workflow when credentials absent. |
| `GET/POST /returns*`, `GET/PATCH /admin/returns/:id` | `account/returns/page.tsx`, `admin/orders/page.tsx` | Validate `returnWindowDays` & per-item remaining quantity; fix Store return form hardcoded qty/condition; add Admin Reject reason flow & customer email notification. |
| `GET/POST /admin/inventory*`, `/admin/suppliers*` | `admin/inventory/page.tsx` | Add Supplier Create/Edit UI, PO item unitCost input, negative adjustment (`ADJUSTMENT`) & `DAMAGED` recording with immutable `StockMovement` audit trail. |

### Reviews, CMS, Notifications, Analytics, Reports & Settings
| Endpoint | Store / Admin Caller | Audit Findings & Required Corrections |
|---|---|---|
| `GET /reviews/product/:id`, `POST /reviews`, `GET/PATCH/DELETE /admin/reviews*` | `product-detail-client.tsx`, `admin/marketing/page.tsx` | Verify purchase ownership flag; remove `local-engine` review stubs. |
| `GET /cms/homepage`, `GET /cms/articles`, `GET /cms/articles/:slug`, `/admin/cms/*` (Banners, Articles, Testimonials, Newsletter) | Store homepage/journal/newsletter, `admin/marketing/page.tsx` | Add public `GET /cms/articles` list, `PATCH /admin/cms/articles/:id`, Testimonials CRUD endpoints & tab, Newsletter subscriber list/export/status endpoints & tab. |
| `GET/PATCH /support/tickets*`, `/notifications/*` | `account/support`, `account/notifications`, `admin/marketing`, `admin/customers` | Expose full reply text + status transitions (`OPEN`/`IN_PROGRESS`/`RESOLVED`/`CLOSED`) on Admin Support; dispatch emails cleanly via Resend. |
| `GET /admin/analytics/*`, `GET /admin/reports/*` | `admin/page.tsx`, `admin/reports/page.tsx` | Convert analytics to SQL queries with explicit `actualProfitPaise` vs `estimatedProfitPaise` + date range filters; implement all 9 reports (`sales`, `gst`, `monthly-products`, `categories`, `brands`, `inventory`, `customers`, `orders`, `refunds`) in JSON/CSV/XLSX/PDF. |
| `GET/PATCH /admin/settings`, `/admin/roles*`, `/admin/audit*`, `GET /health` | `admin/settings/page.tsx`, Infra monitoring | Add integration readiness status flags (Razorpay/Cloudinary/Resend/Shiprocket) without exposing secrets; add Staff Create/Edit/Toggle + Role Permission edit + Audit pagination; harden `/health` DB ping. |
