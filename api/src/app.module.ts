import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Public } from './common/decorators/auth.decorators';
import { JwtAuthGuard } from './common/guards/auth.guards';
import { PrismaModule, PrismaService } from './infra/prisma/prisma.module';
import { RedisModule, RedisService } from './infra/redis/redis.module';
import { SearchModule, SearchService } from './infra/search/search.module';
import { QueueModule } from './infra/queue/queue.module';
import { StorageModule } from './infra/storage/storage.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { BrandsModule } from './modules/brands/brands.module';
import { ProductsModule } from './modules/products/products.module';
import { VariantsModule } from './modules/variants/variants.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { CartModule } from './modules/cart/cart.module';
import { WishlistModule } from './modules/wishlist/wishlist.module';
import { CouponsModule } from './modules/coupons/coupons.module';
import { RazorpayModule } from './modules/razorpay/razorpay.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { RefundsModule } from './modules/refunds/refunds.module';
import { OrdersModule } from './modules/orders/orders.module';
import { ShippingModule } from './modules/shipping/shipping.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { ReturnsModule } from './modules/returns/returns.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SettingsModule } from './modules/settings/settings.module';
import { RazorpayService } from './modules/razorpay/razorpay.module';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly search: SearchService,
    private readonly razorpay: RazorpayService,
  ) {}

  @Public()
  @Get()
  async check() {
    let dbOk = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const [redisStatus, meiliStatus] = await Promise.all([
      this.redis.status(),
      this.search.status(),
    ]);

    const storageProvider = (process.env.STORAGE_PROVIDER ?? 'local').toLowerCase();
    const storageConfigured =
      storageProvider === 'cloudinary'
        ? Boolean(
            process.env.CLOUDINARY_CLOUD_NAME &&
              process.env.CLOUDINARY_API_KEY &&
              process.env.CLOUDINARY_API_SECRET,
          )
        : storageProvider === 'local';

    return {
      status: dbOk ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        postgres: dbOk ? 'up' : 'down',
        storage: {
          provider: storageProvider,
          status: storageConfigured ? 'configured' : 'incomplete',
        },
        redis: redisStatus,
        meilisearch: meiliStatus,
        emailConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
        shippingConfigured: Boolean(
          process.env.SHIPROCKET_EMAIL?.trim() && process.env.SHIPROCKET_PASSWORD?.trim(),
        ),
        razorpayConfigured: this.razorpay.isConfigured(),
      },
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    RedisModule,
    SearchModule,
    QueueModule.forRoot(),
    StorageModule,
    AuditModule,
    AuthModule,
    UsersModule,
    RolesModule,
    CategoriesModule,
    BrandsModule,
    ProductsModule,
    VariantsModule,
    InventoryModule,
    SuppliersModule,
    CartModule,
    WishlistModule,
    CouponsModule,
    RazorpayModule,
    CheckoutModule,
    PaymentsModule,
    RefundsModule,
    OrdersModule,
    ShippingModule,
    ReviewsModule,
    ReturnsModule,
    NotificationsModule,
    AnalyticsModule,
    ReportsModule,
    SettingsModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
