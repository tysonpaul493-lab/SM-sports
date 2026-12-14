import crypto from 'node:crypto';
import { resolve } from 'node:path';
import { ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import {
  addresses,
  coupons,
  couponUsages,
  eq,
  inventory,
  orderItems,
  orders,
  productVariants,
  returnItems,
  returnRequests,
  roles,
  stockMovements,
  users,
} from '@sm-sports/database';
import { ROLE_SLUGS } from '@sm-sports/shared';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { DrizzleService } from '../src/infra/drizzle/drizzle.module';
import { RazorpayService } from '../src/modules/razorpay/razorpay.module';

try {
  process.loadEnvFile(resolve(__dirname, '../../.env'));
} catch {}

describe('SM Sports Platform Integration Tests (PostgreSQL + Drizzle ORM)', () => {
  let app: NestFastifyApplication;
  let drizzle: DrizzleService;
  let razorpayService: RazorpayService;

  const uniqueSuffix = crypto.randomBytes(4).toString('hex');
  const testCustomerEmail = `e2e-cust-${uniqueSuffix}@test.smsports.local`;
  const testCustomerPassword = `Cust#${uniqueSuffix}!99`;
  const testStaffEmail = `e2e-inv-${uniqueSuffix}@test.smsports.local`;
  const testAdminEmail = `e2e-admin-${uniqueSuffix}@test.smsports.local`;
  const testStaffPassword = `Staff#${uniqueSuffix}!99`;
  const testCouponCode = `INT${uniqueSuffix.toUpperCase()}`;

  let createdCustomerId: string | null = null;
  let createdStaffId: string | null = null;
  let createdAdminId: string | null = null;
  let createdCouponId: string | null = null;
  let createdOrderId: string | null = null;
  let testVariantId: string | null = null;
  let stockBeforeTest = 0;

  beforeAll(async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_integration_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_integration_secret';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_webhook_secret_int';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), {
      rawBody: true,
    });

    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );

    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    drizzle = app.get(DrizzleService);
    razorpayService = app.get(RazorpayService);

    jest.spyOn(razorpayService, 'createGatewayOrder').mockImplementation(async ({ amountPaise, receipt }) => ({
      id: `order_mock_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      entity: 'order',
      amount: amountPaise,
      amount_paid: 0,
      amount_due: amountPaise,
      currency: 'INR',
      receipt,
      status: 'created',
      attempts: 0,
      notes: [],
      created_at: Math.floor(Date.now() / 1000),
    }) as never);

    jest.spyOn(razorpayService, 'fetchPayment').mockImplementation(async (paymentId: string) => ({
      id: paymentId,
      entity: 'payment',
      status: 'captured',
      method: 'upi',
      vpa: 'athlete@okhdfcbank',
    }) as never);

    const [superRole, invRole] = await Promise.all([
      drizzle.db.query.roles.findFirst({ where: eq(roles.slug, ROLE_SLUGS.SUPER_ADMIN) }),
      drizzle.db.query.roles.findFirst({ where: eq(roles.slug, ROLE_SLUGS.INVENTORY_MANAGER) }),
    ]);

    const staffHash = await bcrypt.hash(testStaffPassword, 10);
    const [adminRow] = await drizzle.db
      .insert(users)
      .values({
        email: testAdminEmail,
        firstName: 'Integration',
        lastName: 'SuperAdmin',
        passwordHash: staffHash,
        roleId: superRole!.id,
        isEmailVerified: true,
        isActive: true,
      })
      .returning({ id: users.id });
    createdAdminId = adminRow!.id;

    const [staffRow] = await drizzle.db
      .insert(users)
      .values({
        email: testStaffEmail,
        firstName: 'Integration',
        lastName: 'Inventory',
        passwordHash: staffHash,
        roleId: invRole!.id,
        isEmailVerified: true,
        isActive: true,
      })
      .returning({ id: users.id });
    createdStaffId = staffRow!.id;
  }, 30000);

  afterAll(async () => {
    try {
      if (createdOrderId) {
        await drizzle.db.delete(returnRequests).where(eq(returnRequests.orderId, createdOrderId));
        await drizzle.db.delete(couponUsages).where(eq(couponUsages.orderId, createdOrderId));
        await drizzle.db.delete(orders).where(eq(orders.id, createdOrderId));
      }
      if (testVariantId) {
        await drizzle.db
          .delete(stockMovements)
          .where(eq(stockMovements.variantId, testVariantId));
        await drizzle.db
          .update(inventory)
          .set({ quantityOnHand: stockBeforeTest, quantityReserved: 0 })
          .where(eq(inventory.variantId, testVariantId));
      }
      if (createdCouponId) {
        await drizzle.db.delete(coupons).where(eq(coupons.id, createdCouponId));
      }
      if (createdCustomerId) {
        await drizzle.db.delete(addresses).where(eq(addresses.userId, createdCustomerId));
        await drizzle.db.delete(users).where(eq(users.id, createdCustomerId));
      }
      if (createdStaffId) await drizzle.db.delete(users).where(eq(users.id, createdStaffId));
      if (createdAdminId) await drizzle.db.delete(users).where(eq(users.id, createdAdminId));
    } finally {
      await app.close();
    }
  });

  test('GET /api/v1/health confirms live PostgreSQL and reports integration flags accurately', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
    expect(res.body.integrations).toHaveProperty('razorpayConfigured', true);
    expect(res.body.integrations).toHaveProperty('cloudinaryConfigured');
  });

  test('Catalog exposes categories, products, facets, and PostgreSQL FTS autocomplete', async () => {
    const cats = await request(app.getHttpServer()).get('/api/v1/categories').expect(200);
    expect(Array.isArray(cats.body)).toBe(true);
    expect(cats.body.length).toBeGreaterThanOrEqual(15);

    const prods = await request(app.getHttpServer()).get('/api/v1/products?inStock=true').expect(200);
    expect(prods.body.items.length).toBeGreaterThan(0);
    expect(prods.body.facets.sizes.length).toBeGreaterThan(0);

    const auto = await request(app.getHttpServer())
      .get('/api/v1/products/search/autocomplete?q=Willow')
      .expect(200);
    expect(auto.body.products.length).toBeGreaterThan(0);
  });

  test('Authentication cookie lifecycle, token reuse protection, and RBAC guards', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Integration',
        lastName: 'Customer',
        email: testCustomerEmail,
        phone: '9820012345',
        password: testCustomerPassword,
      })
      .expect(201);

    createdCustomerId = regRes.body.user.id;
    const customerToken = regRes.body.accessToken as string;
    const customerRefresh1 = regRes.body.refreshToken as string;
    const setCookieHeader = regRes.headers['set-cookie'];
    const cookieList = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : setCookieHeader
        ? [setCookieHeader]
        : [];
    expect(cookieList.some((c) => c.includes('sm_store_refresh='))).toBe(true);

    // Customer cannot login to Admin or view admin routes
    await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: testCustomerEmail, password: testCustomerPassword })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    // Refresh token rotates and replay revokes the family
    const rotated = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: customerRefresh1 })
      .expect(201);
    expect(rotated.body.refreshToken).not.toBe(customerRefresh1);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: customerRefresh1 })
      .expect(401);

    // Inventory Manager has inventory read access but not RBAC role access
    const invLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: testStaffEmail, password: testStaffPassword })
      .expect(201);
    const adminCookies = invLogin.headers['set-cookie'];
    const adminCookieList = Array.isArray(adminCookies)
      ? adminCookies
      : adminCookies
        ? [adminCookies]
        : [];
    expect(adminCookieList.some((c) => c.includes('sm_admin_refresh='))).toBe(true);

    await request(app.getHttpServer())
      .get('/api/v1/admin/inventory')
      .set('Authorization', `Bearer ${invLogin.body.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/admin/roles')
      .set('Authorization', `Bearer ${invLogin.body.accessToken}`)
      .expect(403);
  });

  test('Cross-portal checkout flow: admin coupon -> cart -> preview -> Razorpay verify -> webhook -> transitions -> reports', async () => {
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: testAdminEmail, password: testStaffPassword })
      .expect(201);
    const adminToken = adminLogin.body.accessToken as string;

    const now = new Date();
    const nextMonth = new Date(Date.now() + 30 * 86400000);
    const createdCouponRes = await request(app.getHttpServer())
      .post('/api/v1/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: testCouponCode,
        title: 'Integration Test 10% Off',
        type: 'PERCENTAGE',
        value: 10,
        maxDiscountPaise: 150000,
        minOrderPaise: 50000,
        usageLimit: 10,
        perUserLimit: 1,
        startsAt: now.toISOString(),
        expiresAt: nextMonth.toISOString(),
        isActive: true,
      })
      .expect(201);
    createdCouponId = createdCouponRes.body.id as string;

    const custLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: testCustomerEmail, password: testCustomerPassword })
      .expect(201);
    const custToken = custLogin.body.accessToken as string;

    const addrRes = await request(app.getHttpServer())
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        label: 'Home',
        recipientName: 'Integration Customer',
        phone: '9820012345',
        line1: '101 Turf Club Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400013',
        isDefault: true,
      })
      .expect(201);
    const addressId = addrRes.body.id as string;

    const variant = await drizzle.db.query.productVariants.findFirst({
      where: eq(productVariants.sku, 'SG-BAT-SC-SH-BLU'),
      with: { inventory: true },
    });
    expect(variant).toBeTruthy();
    testVariantId = variant!.id;
    stockBeforeTest = variant!.inventory!.quantityOnHand;

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ variantId: testVariantId, quantity: 1 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ code: testCouponCode })
      .expect(201);

    const preview = await request(app.getHttpServer())
      .post('/api/v1/checkout/preview')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ addressId })
      .expect(201);
    expect(preview.body.discountPaise).toBeGreaterThan(0);

    const checkout = await request(app.getHttpServer())
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ addressId, paymentMethod: 'RAZORPAY_UPI' })
      .expect(201);

    createdOrderId = checkout.body.order.id as string;
    const orderNumber = checkout.body.order.orderNumber as string;
    const rzpOrderId = checkout.body.razorpay.razorpayOrderId as string;

    // Reserved stock incremented
    const invReserved = await drizzle.db.query.inventory.findFirst({
      where: eq(inventory.variantId, testVariantId),
    });
    expect(invReserved!.quantityReserved).toBeGreaterThanOrEqual(1);

    // Invalid signature fails
    await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        orderId: createdOrderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: 'pay_bad_999',
        razorpaySignature: 'invalid_sig',
      })
      .expect(400);

    // Valid signature succeeds & deducts stock once
    const validPayId = `pay_int_${Date.now()}`;
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(`${rzpOrderId}|${validPayId}`)
      .digest('hex');

    const verified = await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        orderId: createdOrderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: validPayId,
        razorpaySignature: validSig,
      })
      .expect(201);
    expect(verified.body.verified).toBe(true);
    expect(verified.body.invoiceNumber).toBeTruthy();

    const invAfter = await drizzle.db.query.inventory.findFirst({
      where: eq(inventory.variantId, testVariantId),
    });
    expect(invAfter!.quantityOnHand).toBe(stockBeforeTest - 1);

    // Invoice PDF
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/invoice`)
      .set('Authorization', `Bearer ${custToken}`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 4).toString('utf8')).toBe('%PDF');

    // Webhook signature + duplicate idempotency
    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: validPayId, order_id: rzpOrderId, status: 'captured' } } },
    });
    const webhookSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(webhookPayload)
      .digest('hex');
    const eventId = `evt_${uniqueSuffix}`;

    await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'bad_sig')
      .send(webhookPayload)
      .expect(401);

    const wh1 = await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', webhookSig)
      .set('x-razorpay-event-id', eventId)
      .send(webhookPayload)
      .expect(201);
    expect(wh1.body.processed).toBe(true);

    const wh2 = await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', webhookSig)
      .set('x-razorpay-event-id', eventId)
      .send(webhookPayload)
      .expect(201);
    expect(wh2.body.duplicate).toBe(true);

    // Order transition guard: CONFIRMED -> DELIVERED -> CANCELLED must fail (400)
    for (const status of ['PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
      await request(app.getHttpServer())
        .patch(`/api/v1/admin/orders/${createdOrderId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status })
        .expect(200);
    }
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED' })
      .expect(400);

    // Customer return request for delivered order
    const oi = await drizzle.db.query.orderItems.findFirst({
      where: eq(orderItems.orderId, createdOrderId),
    });
    await request(app.getHttpServer())
      .post('/api/v1/returns')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        orderId: createdOrderId,
        reason: 'Size mismatch',
        description: 'Requesting pickup exchange',
        items: [{ orderItemId: oi!.id, quantity: 1, condition: 'UNOPENED' }],
      })
      .expect(201);

    // SQL analytics & multi-format reports
    const overview = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(overview.body.totalRevenuePaise).toBeGreaterThan(0);
    expect(overview.body).toHaveProperty('actualProfitPaise');
    expect(overview.body).toHaveProperty('estimatedProfitPaise');

    const salesRep = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/sales')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Array.isArray(salesRep.body.rows)).toBe(true);

    const xlsxRes = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/monthly-products/export?format=xlsx')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml');

    const pdfRepRes = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/gst/export?format=pdf')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(pdfRepRes.headers['content-type']).toContain('application/pdf');
  });
});
