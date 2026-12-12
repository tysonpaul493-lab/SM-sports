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
import type { FastifyRequest } from 'fastify';
import { IsOptional, IsString } from 'class-validator';
import crypto from 'node:crypto';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';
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
    private readonly prisma: PrismaService,
    private readonly razorpayService: RazorpayService,
    private readonly queueService: QueueService,
    private readonly auditService: AuditService,
  ) {}

  async verifyCheckoutPayment(user: AuthUserSummary, dto: VerifyPaymentDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, userId: user.id },
      include: { items: true, payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const payment = order.payments.find(
      (p) => p.razorpayOrderId === dto.razorpayOrderId,
    );
    if (!payment) throw new NotFoundException('Payment order record not found');

    if (payment.status === 'CAPTURED') {
      return { verified: true, orderId: order.id, orderNumber: order.orderNumber };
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

    await this.queueService.enqueueNotification({
      kind: 'EMAIL',
      to: user.email,
      subject: `Payment Confirmed — ${captured.orderNumber}`,
      text: `Payment for SM Sports order ${captured.orderNumber} succeeded.`,
      html: `<p>Hi ${user.firstName},</p><p>Your payment for order <strong>${captured.orderNumber}</strong> is confirmed. Your invoice number is <strong>${captured.invoiceNumber}</strong>.</p>`,
    });

    return {
      verified: true,
      orderId: captured.id,
      orderNumber: captured.orderNumber,
      invoiceNumber: captured.invoiceNumber,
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
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUniqueOrThrow({
        where: { id: params.paymentId },
      });
      const order = await tx.order.findUniqueOrThrow({
        where: { id: params.orderId },
        include: { items: true },
      });

      if (payment.status === 'CAPTURED') {
        return order;
      }

      const settings = await tx.storeSettings.findUnique({ where: { id: 'default' } });
      const invoicePrefix = settings?.invoicePrefix ?? 'SMS-INV';
      const invoiceNumber =
        order.invoiceNumber ??
        `${invoicePrefix}-${new Date().getFullYear()}-${order.orderNumber.slice(-6)}`;

      const gw = params.gatewayDetails ?? {};
      const card = gw.card as { network?: string; last4?: string } | undefined;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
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
          rawPayload: params.gatewayDetails
            ? (params.gatewayDetails as object)
            : (payment.rawPayload as object | undefined),
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: 'PAID',
          status: order.status === 'PENDING' ? 'CONFIRMED' : order.status,
          invoiceNumber,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: updatedOrder.status,
          note: `Razorpay payment ${params.razorpayPaymentId} captured`,
          changedById: params.actorId ?? null,
        },
      });

      // Commit reserved stock into actual stock deduction
      for (const item of order.items) {
        const inv = await tx.inventory.findUnique({
          where: { variantId: item.variantId },
        });
        if (!inv) continue;

        const reservedToRelease = Math.min(inv.quantityReserved, item.quantity);
        const nextOnHand = Math.max(0, inv.quantityOnHand - item.quantity);
        await tx.inventory.update({
          where: { id: inv.id },
          data: {
            quantityOnHand: nextOnHand,
            quantityReserved: { decrement: reservedToRelease },
          },
        });
        await tx.stockMovement.create({
          data: {
            variantId: item.variantId,
            inventoryId: inv.id,
            type: 'STOCK_OUT',
            quantityDelta: -item.quantity,
            balanceAfter: nextOnHand,
            referenceType: 'ORDER',
            referenceId: order.id,
            reason: `Payment captured for ${order.orderNumber}`,
            performedById: params.actorId ?? null,
          },
        });
      }

      // Clear customer cart if items match
      const cart = await tx.cart.findUnique({ where: { userId: order.userId } });
      if (cart) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        await tx.cart.update({ where: { id: cart.id }, data: { couponId: null } });
      }

      return updatedOrder;
    });
  }

  async markPaymentFailed(userId: string, dto: PaymentFailedDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, userId },
      include: { items: true, payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const payment = order.payments.find(
      (p) => p.razorpayOrderId === dto.razorpayOrderId,
    );
    if (!payment || payment.status === 'CAPTURED') return { ok: true };

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'FAILED',
          failureCode: dto.code ?? 'CHECKOUT_FAILED',
          failureReason: dto.description ?? 'Payment aborted or declined by bank',
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'FAILED' },
      });
    });

    return { ok: true, status: 'FAILED' };
  }

  async retryOrderPayment(user: AuthUserSummary, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId: user.id },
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

    await this.prisma.payment.create({
      data: {
        orderId: order.id,
        gateway: 'RAZORPAY',
        razorpayOrderId: rzpOrder.id,
        amountPaise: order.totalPaise,
        status: 'CREATED',
      },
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

    const eventId =
      eventIdHeader ||
      crypto.createHash('sha256').update(rawBody).digest('hex');

    const existingEvent = await this.prisma.paymentWebhookEvent.findUnique({
      where: { eventId },
    });
    if (existingEvent && existingEvent.status === 'PROCESSED') {
      return { received: true, duplicate: true };
    }

    const paymentEntity = payload.payload?.payment?.entity;
    const refundEntity = payload.payload?.refund?.entity;
    const razorpayOrderId = (paymentEntity?.order_id as string | undefined) ?? null;
    const razorpayPaymentId =
      (paymentEntity?.id as string | undefined) ??
      (refundEntity?.payment_id as string | undefined) ??
      null;

    const eventRecord = existingEvent
      ? existingEvent
      : await this.prisma.paymentWebhookEvent.create({
          data: {
            eventId,
            eventType: payload.event,
            razorpayOrderId,
            razorpayPaymentId,
            payload: payload as object,
            signature,
            status: 'RECEIVED',
          },
        });

    try {
      if (payload.event === 'payment.captured' || payload.event === 'order.paid') {
        if (razorpayOrderId && razorpayPaymentId) {
          const payment = await this.prisma.payment.findUnique({
            where: { razorpayOrderId },
          });
          if (payment && payment.status !== 'CAPTURED') {
            await this.capturePaymentAtomic({
              orderId: payment.orderId,
              paymentId: payment.id,
              razorpayPaymentId,
              gatewayDetails: paymentEntity,
            });
          }
        }
      } else if (payload.event === 'payment.failed') {
        if (razorpayOrderId) {
          await this.prisma.$transaction(async (tx) => {
            const payment = await tx.payment.findUnique({ where: { razorpayOrderId } });
            if (payment && payment.status !== 'CAPTURED') {
              await tx.payment.update({
                where: { id: payment.id },
                data: {
                  status: 'FAILED',
                  razorpayPaymentId: razorpayPaymentId ?? payment.razorpayPaymentId,
                  failureCode: (paymentEntity?.error_code as string) ?? 'GATEWAY_FAILED',
                  failureReason:
                    (paymentEntity?.error_description as string) ?? 'Payment failed',
                  rawPayload: paymentEntity as object,
                },
              });
              await tx.order.update({
                where: { id: payment.orderId },
                data: { paymentStatus: 'FAILED' },
              });
            }
          });
        }
      } else if (
        payload.event === 'refund.processed' ||
        payload.event === 'refund.created'
      ) {
        const rzpRefundId = refundEntity?.id as string | undefined;
        if (rzpRefundId) {
          await this.prisma.refund.updateMany({
            where: { razorpayRefundId: rzpRefundId },
            data: {
              status: payload.event === 'refund.processed' ? 'PROCESSED' : 'PENDING',
              processedAt: payload.event === 'refund.processed' ? new Date() : undefined,
              rawPayload: refundEntity as object,
            },
          });
        }
      }

      await this.prisma.paymentWebhookEvent.update({
        where: { id: eventRecord.id },
        data: { status: 'PROCESSED', processedAt: new Date() },
      });
    } catch (err) {
      await this.prisma.paymentWebhookEvent.update({
        where: { id: eventRecord.id },
        data: { status: 'FAILED', errorMessage: (err as Error).message },
      });
      throw err;
    }

    return { received: true, processed: true };
  }

  async listPaymentsAdmin(params: { status?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
    const where: Record<string, unknown> = {};
    if (params.status) where.status = params.status;

    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              totalPaise: true,
              user: { select: { email: true, firstName: true, lastName: true } },
            },
          },
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async reconcilePayment(paymentId: string, actor: AuthUserSummary) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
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
