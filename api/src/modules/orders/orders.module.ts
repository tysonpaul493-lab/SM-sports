import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import PDFDocument from 'pdfkit';
import {
  formatInr,
  ORDER_STATUS_TRANSITIONS,
  PERMISSION_SLUGS,
  type AuthUserSummary,
} from '@sm-sports/shared';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';
import { AuditService } from '../audit/audit.module';

class UpdateOrderStatusDto {
  @IsEnum([
    'CONFIRMED',
    'PROCESSING',
    'PACKED',
    'SHIPPED',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
  ])
  status!:
    | 'CONFIRMED'
    | 'PROCESSING'
    | 'PACKED'
    | 'SHIPPED'
    | 'OUT_FOR_DELIVERY'
    | 'DELIVERED'
    | 'CANCELLED';

  @IsOptional()
  @IsString()
  note?: string;
}

class UpdateTrackingDto {
  @IsString()
  awbCode!: string;

  @IsString()
  courierName!: string;

  @IsOptional()
  @IsString()
  trackingUrl?: string;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
    private readonly auditService: AuditService,
  ) {}

  async listMyOrders(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        items: true,
        payments: true,
        shipment: true,
        refunds: true,
      },
    });
  }

  async getMyOrderByNumber(userId: string, orderNumber: string) {
    const order = await this.prisma.order.findFirst({
      where: { orderNumber, userId },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        payments: true,
        shipment: true,
        refunds: true,
        returnRequests: { include: { items: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async cancelOrderCustomer(user: AuthUserSummary, orderId: string, reason = 'Cancelled by customer') {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId: user.id },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.status)) {
      throw new BadRequestException(`Orders in status ${order.status} cannot be cancelled`);
    }

    return this.cancelOrderInternal(order.id, reason, user.id);
  }

  private async cancelOrderInternal(orderId: string, reason: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { items: true },
      });

      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: reason,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: 'CANCELLED',
          note: reason,
          changedById: actorId,
        },
      });

      // Restock or release reserved inventory
      for (const item of order.items) {
        const inv = await tx.inventory.findUnique({ where: { variantId: item.variantId } });
        if (!inv) continue;

        if (order.paymentStatus === 'PAID' || order.paymentMethod === 'COD') {
          const nextOnHand = inv.quantityOnHand + item.quantity;
          await tx.inventory.update({
            where: { id: inv.id },
            data: { quantityOnHand: nextOnHand },
          });
          await tx.stockMovement.create({
            data: {
              variantId: item.variantId,
              inventoryId: inv.id,
              type: 'RETURNED',
              quantityDelta: item.quantity,
              balanceAfter: nextOnHand,
              referenceType: 'ORDER_CANCEL',
              referenceId: order.id,
              reason: `Order cancelled: ${order.orderNumber}`,
              performedById: actorId,
            },
          });
        } else {
          const release = Math.min(inv.quantityReserved, item.quantity);
          if (release > 0) {
            await tx.inventory.update({
              where: { id: inv.id },
              data: { quantityReserved: { decrement: release } },
            });
            await tx.stockMovement.create({
              data: {
                variantId: item.variantId,
                inventoryId: inv.id,
                type: 'RELEASE',
                quantityDelta: 0,
                balanceAfter: inv.quantityOnHand,
                referenceType: 'ORDER_CANCEL',
                referenceId: order.id,
                reason: `Released reservation for cancelled order ${order.orderNumber}`,
                performedById: actorId,
              },
            });
          }
        }
      }

      return updated;
    });
  }

  async listAdminOrders(params: {
    status?: string;
    paymentStatus?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const where: Record<string, unknown> = {};
    if (params.status) where.status = params.status;
    if (params.paymentStatus) where.paymentStatus = params.paymentStatus;
    if (params.search) {
      where.OR = [
        { orderNumber: { contains: params.search, mode: 'insensitive' } },
        { invoiceNumber: { contains: params.search, mode: 'insensitive' } },
        { user: { email: { contains: params.search, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
          items: true,
          shipment: true,
          payments: true,
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getAdminOrderById(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true, phone: true } },
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        payments: true,
        refunds: true,
        shipment: true,
        returnRequests: { include: { items: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async updateStatusAdmin(
    orderId: string,
    dto: UpdateOrderStatusDto,
    actor: AuthUserSummary,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { user: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    if (dto.status === 'CANCELLED') {
      const cancelled = await this.cancelOrderInternal(
        orderId,
        dto.note ?? 'Cancelled by admin',
        actor.id,
      );
      await this.auditService.log({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'CANCEL_ORDER',
        entityType: 'Order',
        entityId: orderId,
        afterData: dto,
      });
      return cancelled;
    }

    const allowed = ORDER_STATUS_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid status transition from ${order.status} to ${dto.status}`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: dto.status,
          deliveredAt: dto.status === 'DELIVERED' ? new Date() : order.deliveredAt,
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: dto.status,
          note: dto.note ?? `Order status updated to ${dto.status}`,
          changedById: actor.id,
        },
      });
      return nextOrder;
    });

    await this.queueService.enqueueNotification({
      kind: 'EMAIL',
      to: order.user.email,
      subject: `Order Update (${order.orderNumber}) — ${dto.status}`,
      text: `Your order ${order.orderNumber} status is now ${dto.status}.`,
      html: `<p>Your SM Sports order <strong>${order.orderNumber}</strong> is now <strong>${dto.status}</strong>.</p>`,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `ORDER_STATUS_${dto.status}`,
      entityType: 'Order',
      entityId: orderId,
    });

    return updated;
  }

  async updateTrackingAdmin(orderId: string, dto: UpdateTrackingDto) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    return this.prisma.shipment.upsert({
      where: { orderId },
      update: {
        provider: 'MANUAL',
        awbCode: dto.awbCode,
        courierName: dto.courierName,
        trackingUrl:
          dto.trackingUrl ?? `https://shiprocket.co/tracking/${dto.awbCode}`,
        status: 'IN_TRANSIT',
        shippedAt: new Date(),
      },
      create: {
        orderId,
        provider: 'MANUAL',
        awbCode: dto.awbCode,
        courierName: dto.courierName,
        trackingUrl:
          dto.trackingUrl ?? `https://shiprocket.co/tracking/${dto.awbCode}`,
        status: 'IN_TRANSIT',
        shippedAt: new Date(),
      },
    });
  }

  async generateGstInvoicePdf(
    orderIdOrNumber: string,
    requestingUser: AuthUserSummary,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const isStaff = requestingUser.role !== 'CUSTOMER';
    const order = await this.prisma.order.findFirst({
      where: {
        OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
      },
      include: { items: true, user: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!isStaff && order.userId !== requestingUser.id) {
      throw new NotFoundException('Order not found');
    }

    const settings = await this.prisma.storeSettings.findUnique({
      where: { id: 'default' },
    });
    const isProd = process.env.NODE_ENV === 'production';
    const legalName = settings?.legalName?.trim() || (!isProd ? 'SM Sports Retail Pvt. Ltd.' : '');
    const gstin = settings?.gstin?.trim() || (!isProd ? '27AABCS1429B1Z5' : '');
    const pan = settings?.pan?.trim() || (!isProd ? 'AABCS1429B' : '');
    if (!legalName || !gstin) {
      throw new BadRequestException(
        'Configure seller legal business name and GSTIN in Admin Settings before generating GST invoices.',
      );
    }

    const addr = order.addressSnapshot as {
      recipientName?: string;
      line1?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      phone?: string;
      gstin?: string;
    };

    const doc = new PDFDocument({ size: 'A4', margin: 45 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));

    const pdfPromise = new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });

    doc.fontSize(18).fillColor('#142E24').text(legalName);
    doc.fontSize(9).fillColor('#444444');
    if (settings?.addressLine1) doc.text(settings.addressLine1);
    if (settings?.city || settings?.state || settings?.postalCode) {
      doc.text(`${settings?.city ?? ''}, ${settings?.state ?? ''} - ${settings?.postalCode ?? ''}`);
    }
    doc.text(`GSTIN: ${gstin}${pan ? ` | PAN: ${pan}` : ''}`);
    doc.moveDown();

    doc.fontSize(14).fillColor('#111815').text('TAX INVOICE', { align: 'right' });
    doc.fontSize(9).fillColor('#333333');
    doc.text(`Invoice No: ${order.invoiceNumber ?? order.orderNumber}`, { align: 'right' });
    doc.text(`Order No: ${order.orderNumber}`, { align: 'right' });
    doc.text(`Date: ${order.createdAt.toISOString().slice(0, 10)}`, { align: 'right' });
    doc.moveDown();

    doc.fontSize(10).fillColor('#142E24').text('Billed & Shipped To:');
    doc.fontSize(9).fillColor('#222222');
    doc.text(addr.recipientName ?? `${order.user.firstName} ${order.user.lastName}`);
    doc.text(addr.line1 ?? '');
    doc.text(`${addr.city ?? ''}, ${addr.state ?? ''} - ${addr.postalCode ?? ''}`);
    doc.text(`Phone: ${addr.phone ?? order.user.phone ?? 'N/A'}`);
    if (addr.gstin) doc.text(`Customer GSTIN: ${addr.gstin}`);
    doc.moveDown();

    // Table Header
    const startY = doc.y;
    doc.fontSize(9).fillColor('#142E24');
    doc.text('Item / SKU', 45, startY, { width: 210 });
    doc.text('HSN', 260, startY, { width: 55 });
    doc.text('Qty', 320, startY, { width: 35 });
    doc.text('Taxable', 360, startY, { width: 65, align: 'right' });
    doc.text('GST', 430, startY, { width: 55, align: 'right' });
    doc.text('Total', 490, startY, { width: 60, align: 'right' });
    doc.moveTo(45, startY + 14).lineTo(550, startY + 14).stroke('#CCCCCC');

    let y = startY + 22;
    for (const item of order.items) {
      const taxablePaise = item.totalPaise - item.taxPaise;
      doc.fillColor('#111815').fontSize(8.5);
      doc.text(`${item.productName} (${item.sku})`, 45, y, { width: 210 });
      doc.text(item.hsnCode, 260, y, { width: 55 });
      doc.text(String(item.quantity), 320, y, { width: 35 });
      doc.text(formatInr(taxablePaise, { showDecimals: true }), 360, y, { width: 65, align: 'right' });
      doc.text(formatInr(item.taxPaise, { showDecimals: true }), 430, y, { width: 55, align: 'right' });
      doc.text(formatInr(item.totalPaise, { showDecimals: true }), 490, y, { width: 60, align: 'right' });
      y += 26;
    }

    doc.moveTo(45, y + 4).lineTo(550, y + 4).stroke('#CCCCCC');
    y += 14;
    doc.fontSize(9.5).fillColor('#222222');
    doc.text(`Subtotal: ${formatInr(order.subtotalPaise, { showDecimals: true })}`, 350, y, { width: 200, align: 'right' });
    y += 15;
    if (order.discountPaise > 0) {
      doc.text(`Discount: -${formatInr(order.discountPaise, { showDecimals: true })}`, 350, y, { width: 200, align: 'right' });
      y += 15;
    }
    doc.text(`Shipping: ${formatInr(order.shippingPaise, { showDecimals: true })}`, 350, y, { width: 200, align: 'right' });
    y += 15;
    if (order.igstPaise > 0) {
      doc.text(`IGST: ${formatInr(order.igstPaise, { showDecimals: true })}`, 350, y, { width: 200, align: 'right' });
      y += 15;
    } else {
      doc.text(`CGST: ${formatInr(order.cgstPaise, { showDecimals: true })}`, 350, y, { width: 200, align: 'right' });
      y += 15;
      doc.text(`SGST: ${formatInr(order.sgstPaise, { showDecimals: true })}`, 350, y, { width: 200, align: 'right' });
      y += 15;
    }
    doc.fontSize(11).fillColor('#142E24').text(`Grand Total: ${formatInr(order.totalPaise, { showDecimals: true })}`, 350, y + 4, { width: 200, align: 'right' });

    doc.end();
    const buffer = await pdfPromise;
    return {
      filename: `${order.invoiceNumber ?? order.orderNumber}.pdf`,
      buffer,
    };
  }
}

@ApiTags('Orders')
@ApiBearerAuth()
@Controller()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('orders/my')
  listMyOrders(@CurrentUser('id') userId: string) {
    return this.ordersService.listMyOrders(userId);
  }

  @Get('orders/my/:orderNumber')
  getMyOrderByNumber(
    @CurrentUser('id') userId: string,
    @Param('orderNumber') orderNumber: string,
  ) {
    return this.ordersService.getMyOrderByNumber(userId, orderNumber);
  }

  @Post('orders/my/:id/cancel')
  cancelOrderCustomer(
    @CurrentUser() user: AuthUserSummary,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.ordersService.cancelOrderCustomer(user, id, body?.reason);
  }

  @Get('orders/:idOrNumber/invoice')
  async downloadInvoice(
    @Param('idOrNumber') idOrNumber: string,
    @CurrentUser() user: AuthUserSummary,
    @Res() reply: FastifyReply,
  ) {
    const { filename, buffer } = await this.ordersService.generateGstInvoicePdf(
      idOrNumber,
      user,
    );
    void reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send(buffer);
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.ORDERS_READ)
  @Get('admin/orders')
  listAdminOrders(
    @Query('status') status?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.ordersService.listAdminOrders({
      status,
      paymentStatus,
      search,
      page,
      limit,
    });
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.ORDERS_READ)
  @Get('admin/orders/:id')
  getAdminOrderById(@Param('id') id: string) {
    return this.ordersService.getAdminOrderById(id);
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.ORDERS_WRITE)
  @Patch('admin/orders/:id/status')
  updateStatusAdmin(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.ordersService.updateStatusAdmin(id, dto, actor);
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.ORDERS_WRITE)
  @Patch('admin/orders/:id/tracking')
  updateTrackingAdmin(@Param('id') id: string, @Body() dto: UpdateTrackingDto) {
    return this.ordersService.updateTrackingAdmin(id, dto);
  }
}

@Module({
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
