import path from 'node:path';
import crypto from 'node:crypto';
import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { PrismaService } from '../src/infra/prisma/prisma.module';
import { RazorpayService } from '../src/modules/razorpay/razorpay.module';

try {
  process.loadEnvFile(path.resolve(__dirname, '../../.env'));
} catch {}

describe('SM Sports Full API Integration Tests (PostgreSQL + Redis + Meilisearch)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaService;
  let razorpayService: RazorpayService;

  beforeAll(async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_integration_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_integration_secret';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_webhook_secret_int';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
      { rawBody: true },
    );
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );

    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    prisma = app.get(PrismaService);
    razorpayService = app.get(RazorpayService);

    // Stub external Razorpay HTTP network calls while keeping real HMAC verification + DB transactions
    jest
      .spyOn(razorpayService, 'createGatewayOrder')
      .mockImplementation(async ({ amountPaise, receipt }) => ({
        id: `order_mock_${Date.now()}`,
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

    jest
      .spyOn(razorpayService, 'fetchPayment')
      .mockImplementation(async (paymentId: string) => ({
        id: paymentId,
        entity: 'payment',
        status: 'captured',
        method: 'upi',
        vpa: 'athlete@okhdfcbank',
      }) as never);
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  test('GET /api/v1/health confirms PostgreSQL and Redis are live', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.services.postgres).toBe('up');
    expect(res.body.services.redis).toBe('up');
  });

  test('Catalog exposes all 15 sports categories and published products', async () => {
    const cats = await request(app.getHttpServer()).get('/api/v1/categories').expect(200);
    expect(Array.isArray(cats.body)).toBe(true);
    expect(cats.body.length).toBeGreaterThanOrEqual(15);

    const prods = await request(app.getHttpServer()).get('/api/v1/products').expect(200);
    expect(prods.body.items.length).toBeGreaterThan(0);

    const auto = await request(app.getHttpServer())
      .get('/api/v1/products/search/autocomplete?q=Willow')
      .expect(200);
    expect(auto.body.products.length).toBeGreaterThan(0);
  });

  test('Auth: customer registration, refresh token rotation, reuse detection & RBAC enforcement', async () => {
    const email = `athlete_${Date.now()}@example.com`;
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        firstName: 'Test',
        lastName: 'Runner',
        email,
        phone: '9876543210',
        password: 'Runner@12345',
      })
      .expect(201);

    const access1 = reg.body.accessToken as string;
    const refresh1 = reg.body.refreshToken as string;
    expect(access1).toBeTruthy();
    expect(refresh1).toBeTruthy();

    // Customer cannot log into admin portal or call admin routes
    await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email, password: 'Runner@12345' })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${access1}`)
      .expect(403);

    // Refresh token rotation succeeds once
    const rotated = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refresh1 })
      .expect(201);

    expect(rotated.body.refreshToken).not.toBe(refresh1);

    // Reusing old refresh1 triggers reuse detection and revokes the entire token family
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refresh1 })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.refreshToken })
      .expect(401);

    // Inventory manager can view inventory but cannot access RBAC roles management
    const invLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: 'inventory@smsports.in', password: 'Admin@12345' })
      .expect(201);

    await request(app.getHttpServer())
      .get('/api/v1/admin/inventory')
      .set('Authorization', `Bearer ${invLogin.body.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/admin/roles')
      .set('Authorization', `Bearer ${invLogin.body.accessToken}`)
      .expect(403);
  });

  test('End-to-end Checkout, Razorpay Signature Verify, Webhook Idempotency & PDF Invoice', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'arjun.mehta@example.com', password: 'Customer@12345' })
      .expect(201);
    const token = login.body.accessToken as string;

    const addresses = await request(app.getHttpServer())
      .get('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const addressId = addresses.body[0].id as string;

    const variant = await prisma.productVariant.findUniqueOrThrow({
      where: { sku: 'SG-BAT-SC-SH-BLU' },
      include: { inventory: true },
    });
    const stockBefore = variant.inventory!.quantityOnHand;

    // Reset repeated integration-test coupon usages on PLAY15 while preserving initial seeded orders
    const arjunUser = await prisma.user.findUniqueOrThrow({
      where: { email: 'arjun.mehta@example.com' },
    });
    const play15 = await prisma.coupon.findUniqueOrThrow({
      where: { code: 'PLAY15' },
    });
    await prisma.couponUsage.deleteMany({
      where: {
        userId: arjunUser.id,
        couponId: play15.id,
        order: {
          orderNumber: {
            notIn: ['SMS-ORD-2026-1001', 'SMS-ORD-2026-1002', 'SMS-ORD-2026-1003', 'SMS-ORD-2026-1004'],
          },
        },
      },
    });
    await prisma.cartItem.deleteMany({
      where: { cart: { userId: arjunUser.id } },
    });
    await prisma.cart.updateMany({
      where: { userId: arjunUser.id },
      data: { couponId: null },
    });

    // Add to cart & apply PLAY15
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ variantId: variant.id, quantity: 1 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${token}`)
      .send({ code: 'PLAY15' })
      .expect(201);

    // Checkout with Razorpay UPI
    const checkout = await request(app.getHttpServer())
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ addressId, paymentMethod: 'RAZORPAY_UPI' })
      .expect(201);

    const orderId = checkout.body.order.id as string;
    const orderNumber = checkout.body.order.orderNumber as string;
    const rzpOrderId = checkout.body.razorpay.razorpayOrderId as string;

    // Inventory should be reserved
    const invReserved = await prisma.inventory.findUniqueOrThrow({
      where: { variantId: variant.id },
    });
    expect(invReserved.quantityReserved).toBeGreaterThanOrEqual(1);

    // Bad Razorpay signature must fail
    await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: 'pay_test_999',
        razorpaySignature: 'bad_sig',
      })
      .expect(400);

    // Valid Razorpay HMAC signature succeeds
    const validPayId = `pay_int_${Date.now()}`;
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(`${rzpOrderId}|${validPayId}`)
      .digest('hex');

    const verified = await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({
        orderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: validPayId,
        razorpaySignature: validSig,
      })
      .expect(201);

    expect(verified.body.verified).toBe(true);
    expect(verified.body.invoiceNumber).toBeTruthy();

    const invAfter = await prisma.inventory.findUniqueOrThrow({
      where: { variantId: variant.id },
    });
    expect(invAfter.quantityOnHand).toBe(stockBefore - 1);

    // GST Invoice PDF endpoint returns real PDF bytes
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderNumber}/invoice`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 4).toString('utf8')).toBe('%PDF');

    // Webhook verification + duplicate event idempotency
    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: validPayId,
            order_id: rzpOrderId,
            status: 'captured',
          },
        },
      },
    });
    const webhookSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(webhookPayload)
      .digest('hex');
    const eventId = `evt_${Date.now()}`;

    await request(app.getHttpServer())
      .post('/api/v1/payments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'invalid_webhook_sig')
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
  });

  test('Admin Analytics Overview, Revenue Series, Monthly Product Report & Excel Export', async () => {
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ email: 'superadmin@smsports.in', password: 'Admin@12345' })
      .expect(201);
    const adminToken = adminLogin.body.accessToken as string;

    const overview = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(overview.body.totalRevenuePaise).toBeGreaterThan(0);
    expect(overview.body.totalOrders).toBeGreaterThanOrEqual(4);
    expect(overview.body.estimatedProfitPaise).toBeGreaterThan(0);

    const rev = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/revenue?granularity=monthly')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(rev.body.series.length).toBeGreaterThan(0);
    expect(rev.body.categoryRevenue.length).toBeGreaterThan(0);

    const report = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/monthly-products')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(report.body.rows.length).toBeGreaterThan(0);
    expect(report.body.rows[0]).toHaveProperty('openingStock');
    expect(report.body.rows[0]).toHaveProperty('closingStock');
    expect(report.body.rows[0]).toHaveProperty('estimatedProfitPaise');

    const excelRes = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/monthly-products/export?format=xlsx')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(excelRes.headers['content-type']).toContain('spreadsheetml');
  });
});
