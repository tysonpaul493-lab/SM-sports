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
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';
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
    private readonly prisma: PrismaService,
    private readonly razorpayService: RazorpayService,
    private readonly queueService: QueueService,
    private readonly auditService: AuditService,
  ) {}

  listAdmin() {
    return this.prisma.refund.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            totalPaise: true,
            user: { select: { email: true, firstName: true, lastName: true } },
          },
        },
        processedBy: { select: { email: true, firstName: true, lastName: true } },
      },
    });
  }

  listMyRefunds(userId: string) {
    return this.prisma.refund.findMany({
      where: { order: { userId } },
      orderBy: { createdAt: 'desc' },
      include: { order: { select: { orderNumber: true, totalPaise: true } } },
    });
  }

  async createRefund(dto: CreateRefundDto, actor: AuthUserSummary) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: {
        user: true,
        payments: { where: { status: 'CAPTURED' }, take: 1 },
        refunds: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    const capturedPayment = order.payments[0];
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

    const refund = await this.prisma.$transaction(async (tx) => {
      const created = await tx.refund.create({
        data: {
          orderId: order.id,
          paymentId: capturedPayment.id,
          returnRequestId: dto.returnRequestId,
          razorpayRefundId: rzpRefund.id,
          amountPaise: dto.amountPaise,
          reason: dto.reason,
          status: rzpRefund.status === 'processed' ? 'PROCESSED' : 'PENDING',
          processedById: actor.id,
          processedAt: rzpRefund.status === 'processed' ? new Date() : null,
          rawPayload: rzpRefund as unknown as object,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          status: isFullRefund ? 'REFUNDED' : order.status,
        },
      });

      await tx.payment.update({
        where: { id: capturedPayment.id },
        data: {
          status: isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        },
      });

      if (dto.returnRequestId) {
        await tx.returnRequest.update({
          where: { id: dto.returnRequestId },
          data: { status: 'REFUNDED', refundAmountPaise: dto.amountPaise },
        });
      }

      return created;
    });

    await this.queueService.enqueueNotification({
      kind: 'EMAIL',
      to: order.user.email,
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
