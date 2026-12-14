import crypto from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  and,
  cartItems,
  carts,
  count,
  desc,
  eq,
  inventory,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  paymentWebhookEvents,
  refunds,
  sql,
  stockMovements,
  storeSettings,
  users,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsOptional, IsString } from 'class-validator';
import type { FastifyRequest } from 'fastify';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';
import { AuditService } from '../audit/audit.module';
import { RazorpayService } from '../razorpay/razorpay.module';

class VerifyPaymentDto {
  @IsString()
  orderId!: string;

  @IsString()
  razorpayOrderId!: string;

  @IsString()
  razorpayPaymentId!: string;

  @IsString()
  razorpaySignature!: string;
}

class PaymentFailedDto {
  @IsString()
  orderId!: string;

  @IsString()
  razorpayOrderId!: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly drizzle: DrizzleService,
    private readonly razorpayService: RazorpayService,
    private readonly emailDispatcher: EmailDispatcherService,
    private readonly auditService: AuditService,
  ) {}

  async verifyCheckoutPayment(user: AuthUserSummary, dto: VerifyPaymentDto) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: and(eq(orders.id, dto.orderId), eq(orders.userId, user.id)),
      with: { payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const payment = order.payments.find((p) => p.razorpayOrderId === dto.razorpayOrderId);
    if (!payment) throw new NotFoundException('Payment order record not found');

    if (payment.status === 'CAPTURED') {
      return {
        verified: true,
        orderId: order.id,
        orderNumber: order.orderNumber,
        invoiceNumber: order.invoiceNumber,
      };
    }

    const isValid = this.razorpayService.verifyPaymentSignature({
      razorpayOrderId: dto.razorpayOrderId,
      razorpayPaymentId: dto.razorpayPaymentId,
      razorpaySignature: dto.razorpaySignature,
    });

    if (!isValid) {
      throw new BadRequestException('Invalid Razorpay payment signature');
    }

    let gatewayDetails: Record<string, unknown> = {};
    try {
      gatewayDetails = (await this.razorpayService.fetchPayment(
        dto.razorpayPaymentId,
      )) as unknown as Record<string, unknown>;
    } catch (err) {
      this.logger.warn(`Could not fetch Razorpay payment metadata: ${(err as Error).message}`);
    }

    const captured = await this.capturePaymentAtomic({
      orderId: order.id,
      paymentId: payment.id,
      razorpayPaymentId: dto.razorpayPaymentId,
      razorpaySignature: dto.razorpaySignature,
      gatewayDetails,
      actorId: user.id,
    });

    if (captured.newlyCaptured) {
      await this.emailDispatcher.sendEmail({
        userId: user.id,
        to: user.email,
        type: 'PAYMENT_CONFIRMED',
        subject: `Payment Confirmed — ${captured.order.orderNumber}`,
        text: `Payment for SM Sports order ${captured.order.orderNumber} succeeded. Invoice: ${captured.order.invoiceNumber}.`,
        html: `<p>Hi ${user.firstName},</p><p>Your payment for order <strong>${captured.order.orderNumber}</strong> is confirmed. Your invoice number is <strong>${captured.order.invoiceNumber}</strong>.</p>`,
      });
    }

    return {
      verified: true,
      orderId: captured.order.id,
      orderNumber: captured.order.orderNumber,
      invoiceNumber: captured.order.invoiceNumber,
    };
  }

  async capturePaymentAtomic(params: {
    orderId: string;
    paymentId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
    gatewayDetails?: Record<string, unknown>;
    actorId?: string;
  }) {
    return this.drizzle.db.transaction(async (tx) => {
      // Lock Payment row so verify callback + webhook can never double-deduct stock
      await tx.execute(sql`SELECT id FROM "Payment" WHERE id = ${params.paymentId} FOR UPDATE`);

      const payment = await tx.query.payments.findFirst({
        where: eq(payments.id, params.paymentId),
      });
      const order = await tx.query.orders.findFirst({
        where: eq(orders.id, params.orderId),
      });
      if (!payment || !order) {
        throw new NotFoundException('Payment or Order record not found');
      }

      if (payment.status === 'CAPTURED') {
        return { order, newlyCaptured: false };
      }

      const settings = await tx.query.storeSettings.findFirst({
        where: eq(storeSettings.id, 'default'),
      });
      const invoicePrefix = settings?.invoicePrefix ?? 'SMS-INV';
      const invoiceNumber =
        order.invoiceNumber ??
        `${invoicePrefix}-${new Date().getFullYear()}-${order.orderNumber.split('-').pop() ?? crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const gw = params.gatewayDetails ?? {};
      const card = gw.card as { network?: string; last4?: string } | undefined;

      await tx
        .update(payments)
        .set({
          razorpayPaymentId: params.razorpayPaymentId,
          razorpaySignature: params.razorpaySignature ?? payment.razorpaySignature,
          method: (gw.method as string) ?? payment.method,
          bank: (gw.bank as string) ?? payment.bank,
          wallet: (gw.wallet as string) ?? payment.wallet,
          vpa: (gw.vpa as string) ?? payment.vpa,
          cardNetwork: card?.network ?? payment.cardNetwork,
          cardLast4: card?.last4 ?? payment.cardLast4,
          status: 'CAPTURED',
          capturedAt: new Date(),
          rawPayload: params.gatewayDetails ?? payment.rawPayload ?? null,
        })
        .where(eq(payments.id, payment.id));

      const nextStatus = order.status === 'PENDING' ? 'CONFIRMED' : order.status;
      const [updatedOrder] = await tx
        .update(orders)
        .set({
          paymentStatus: 'PAID',
          status: nextStatus,
          invoiceNumber,
        })
        .where(eq(orders.id, order.id))
        .returning();

      await tx.insert(orderStatusHistory).values({
        orderId: order.id,
        fromStatus: order.status,
        toStatus: nextStatus,
        note: `Razorpay payment ${params.razorpayPaymentId} captured`,
        changedById: params.actorId ?? null,
      });

      const items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, order.id))
        .orderBy(orderItems.variantId);

      for (const item of items) {
        const invRes = await tx.execute(
          sql`SELECT id, "quantityOnHand", "quantityReserved" FROM "Inventory" WHERE "variantId" = ${item.variantId} FOR UPDATE`,
        );
        const inv = invRes.rows[0] as
          | { id: string; quantityOnHand: number; quantityReserved: number }
          | undefined;
        if (!inv) continue;

        const reservedToRelease = Math.min(Number(inv.quantityReserved), item.quantity);
        const nextOnHand = Math.max(0, Number(inv.quantityOnHand) - item.quantity);

        await tx
          .update(inventory)
          .set({
            quantityOnHand: nextOnHand,
            quantityReserved: Number(inv.quantityReserved) - reservedToRelease,
          })
          .where(eq(inventory.id, inv.id));

        await tx.insert(stockMovements).values({
          variantId: item.variantId,
          inventoryId: inv.id,
          type: 'STOCK_OUT',
          quantityDelta: -item.quantity,
          balanceAfter: nextOnHand,
          referenceType: 'ORDER',
          referenceId: order.id,
          reason: `Payment captured for ${order.orderNumber}`,
          performedById: params.actorId ?? null,
        });
      }

      const billingMeta = order.billingSnapshot as { checkoutSource?: string } | null;
      if (billingMeta?.checkoutSource !== 'BUY_NOW') {
        const cart = await tx.query.carts.findFirst({ where: eq(carts.userId, order.userId) });
        if (cart) {
          await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
          await tx.update(carts).set({ couponId: null }).where(eq(carts.id, cart.id));
        }
      }

      return { order: updatedOrder!, newlyCaptured: true };
    });
  }

  async markPaymentFailed(userId: string, dto: PaymentFailedDto) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: and(eq(orders.id, dto.orderId), eq(orders.userId, userId)),
      with: { payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const payment = order.payments.find((p) => p.razorpayOrderId === dto.razorpayOrderId);
    if (!payment || payment.status === 'CAPTURED') return { ok: true };

    await this.drizzle.db.transaction(async (tx) => {
      await tx
        .update(payments)
        .set({
          status: 'FAILED',
          failureCode: dto.code ?? 'CHECKOUT_FAILED',
          failureReason: dto.description ?? 'Payment aborted or declined by bank',
        })
        .where(eq(payments.id, payment.id));

      await tx
        .update(orders)
        .set({ paymentStatus: 'FAILED' })
        .where(eq(orders.id, order.id));
    });

    return { ok: true, status: 'FAILED' };
  }

  async retryOrderPayment(user: AuthUserSummary, orderId: string) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: and(eq(orders.id, orderId), eq(orders.userId, user.id)),
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentStatus === 'PAID') {
      throw new BadRequestException('Order is already paid');
    }
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('Cancelled orders cannot be retried');
    }

    const rzpOrder = await this.razorpayService.createGatewayOrder({
      amountPaise: order.totalPaise,
      receipt: `${order.orderNumber}-R`,
      notes: { orderId: order.id, orderNumber: order.orderNumber },
    });

    await this.drizzle.db.insert(payments).values({
      orderId: order.id,
      gateway: 'RAZORPAY',
      razorpayOrderId: rzpOrder.id,
      amountPaise: order.totalPaise,
      status: 'CREATED',
    });

    return {
      keyId: this.razorpayService.getPublicKeyId(),
      razorpayOrderId: rzpOrder.id,
      amountPaise: order.totalPaise,
      currency: 'INR',
    };
  }

  async handleWebhook(rawBody: Buffer, signature: string, eventIdHeader?: string) {
    if (!signature) {
      throw new UnauthorizedException('Missing X-Razorpay-Signature header');
    }
    const valid = this.razorpayService.verifyWebhookSignature(rawBody, signature);
    if (!valid) {
      throw new UnauthorizedException('Invalid Razorpay webhook signature');
    }

    const payload = JSON.parse(rawBody.toString('utf8')) as {
      event: string;
      payload?: {
        payment?: { entity?: Record<string, unknown> };
        refund?: { entity?: Record<string, unknown> };
      };
    };

    const eventId = eventIdHeader || crypto.createHash('sha256').update(rawBody).digest('hex');

    const paymentEntity = payload.payload?.payment?.entity;
    const refundEntity = payload.payload?.refund?.entity;
    const razorpayOrderId = (paymentEntity?.order_id as string | undefined) ?? null;
    const razorpayPaymentId =
      (paymentEntity?.id as string | undefined) ??
      (refundEntity?.payment_id as string | undefined) ??
      null;

    await this.drizzle.db
      .insert(paymentWebhookEvents)
      .values({
        eventId,
        eventType: payload.event,
        razorpayOrderId,
        razorpayPaymentId,
        payload: payload as Record<string, unknown>,
        signature,
        status: 'RECEIVED',
      })
      .onConflictDoNothing({ target: paymentWebhookEvents.eventId });

    const eventRecord = await this.drizzle.db.query.paymentWebhookEvents.findFirst({
      where: eq(paymentWebhookEvents.eventId, eventId),
    });

    if (eventRecord && eventRecord.status === 'PROCESSED') {
      return { received: true, duplicate: true };
    }

    try {
      if (payload.event === 'payment.captured' || payload.event === 'order.paid') {
        if (razorpayOrderId && razorpayPaymentId) {
          const payment = await this.drizzle.db.query.payments.findFirst({
            where: eq(payments.razorpayOrderId, razorpayOrderId),
          });
          if (payment && payment.status !== 'CAPTURED') {
            const captured = await this.capturePaymentAtomic({
              orderId: payment.orderId,
              paymentId: payment.id,
              razorpayPaymentId,
              gatewayDetails: paymentEntity,
            });
            if (captured.newlyCaptured) {
              const owner = await this.drizzle.db.query.users.findFirst({
                where: eq(users.id, captured.order.userId),
              });
              if (owner) {
                await this.emailDispatcher.sendEmail({
                  userId: owner.id,
                  to: owner.email,
                  type: 'PAYMENT_CONFIRMED',
                  subject: `Payment Confirmed — ${captured.order.orderNumber}`,
                  text: `Payment for order ${captured.order.orderNumber} succeeded via Razorpay webhook.`,
                  html: `<p>Your payment for order <strong>${captured.order.orderNumber}</strong> is confirmed.</p>`,
                });
              }
            }
          }
        }
      } else if (payload.event === 'payment.failed') {
        if (razorpayOrderId) {
          await this.drizzle.db.transaction(async (tx) => {
            const payment = await tx.query.payments.findFirst({
              where: eq(payments.razorpayOrderId, razorpayOrderId),
            });
            if (payment && payment.status !== 'CAPTURED') {
              await tx
                .update(payments)
                .set({
                  status: 'FAILED',
                  razorpayPaymentId: razorpayPaymentId ?? payment.razorpayPaymentId,
                  failureCode: (paymentEntity?.error_code as string) ?? 'GATEWAY_FAILED',
                  failureReason: (paymentEntity?.error_description as string) ?? 'Payment failed',
                  rawPayload: paymentEntity ?? null,
                })
                .where(eq(payments.id, payment.id));

              await tx
                .update(orders)
                .set({ paymentStatus: 'FAILED' })
                .where(eq(orders.id, payment.orderId));
            }
          });
        }
      } else if (payload.event === 'refund.processed' || payload.event === 'refund.created') {
        const rzpRefundId = refundEntity?.id as string | undefined;
        if (rzpRefundId) {
          await this.drizzle.db
            .update(refunds)
            .set({
              status: payload.event === 'refund.processed' ? 'PROCESSED' : 'PENDING',
              processedAt: payload.event === 'refund.processed' ? new Date() : null,
              rawPayload: refundEntity ?? null,
            })
            .where(eq(refunds.razorpayRefundId, rzpRefundId));
        }
      }

      if (eventRecord) {
        await this.drizzle.db
          .update(paymentWebhookEvents)
          .set({ status: 'PROCESSED', processedAt: new Date() })
          .where(eq(paymentWebhookEvents.id, eventRecord.id));
      }
    } catch (err) {
      if (eventRecord) {
        await this.drizzle.db
          .update(paymentWebhookEvents)
          .set({
            status: 'FAILED',
            errorMessage: err instanceof Error ? err.message : 'Webhook processing failed',
          })
          .where(eq(paymentWebhookEvents.id, eventRecord.id));
      }
      throw err;
    }

    return { received: true, processed: true };
  }

  async listPaymentsAdmin(params: { status?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
    const whereClause = params.status
      ? sql`${payments.status}::text = ${params.status}`
      : undefined;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db.query.payments.findMany({
        where: whereClause,
        orderBy: (p) => [desc(p.createdAt)],
        limit,
        offset: (page - 1) * limit,
        with: {
          order: {
            columns: { id: true, orderNumber: true, totalPaise: true },
            with: {
              user: { columns: { email: true, firstName: true, lastName: true } },
            },
          },
        },
      }),
      this.drizzle.db.select({ cnt: count() }).from(payments).where(whereClause),
    ]);

    const total = Number(totalRows[0]?.cnt ?? 0);
    return {
      items,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async reconcilePayment(paymentId: string, actor: AuthUserSummary) {
    const payment = await this.drizzle.db.query.payments.findFirst({
      where: eq(payments.id, paymentId),
    });
    if (!payment || !payment.razorpayPaymentId) {
      throw new BadRequestException('Payment has no Razorpay payment ID to reconcile');
    }

    const remote = (await this.razorpayService.fetchPayment(
      payment.razorpayPaymentId,
    )) as unknown as Record<string, unknown>;

    if (remote.status === 'captured' && payment.status !== 'CAPTURED') {
      await this.capturePaymentAtomic({
        orderId: payment.orderId,
        paymentId: payment.id,
        razorpayPaymentId: payment.razorpayPaymentId,
        gatewayDetails: remote,
        actorId: actor.id,
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'RECONCILE_PAYMENT',
      entityType: 'Payment',
      entityId: paymentId,
      afterData: { remoteStatus: remote.status },
    });

    return { reconciled: true, remoteStatus: remote.status };
  }
}

@ApiTags('Payments & Razorpay')
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @ApiBearerAuth()
  @Post('payments/razorpay/verify')
  verifyCheckoutPayment(
    @CurrentUser() user: AuthUserSummary,
    @Body() dto: VerifyPaymentDto,
  ) {
    return this.paymentsService.verifyCheckoutPayment(user, dto);
  }

  @ApiBearerAuth()
  @Post('payments/razorpay/failed')
  markPaymentFailed(
    @CurrentUser('id') userId: string,
    @Body() dto: PaymentFailedDto,
  ) {
    return this.paymentsService.markPaymentFailed(userId, dto);
  }

  @ApiBearerAuth()
  @Post('payments/orders/:orderId/retry')
  retryOrderPayment(
    @CurrentUser() user: AuthUserSummary,
    @Param('orderId') orderId: string,
  ) {
    return this.paymentsService.retryOrderPayment(user, orderId);
  }

  @Public()
  @Post('payments/razorpay/webhook')
  handleWebhook(
    @Req() req: FastifyRequest & { rawBody?: Buffer },
    @Headers('x-razorpay-signature') signature = '',
    @Headers('x-razorpay-event-id') eventId?: string,
  ) {
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    return this.paymentsService.handleWebhook(raw, signature, eventId);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.ORDERS_READ)
  @Get('admin/payments')
  listPaymentsAdmin(
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.paymentsService.listPaymentsAdmin({ status, page, limit });
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.REFUNDS_PROCESS)
  @Post('admin/payments/:id/reconcile')
  reconcilePayment(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.paymentsService.reconcilePayment(id, actor);
  }
}

@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
