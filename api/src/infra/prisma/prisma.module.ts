import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@sm-sports/database';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  public readonly client: PrismaClient;

  constructor() {
    this.client = createPrismaClient();
  }

  async onModuleInit() {
    await this.client.$connect();
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
  }

  get user() { return this.client.user; }
  get role() { return this.client.role; }
  get permission() { return this.client.permission; }
  get rolePermission() { return this.client.rolePermission; }
  get refreshToken() { return this.client.refreshToken; }
  get loginAudit() { return this.client.loginAudit; }
  get address() { return this.client.address; }
  get category() { return this.client.category; }
  get brand() { return this.client.brand; }
  get product() { return this.client.product; }
  get productImage() { return this.client.productImage; }
  get productVariant() { return this.client.productVariant; }
  get productAttribute() { return this.client.productAttribute; }
  get inventory() { return this.client.inventory; }
  get stockMovement() { return this.client.stockMovement; }
  get supplier() { return this.client.supplier; }
  get purchaseOrder() { return this.client.purchaseOrder; }
  get purchaseOrderItem() { return this.client.purchaseOrderItem; }
  get cart() { return this.client.cart; }
  get cartItem() { return this.client.cartItem; }
  get wishlist() { return this.client.wishlist; }
  get wishlistItem() { return this.client.wishlistItem; }
  get coupon() { return this.client.coupon; }
  get couponUsage() { return this.client.couponUsage; }
  get order() { return this.client.order; }
  get orderItem() { return this.client.orderItem; }
  get orderStatusHistory() { return this.client.orderStatusHistory; }
  get payment() { return this.client.payment; }
  get paymentWebhookEvent() { return this.client.paymentWebhookEvent; }
  get refund() { return this.client.refund; }
  get shipment() { return this.client.shipment; }
  get returnRequest() { return this.client.returnRequest; }
  get returnItem() { return this.client.returnItem; }
  get review() { return this.client.review; }
  get notification() { return this.client.notification; }
  get banner() { return this.client.banner; }
  get article() { return this.client.article; }
  get testimonial() { return this.client.testimonial; }
  get newsletterSubscriber() { return this.client.newsletterSubscriber; }
  get supportTicket() { return this.client.supportTicket; }
  get auditLog() { return this.client.auditLog; }
  get storeSettings() { return this.client.storeSettings; }

  $transaction: PrismaClient['$transaction'] = ((...args: Parameters<PrismaClient['$transaction']>) =>
    this.client.$transaction(...args)) as PrismaClient['$transaction'];

  $queryRaw: PrismaClient['$queryRaw'] = ((...args: Parameters<PrismaClient['$queryRaw']>) =>
    this.client.$queryRaw(...args)) as PrismaClient['$queryRaw'];
}

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
