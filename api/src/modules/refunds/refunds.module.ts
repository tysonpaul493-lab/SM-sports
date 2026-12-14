import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  desc,
  eq,
  inArray,
  orders,
  payments,
  refunds,
  returnRequests,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';
import { AuditService } from '../audit/audit.module';
import { RazorpayService } from '../razorpay/razorpay.module';

class CreateRefundDto {
  @IsString()
  orderId!: string;

  @IsInt()
  @Min(100)
  amountPaise!: number;

  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  returnRequestId?: string;
}

@Injectable()
export class RefundsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly razorpayService: RazorpayService,
    private readonly emailDispatcher: EmailDispatcherService,
    private readonly auditService: AuditService,
  ) {}

  listAdmin() {
    return this.drizzle.db.query.refunds.findMany({
      orderBy: (r) => [desc(r.createdAt)],
      with: {
        order: {
          columns: { id: true, orderNumber: true, totalPaise: true },
          with: {
            user: { columns: { email: true, firstName: true, lastName: true } },
          },
        },
        processedBy: {
          columns: { email: true, firstName: true, lastName: true },
        },
      },
    });
  }

  async listMyRefunds(userId: string) {
    const userOrders = await this.drizzle.db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.userId, userId));
    const orderIds = userOrders.map((o) => o.id);
    if (orderIds.length === 0) return [];

    return this.drizzle.db.query.refunds.findMany({
      where: inArray(refunds.orderId, orderIds),
      orderBy: (r) => [desc(r.createdAt)],
      with: {
        order: { columns: { orderNumber: true, totalPaise: true } },
      },
    });
  }

  async createRefund(dto: CreateRefundDto, actor: AuthUserSummary) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: eq(orders.id, dto.orderId),
      with: {
        user: true,
        payments: true,
        refunds: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    const capturedPayment = order.payments.find(
      (p) => p.status === 'CAPTURED' || p.status === 'PARTIALLY_REFUNDED',
    );
    if (!capturedPayment || !capturedPayment.razorpayPaymentId) {
      throw new BadRequestException('No captured Razorpay payment found for this order');
    }

    const alreadyRefunded = order.refunds
      .filter((r) => r.status !== 'FAILED')
      .reduce((sum, r) => sum + r.amountPaise, 0);

    if (alreadyRefunded + dto.amountPaise > order.totalPaise) {
      throw new BadRequestException(
        `Refund exceeds refundable balance of ₹${Math.round((order.totalPaise - alreadyRefunded) / 100)}`,
      );
    }

    const rzpRefund = await this.razorpayService.createRefund({
      razorpayPaymentId: capturedPayment.razorpayPaymentId,
      amountPaise: dto.amountPaise,
      notes: { orderId: order.id, reason: dto.reason },
    });

    const isFullRefund = alreadyRefunded + dto.amountPaise >= order.totalPaise;

    const refund = await this.drizzle.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(refunds)
        .values({
          orderId: order.id,
          paymentId: capturedPayment.id,
          returnRequestId: dto.returnRequestId ?? null,
          razorpayRefundId: rzpRefund.id,
          amountPaise: dto.amountPaise,
          reason: dto.reason,
          status: rzpRefund.status === 'processed' ? 'PROCESSED' : 'PENDING',
          processedById: actor.id,
          processedAt: rzpRefund.status === 'processed' ? new Date() : null,
          rawPayload: rzpRefund as unknown as Record<string, unknown>,
        })
        .returning();

      await tx
        .update(orders)
        .set({
          paymentStatus: isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          status: isFullRefund ? 'REFUNDED' : order.status,
        })
        .where(eq(orders.id, order.id));

      await tx
        .update(payments)
        .set({
          status: isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        })
        .where(eq(payments.id, capturedPayment.id));

      if (dto.returnRequestId) {
        await tx
          .update(returnRequests)
          .set({ status: 'REFUNDED', refundAmountPaise: dto.amountPaise })
          .where(eq(returnRequests.id, dto.returnRequestId));
      }

      return created!;
    });

    await this.emailDispatcher.sendEmail({
      userId: order.userId,
      to: order.user.email,
      type: 'REFUND_INITIATED',
      subject: `Refund Initiated — ${order.orderNumber}`,
      text: `A refund of ₹${(dto.amountPaise / 100).toFixed(2)} has been initiated for order ${order.orderNumber}.`,
      html: `<p>Your refund of <strong>₹${(dto.amountPaise / 100).toFixed(2)}</strong> for order <strong>${order.orderNumber}</strong> has been processed via Razorpay.</p>`,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'PROCESS_REFUND',
      entityType: 'Refund',
      entityId: refund.id,
      afterData: { orderId: order.id, amountPaise: dto.amountPaise },
    });

    return refund;
  }
}

@ApiTags('Refunds')
@ApiBearerAuth()
@Controller()
export class RefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Get('refunds/my')
  listMyRefunds(@CurrentUser('id') userId: string) {
    return this.refundsService.listMyRefunds(userId);
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.ORDERS_READ)
  @Get('admin/refunds')
  listAdmin() {
    return this.refundsService.listAdmin();
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.REFUNDS_PROCESS)
  @Post('admin/refunds')
  createRefund(@Body() dto: CreateRefundDto, @CurrentUser() actor: AuthUserSummary) {
    return this.refundsService.createRefund(dto, actor);
  }
}

@Module({
  controllers: [RefundsController],
  providers: [RefundsService],
  exports: [RefundsService],
})
export class RefundsModule {}
