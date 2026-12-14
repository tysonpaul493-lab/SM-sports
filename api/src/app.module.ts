import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Public } from './common/decorators/auth.decorators';
import { getIntegrationReadiness } from './common/env.config';
import { JwtAuthGuard } from './common/guards/auth.guards';
import { DrizzleModule, DrizzleService } from './infra/drizzle/drizzle.module';
import { NotificationInfraModule } from './infra/notifications/notification-infra.module';
import { DatabaseSearchModule } from './infra/search/database-search.module';
import { StorageModule } from './infra/storage/storage.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BrandsModule } from './modules/brands/brands.module';
import { CartModule } from './modules/cart/cart.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
import { CouponsModule } from './modules/coupons/coupons.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ProductsModule } from './modules/products/products.module';
import { RazorpayModule } from './modules/razorpay/razorpay.module';
import { RefundsModule } from './modules/refunds/refunds.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ReturnsModule } from './modules/returns/returns.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { RolesModule } from './modules/roles/roles.module';
import { SettingsModule } from './modules/settings/settings.module';
import { ShippingModule } from './modules/shipping/shipping.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { UsersModule } from './modules/users/users.module';
import { VariantsModule } from './modules/variants/variants.module';
import { WishlistModule } from './modules/wishlist/wishlist.module';

@Controller('health')
export class HealthController {
  constructor(private readonly drizzle: DrizzleService) {}

  @Public()
  @Get()
  async check() {
    const dbUp = await this.drizzle.ping();
    const integrations = getIntegrationReadiness();
    const payload = {
      status: dbUp ? 'ok' : 'error',
      service: 'sm-sports-api',
      database: dbUp ? 'connected' : 'disconnected',
      integrations,
      timestamp: new Date().toISOString(),
    };
    if (!dbUp) {
      throw new ServiceUnavailableException(payload);
    }
    return payload;
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 300,
      },
    ]),
    DrizzleModule,
    NotificationInfraModule,
    DatabaseSearchModule,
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
    ReturnsModule,
    ReviewsModule,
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
