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
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  inventory,
  or,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  shipments,
  sql,
  stockMovements,
  storeSettings,
  users,
  type SQL,
} from '@sm-sports/database';
import {
  formatInr,
  ORDER_STATUS_TRANSITIONS,
  PERMISSION_SLUGS,
  type AuthUserSummary,
} from '@sm-sports/shared';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import type { FastifyReply } from 'fastify';
import PDFDocument from 'pdfkit';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';
import { AuditService } from '../audit/audit.module';
import { RazorpayService } from '../razorpay/razorpay.module';
import { RefundsModule, RefundsService } from '../refunds/refunds.module';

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
    private readonly drizzle: DrizzleService,
    private readonly emailDispatcher: EmailDispatcherService,
    private readonly auditService: AuditService,
    private readonly razorpayService: RazorpayService,
    private readonly refundsService: RefundsService,
  ) {}

  listMyOrders(userId: string) {
    return this.drizzle.db.query.orders.findMany({
      where: eq(orders.userId, userId),
      orderBy: (o) => [desc(o.createdAt)],
      with: {
        items: true,
        payments: true,
        shipment: true,
        refunds: true,
      },
    });
  }

  async getMyOrderByNumber(userId: string, orderNumber: string) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: and(eq(orders.orderNumber, orderNumber), eq(orders.userId, userId)),
      with: {
        items: true,
        statusHistory: { orderBy: (h) => [asc(h.createdAt)] },
        payments: true,
        shipment: true,
        refunds: true,
        returns: { with: { items: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return {
      ...order,
      returnRequests: order.returns,
    };
  }

  async cancelOrderCustomer(
    user: AuthUserSummary,
    orderId: string,
    reason = 'Cancelled by customer',
  ) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: and(eq(orders.id, orderId), eq(orders.userId, user.id)),
      with: { items: true, payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const allowed = ORDER_STATUS_TRANSITIONS[order.status] ?? [];
    if (!['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.status) || !allowed.includes('CANCELLED')) {
      throw new BadRequestException(`Orders in status ${order.status} cannot be cancelled`);
    }

    return this.cancelOrderAndNotify(order.id, reason, user, 'CUSTOMER');
  }

  private async cancelOrderAndNotify(
    orderId: string,
    reason: string,
    actor: AuthUserSummary,
    source: 'CUSTOMER' | 'ADMIN',
  ) {
    const { cancelled, userEmail } = await this.drizzle.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`);
      const order = await tx.query.orders.findFirst({
        where: eq(orders.id, orderId),
        with: { items: true, user: true },
      });
      if (!order) throw new NotFoundException('Order not found');

      const allowed = ORDER_STATUS_TRANSITIONS[order.status] ?? [];
      if (!allowed.includes('CANCELLED')) {
        throw new BadRequestException(`Orders in status ${order.status} cannot be cancelled`);
      }

      const [updated] = await tx
        .update(orders)
        .set({
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: reason,
        })
        .where(eq(orders.id, orderId))
        .returning();

      await tx.insert(orderStatusHistory).values({
        orderId,
        fromStatus: order.status,
        toStatus: 'CANCELLED',
        note: reason,
        changedById: actor.id,
      });

      for (const item of order.items) {
        const invRes = await tx.execute(
          sql`SELECT id, "quantityOnHand", "quantityReserved" FROM "Inventory" WHERE "variantId" = ${item.variantId} FOR UPDATE`,
        );
        const inv = invRes.rows[0] as
          | { id: string; quantityOnHand: number; quantityReserved: number }
          | undefined;
        if (!inv) continue;

        if (order.paymentStatus === 'PAID' || order.paymentMethod === 'COD') {
          const nextOnHand = Number(inv.quantityOnHand) + item.quantity;
          await tx
            .update(inventory)
            .set({ quantityOnHand: nextOnHand })
            .where(eq(inventory.id, inv.id));

          await tx.insert(stockMovements).values({
            variantId: item.variantId,
            inventoryId: inv.id,
            type: 'RETURNED',
            quantityDelta: item.quantity,
            balanceAfter: nextOnHand,
            referenceType: 'ORDER_CANCEL',
            referenceId: order.id,
            reason: `Order cancelled (${source}): ${order.orderNumber}`,
            performedById: actor.id,
          });
        } else {
          const release = Math.min(Number(inv.quantityReserved), item.quantity);
          if (release > 0) {
            await tx
              .update(inventory)
              .set({ quantityReserved: Number(inv.quantityReserved) - release })
              .where(eq(inventory.id, inv.id));

            await tx.insert(stockMovements).values({
              variantId: item.variantId,
              inventoryId: inv.id,
              type: 'RELEASE',
              quantityDelta: 0,
              balanceAfter: Number(inv.quantityOnHand),
              referenceType: 'ORDER_CANCEL',
              referenceId: order.id,
              reason: `Released reservation for cancelled order ${order.orderNumber}`,
              performedById: actor.id,
            });
          }
        }
      }

      return { cancelled: updated!, userEmail: order.user.email, orderUserId: order.userId };
    });

    // If order had already been paid via Razorpay and gateway is configured, initiate automatic refund
    if (
      cancelled.paymentStatus === 'PAID' &&
      cancelled.paymentMethod !== 'COD' &&
      this.razorpayService.isConfigured()
    ) {
      const capturedPayment = await this.drizzle.db.query.payments.findFirst({
        where: and(eq(payments.orderId, cancelled.id), eq(payments.status, 'CAPTURED')),
      });
      if (capturedPayment?.razorpayPaymentId) {
        try {
          await this.refundsService.createRefund(
            {
              orderId: cancelled.id,
              amountPaise: cancelled.totalPaise,
              reason: `Automatic refund for cancelled order: ${reason}`,
            },
            actor,
          );
        } catch {
          // Leave refund for admin manual trigger if Razorpay returns transient error; do not roll back cancellation
        }
      }
    }

    await this.emailDispatcher.sendEmail({
      userId: cancelled.userId,
      to: userEmail,
      type: 'ORDER_CANCELLED',
      subject: `Order Cancelled — ${cancelled.orderNumber}`,
      text: `Your SM Sports order ${cancelled.orderNumber} has been cancelled. Reason: ${reason}.`,
      html: `<p>Your order <strong>${cancelled.orderNumber}</strong> has been cancelled.</p><p>Reason: ${reason}</p>`,
    });

    return cancelled;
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
    const conditions: SQL[] = [];

    if (params.status) conditions.push(sql`${orders.status}::text = ${params.status}`);
    if (params.paymentStatus) {
      conditions.push(sql`${orders.paymentStatus}::text = ${params.paymentStatus}`);
    }
    if (params.search?.trim()) {
      const pattern = `%${params.search.trim()}%`;
      conditions.push(
        or(
          ilike(orders.orderNumber, pattern),
          ilike(orders.invoiceNumber, pattern),
          sql`EXISTS (SELECT 1 FROM "User" u WHERE u.id = ${orders.userId} AND u.email ILIKE ${pattern})`,
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db.query.orders.findMany({
        where: whereClause,
        orderBy: (o) => [desc(o.createdAt)],
        limit,
        offset: (page - 1) * limit,
        with: {
          user: { columns: { id: true, email: true, firstName: true, lastName: true } },
          items: true,
          shipment: true,
          payments: true,
        },
      }),
      this.drizzle.db.select({ cnt: count() }).from(orders).where(whereClause),
    ]);

    const total = Number(totalRows[0]?.cnt ?? 0);
    return {
      items,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getAdminOrderById(id: string) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: eq(orders.id, id),
      with: {
        user: { columns: { id: true, email: true, firstName: true, lastName: true, phone: true } },
        items: true,
        statusHistory: { orderBy: (h) => [asc(h.createdAt)] },
        payments: true,
        refunds: true,
        shipment: true,
        returns: { with: { items: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return {
      ...order,
      returnRequests: order.returns,
    };
  }

  async updateStatusAdmin(
    orderId: string,
    dto: UpdateOrderStatusDto,
    actor: AuthUserSummary,
  ) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { user: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    // Enforce ORDER_STATUS_TRANSITIONS strictly for ALL target statuses (including CANCELLED)
    const allowed = ORDER_STATUS_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid status transition from ${order.status} to ${dto.status}`,
      );
    }

    if (dto.status === 'CANCELLED') {
      const cancelled = await this.cancelOrderAndNotify(
        orderId,
        dto.note ?? 'Cancelled by admin',
        actor,
        'ADMIN',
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

    const updated = await this.drizzle.db.transaction(async (tx) => {
      const [nextOrder] = await tx
        .update(orders)
        .set({
          status: dto.status,
          deliveredAt: dto.status === 'DELIVERED' ? new Date() : order.deliveredAt,
        })
        .where(eq(orders.id, orderId))
        .returning();

      await tx.insert(orderStatusHistory).values({
        orderId,
        fromStatus: order.status,
        toStatus: dto.status,
        note: dto.note ?? `Order status updated to ${dto.status}`,
        changedById: actor.id,
      });

      if (dto.status === 'DELIVERED') {
        await tx
          .update(shipments)
          .set({ status: 'DELIVERED', deliveredAt: new Date() })
          .where(eq(shipments.orderId, orderId));
      }

      return nextOrder!;
    });

    await this.emailDispatcher.sendEmail({
      userId: order.userId,
      to: order.user.email,
      type: `ORDER_${dto.status}`,
      subject: `Order Update (${order.orderNumber}) — ${dto.status}`,
      text: `Your SM Sports order ${order.orderNumber} status is now ${dto.status}.`,
      html: `<p>Your SM Sports order <strong>${order.orderNumber}</strong> is now <strong>${dto.status}</strong>.</p>`,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `ORDER_STATUS_${dto.status}`,
      entityType: 'Order',
      entityId: orderId,
      beforeData: { status: order.status },
      afterData: { status: dto.status },
    });

    return updated;
  }

  async updateTrackingAdmin(orderId: string, dto: UpdateTrackingDto, actor: AuthUserSummary) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { user: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (['CANCELLED', 'REFUNDED', 'RETURNED'].includes(order.status)) {
      throw new BadRequestException(`Cannot assign tracking to order in status ${order.status}`);
    }

    const trackingUrl = dto.trackingUrl?.trim() || null;

    const shipment = await this.drizzle.db.transaction(async (tx) => {
      const [savedShipment] = await tx
        .insert(shipments)
        .values({
          orderId,
          provider: 'MANUAL',
          awbCode: dto.awbCode.trim(),
          courierName: dto.courierName.trim(),
          trackingUrl,
          status: 'IN_TRANSIT',
          shippedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: shipments.orderId,
          set: {
            provider: 'MANUAL',
            awbCode: dto.awbCode.trim(),
            courierName: dto.courierName.trim(),
            trackingUrl,
            status: 'IN_TRANSIT',
            shippedAt: new Date(),
            updatedAt: new Date(),
          },
        })
        .returning();

      if (['CONFIRMED', 'PROCESSING', 'PACKED'].includes(order.status)) {
        await tx
          .update(orders)
          .set({ status: 'SHIPPED' })
          .where(eq(orders.id, orderId));
        await tx.insert(orderStatusHistory).values({
          orderId,
          fromStatus: order.status,
          toStatus: 'SHIPPED',
          note: `Dispatched via ${dto.courierName.trim()} (AWB: ${dto.awbCode.trim()})`,
          changedById: actor.id,
        });
      }

      return savedShipment!;
    });

    await this.emailDispatcher.sendEmail({
      userId: order.userId,
      to: order.user.email,
      type: 'SHIPPING_DISPATCHED',
      subject: `Order Shipped (${order.orderNumber}) — ${dto.courierName.trim()}`,
      text: `Your order ${order.orderNumber} has shipped via ${dto.courierName.trim()} (AWB: ${dto.awbCode.trim()}).${
        trackingUrl ? ` Track: ${trackingUrl}` : ''
      }`,
      html: `<p>Your order <strong>${order.orderNumber}</strong> has been dispatched via <strong>${dto.courierName.trim()}</strong>.</p><p>AWB Number: <strong>${dto.awbCode.trim()}</strong></p>`,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ASSIGN_MANUAL_TRACKING',
      entityType: 'Shipment',
      entityId: shipment.id,
      afterData: { orderId, awbCode: dto.awbCode, courierName: dto.courierName },
    });

    return shipment;
  }

  async generateGstInvoicePdf(
    orderIdOrNumber: string,
    requestingUser: AuthUserSummary,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const isStaff = requestingUser.role !== 'CUSTOMER';
    const order = await this.drizzle.db.query.orders.findFirst({
      where: or(eq(orders.id, orderIdOrNumber), eq(orders.orderNumber, orderIdOrNumber)),
      with: { items: true, user: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!isStaff && order.userId !== requestingUser.id) {
      throw new NotFoundException('Order not found');
    }

    const settings = await this.drizzle.db.query.storeSettings.findFirst({
      where: eq(storeSettings.id, 'default'),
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
    doc.text(`Subtotal: ${formatInr(order.subtotalPaise, { showDecimals: true })}`, 350, y, {
      width: 200,
      align: 'right',
    });
    y += 15;
    if (order.discountPaise > 0) {
      doc.text(`Discount: -${formatInr(order.discountPaise, { showDecimals: true })}`, 350, y, {
        width: 200,
        align: 'right',
      });
      y += 15;
    }
    doc.text(`Shipping: ${formatInr(order.shippingPaise, { showDecimals: true })}`, 350, y, {
      width: 200,
      align: 'right',
    });
    y += 15;
    if (order.igstPaise > 0) {
      doc.text(`IGST: ${formatInr(order.igstPaise, { showDecimals: true })}`, 350, y, {
        width: 200,
        align: 'right',
      });
      y += 15;
    } else {
      doc.text(`CGST: ${formatInr(order.cgstPaise, { showDecimals: true })}`, 350, y, {
        width: 200,
        align: 'right',
      });
      y += 15;
      doc.text(`SGST: ${formatInr(order.sgstPaise, { showDecimals: true })}`, 350, y, {
        width: 200,
        align: 'right',
      });
      y += 15;
    }
    doc.fontSize(11).fillColor('#142E24').text(
      `Grand Total: ${formatInr(order.totalPaise, { showDecimals: true })}`,
      350,
      y + 4,
      { width: 200, align: 'right' },
    );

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
  getMyOrder(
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
    const { filename, buffer } = await this.ordersService.generateGstInvoicePdf(idOrNumber, user);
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
    return this.ordersService.listAdminOrders({ status, paymentStatus, search, page, limit });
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
  updateTrackingAdmin(
    @Param('id') id: string,
    @Body() dto: UpdateTrackingDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.ordersService.updateTrackingAdmin(id, dto, actor);
  }
}

@Module({
  imports: [RefundsModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
