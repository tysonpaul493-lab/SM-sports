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
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  asc,
  eq,
  orders,
  orderStatusHistory,
  shipments,
  storeSettings,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsOptional, IsString } from 'class-validator';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';
import { AuditService } from '../audit/audit.module';

class CreateShiprocketOrderDto {
  @IsString()
  orderId!: string;
}

class ShiprocketWebhookDto {
  @IsOptional()
  @IsString()
  order_id?: string;

  @IsOptional()
  @IsString()
  awb?: string;

  @IsOptional()
  @IsString()
  current_status?: string;
}

@Injectable()
export class ShippingService {
  private readonly logger = new Logger(ShippingService.name);
  private cachedToken: { token: string; expiresAt: number } | null = null;

  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
    private readonly emailDispatcher: EmailDispatcherService,
  ) {}

  isShiprocketConfigured(): boolean {
    return Boolean(process.env.SHIPROCKET_EMAIL?.trim() && process.env.SHIPROCKET_PASSWORD?.trim());
  }

  private async getShiprocketToken(): Promise<string | null> {
    const email = process.env.SHIPROCKET_EMAIL?.trim();
    const password = process.env.SHIPROCKET_PASSWORD?.trim();
    if (!email || !password) return null;

    if (this.cachedToken && this.cachedToken.expiresAt > Date.now()) {
      return this.cachedToken.token;
    }

    const res = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      throw new BadRequestException('Failed to authenticate with Shiprocket API');
    }
    const data = (await res.json()) as { token: string };
    this.cachedToken = {
      token: data.token,
      expiresAt: Date.now() + 8 * 24 * 60 * 60 * 1000,
    };
    return data.token;
  }

  async estimateDelivery(pincode: string, weightGrams = 1000) {
    if (!/^\d{6}$/.test(pincode)) {
      throw new BadRequestException('Enter a valid 6-digit Indian PIN code');
    }

    const settings = await this.drizzle.db.query.storeSettings.findFirst({
      where: eq(storeSettings.id, 'default'),
    });
    const pickupPostcode =
      process.env.SHIPROCKET_PICKUP_PINCODE?.trim() || settings?.postalCode || '400013';

    const token = await this.getShiprocketToken().catch(() => null);
    if (token) {
      try {
        const weightKg = Math.max(0.5, weightGrams / 1000).toFixed(2);
        const codFlag = settings?.codEnabled ? 1 : 0;
        const url = `https://apiv2.shiprocket.in/v1/external/courier/serviceability/?pickup_postcode=${encodeURIComponent(pickupPostcode)}&delivery_postcode=${encodeURIComponent(pincode)}&weight=${weightKg}&cod=${codFlag}`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = (await res.json()) as {
            data?: {
              available_courier_companies?: Array<{
                courier_name: string;
                etd: string;
                estimated_delivery_days?: string;
                rate?: number;
                cod?: number;
              }>;
            };
          };
          const couriers = json.data?.available_courier_companies ?? [];
          if (couriers.length > 0) {
            const top = couriers.slice(0, 3);
            const first = top[0]!;
            const daysMatch = Number(first.estimated_delivery_days ?? 4) || 4;
            return {
              pincode,
              provider: 'SHIPROCKET',
              serviceable: true,
              codAvailable: Boolean(settings?.codEnabled && top.some((c) => c.cod === 1)),
              estimatedDays: `${daysMatch} business days`,
              estimatedDate: first.etd || new Date(Date.now() + daysMatch * 86400000).toISOString(),
              lowestShippingPaise: Math.round((first.rate ?? 99) * 100),
              courierPartners: top.map((c) => c.courier_name),
            };
          }
          return {
            pincode,
            provider: 'SHIPROCKET',
            serviceable: false,
            codAvailable: false,
            estimatedDays: 'Not serviceable',
            estimatedDate: null,
            courierPartners: [],
          };
        }
      } catch (err) {
        this.logger.warn(`Shiprocket serviceability lookup fallback: ${(err as Error).message}`);
      }
    }

    return {
      pincode,
      provider: 'STANDARD',
      shiprocketConfigured: this.isShiprocketConfigured(),
      serviceable: true,
      codAvailable: settings?.codEnabled ?? true,
      estimatedDays: '3-6 business days',
      estimatedDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      lowestShippingPaise: settings?.flatShippingPaise ?? 9900,
      courierPartners: ['Standard Surface Courier'],
    };
  }

  async dispatchShipment(dto: CreateShiprocketOrderDto, actor: AuthUserSummary) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: eq(orders.id, dto.orderId),
      with: { items: true, user: true, shipment: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (['CANCELLED', 'REFUNDED', 'RETURNED'].includes(order.status)) {
      throw new BadRequestException(`Cannot dispatch order in status ${order.status}`);
    }

    const token = await this.getShiprocketToken();
    if (!token) {
      throw new BadRequestException(
        'Shiprocket credentials (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD) are not configured. Assign manual courier tracking or configure Shiprocket.',
      );
    }

    const addr = order.addressSnapshot as {
      recipientName?: string;
      line1?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      phone?: string;
    };

    const payload = {
      order_id: order.orderNumber,
      order_date: order.createdAt.toISOString().slice(0, 10),
      pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION ?? 'Primary',
      billing_customer_name: addr.recipientName ?? order.user.firstName,
      billing_last_name: order.user.lastName,
      billing_address: addr.line1 ?? 'Address',
      billing_city: addr.city ?? 'Mumbai',
      billing_pincode: addr.postalCode ?? '400013',
      billing_state: addr.state ?? 'Maharashtra',
      billing_country: 'India',
      billing_email: order.user.email,
      billing_phone: addr.phone ?? order.user.phone ?? '9999999999',
      shipping_is_billing: true,
      order_items: order.items.map((item) => ({
        name: item.productName,
        sku: item.sku,
        units: item.quantity,
        selling_price: Math.round(item.unitPricePaise / 100),
      })),
      payment_method: order.paymentMethod === 'COD' ? 'COD' : 'Prepaid',
      sub_total: Math.round(order.totalPaise / 100),
      length: 30,
      breadth: 20,
      height: 15,
      weight: 1.0,
    };

    const res = await fetch('https://apiv2.shiprocket.in/v1/external/orders/create/adhoc', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as {
      order_id?: number;
      shipment_id?: number;
      awb_code?: string;
      courier_name?: string;
      message?: string;
    };

    if (!res.ok) {
      this.logger.error(`Shiprocket error: ${JSON.stringify(data)}`);
      throw new BadRequestException(data.message ?? 'Shiprocket shipment creation failed');
    }

    const trackingUrl = data.awb_code
      ? `https://shiprocket.co/tracking/${data.awb_code}`
      : null;

    const shipment = await this.drizzle.db.transaction(async (tx) => {
      const [saved] = await tx
        .insert(shipments)
        .values({
          orderId: order.id,
          provider: 'SHIPROCKET',
          shiprocketOrderId: data.order_id ? String(data.order_id) : null,
          shiprocketShipmentId: data.shipment_id ? String(data.shipment_id) : null,
          awbCode: data.awb_code ?? null,
          courierName: data.courier_name ?? 'Shiprocket Courier',
          trackingUrl,
          status: data.awb_code ? 'AWB_ASSIGNED' : 'PENDING',
          rawResponse: data as Record<string, unknown>,
          shippedAt: data.awb_code ? new Date() : null,
        })
        .onConflictDoUpdate({
          target: shipments.orderId,
          set: {
            provider: 'SHIPROCKET',
            shiprocketOrderId: data.order_id ? String(data.order_id) : null,
            shiprocketShipmentId: data.shipment_id ? String(data.shipment_id) : null,
            awbCode: data.awb_code ?? null,
            courierName: data.courier_name ?? 'Shiprocket Courier',
            trackingUrl,
            status: data.awb_code ? 'AWB_ASSIGNED' : 'PENDING',
            rawResponse: data as Record<string, unknown>,
            shippedAt: data.awb_code ? new Date() : null,
            updatedAt: new Date(),
          },
        })
        .returning();

      if (['CONFIRMED', 'PROCESSING', 'PACKED'].includes(order.status)) {
        await tx.update(orders).set({ status: 'SHIPPED' }).where(eq(orders.id, order.id));
        await tx.insert(orderStatusHistory).values({
          orderId: order.id,
          fromStatus: order.status,
          toStatus: 'SHIPPED',
          note: `Shiprocket shipment created${data.awb_code ? ` (AWB: ${data.awb_code})` : ''}`,
          changedById: actor.id,
        });
      }

      return saved!;
    });

    await this.emailDispatcher.sendEmail({
      userId: order.userId,
      to: order.user.email,
      type: 'SHIPPING_DISPATCHED',
      subject: `Order Dispatched — ${order.orderNumber}`,
      text: `Your SM Sports order ${order.orderNumber} is scheduled for dispatch${
        data.awb_code ? ` (AWB: ${data.awb_code})` : ''
      }.`,
      html: `<p>Your order <strong>${order.orderNumber}</strong> has been dispatched${
        data.awb_code ? ` with AWB <strong>${data.awb_code}</strong>` : ''
      }.</p>`,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_SHIPROCKET_SHIPMENT',
      entityType: 'Shipment',
      entityId: shipment.id,
      afterData: data,
    });

    return shipment;
  }

  async cancelShipment(dto: CreateShiprocketOrderDto, actor: AuthUserSummary) {
    const shipment = await this.drizzle.db.query.shipments.findFirst({
      where: eq(shipments.orderId, dto.orderId),
    });
    if (!shipment) throw new NotFoundException('Shipment not found');

    if (shipment.provider === 'SHIPROCKET' && shipment.shiprocketOrderId) {
      const token = await this.getShiprocketToken();
      if (!token) {
        throw new BadRequestException(
          'Shiprocket credentials are not configured to cancel external Shiprocket order',
        );
      }
      await fetch('https://apiv2.shiprocket.in/v1/external/orders/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids: [Number(shipment.shiprocketOrderId)] }),
      });
    }

    const [updated] = await this.drizzle.db
      .update(shipments)
      .set({ status: 'CANCELLED' })
      .where(eq(shipments.id, shipment.id))
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CANCEL_SHIPMENT',
      entityType: 'Shipment',
      entityId: shipment.id,
    });

    return updated;
  }

  async handleWebhook(body: ShiprocketWebhookDto, tokenHeader?: string) {
    const expectedToken = process.env.SHIPROCKET_WEBHOOK_TOKEN?.trim();
    if (!expectedToken) {
      throw new UnauthorizedException('SHIPROCKET_WEBHOOK_TOKEN is not configured');
    }
    if (tokenHeader !== expectedToken) {
      throw new UnauthorizedException('Invalid Shiprocket webhook token');
    }

    const statusUpper = (body.current_status ?? '').trim().toUpperCase();
    const shipment = body.awb
      ? await this.drizzle.db.query.shipments.findFirst({ where: eq(shipments.awbCode, body.awb) })
      : body.order_id
        ? await this.drizzle.db.query.shipments.findFirst({
            where: eq(shipments.shiprocketOrderId, String(body.order_id)),
          })
        : null;

    if (!shipment) return { received: true, matched: false };

    let nextShipmentStatus:
      | 'IN_TRANSIT'
      | 'OUT_FOR_DELIVERY'
      | 'DELIVERED'
      | 'RTO'
      | 'CANCELLED' = 'IN_TRANSIT';
    if (statusUpper.includes('DELIVERED')) nextShipmentStatus = 'DELIVERED';
    else if (statusUpper.includes('OUT FOR DELIVERY')) nextShipmentStatus = 'OUT_FOR_DELIVERY';
    else if (statusUpper.includes('RTO')) nextShipmentStatus = 'RTO';
    else if (statusUpper.includes('CANCEL')) nextShipmentStatus = 'CANCELLED';

    await this.drizzle.db.transaction(async (tx) => {
      await tx
        .update(shipments)
        .set({
          status: nextShipmentStatus,
          ...(nextShipmentStatus === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
        })
        .where(eq(shipments.id, shipment.id));

      if (nextShipmentStatus === 'DELIVERED' || nextShipmentStatus === 'OUT_FOR_DELIVERY') {
        const ord = await tx.query.orders.findFirst({
          where: eq(orders.id, shipment.orderId),
        });
        if (ord && !['CANCELLED', 'REFUNDED', 'DELIVERED'].includes(ord.status)) {
          await tx
            .update(orders)
            .set({
              status: nextShipmentStatus,
              ...(nextShipmentStatus === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
            })
            .where(eq(orders.id, ord.id));
          await tx.insert(orderStatusHistory).values({
            orderId: ord.id,
            fromStatus: ord.status,
            toStatus: nextShipmentStatus,
            note: `Courier webhook status: ${body.current_status ?? nextShipmentStatus}`,
          });
        }
      }
    });

    return { received: true, matched: true, status: nextShipmentStatus };
  }

  async trackOrder(orderNumber: string) {
    const order = await this.drizzle.db.query.orders.findFirst({
      where: eq(orders.orderNumber, orderNumber),
      columns: {
        orderNumber: true,
        status: true,
        estimatedDeliveryAt: true,
        deliveredAt: true,
      },
      with: {
        shipment: true,
        statusHistory: { orderBy: (h) => [asc(h.createdAt)] },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }
}

@ApiTags('Shipping')
@Controller()
export class ShippingController {
  constructor(private readonly shippingService: ShippingService) {}

  @Public()
  @Get('shipping/estimate')
  estimateDelivery(
    @Query('pincode') pincode: string,
    @Query('weightGrams') weightGrams?: number,
  ) {
    return this.shippingService.estimateDelivery(
      pincode,
      weightGrams ? Number(weightGrams) : 1000,
    );
  }

  @Public()
  @Get('shipping/track/:orderNumber')
  trackOrder(@Param('orderNumber') orderNumber: string) {
    return this.shippingService.trackOrder(orderNumber);
  }

  @Public()
  @Post('shipping/webhook')
  handleWebhook(
    @Body() body: ShiprocketWebhookDto,
    @Headers('x-api-key') apiKey?: string,
  ) {
    return this.shippingService.handleWebhook(body, apiKey);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.ORDERS_WRITE)
  @Post('admin/shipping/shiprocket/dispatch')
  dispatchShipment(
    @Body() dto: CreateShiprocketOrderDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.shippingService.dispatchShipment(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.ORDERS_WRITE)
  @Post('admin/shipping/shiprocket/cancel')
  cancelShipment(
    @Body() dto: CreateShiprocketOrderDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.shippingService.cancelShipment(dto, actor);
  }
}

@Module({
  controllers: [ShippingController],
  providers: [ShippingService],
  exports: [ShippingService],
})
export class ShippingModule {}
