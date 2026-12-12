import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { AuditService } from '../audit/audit.module';

class CreateShiprocketOrderDto {
  @IsString()
  orderId!: string;
}

@Injectable()
export class ShippingService {
  private readonly logger = new Logger(ShippingService.name);
  private cachedToken: { token: string; expiresAt: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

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

  async estimateDelivery(pincode: string) {
    if (!/^\d{6}$/.test(pincode)) {
      throw new BadRequestException('Enter a valid 6-digit Indian PIN code');
    }
    const metroPrefixes = ['11', '40', '56', '60', '70', '50', '38', '41'];
    const isMetro = metroPrefixes.some((p) => pincode.startsWith(p));
    const minDays = isMetro ? 2 : 4;
    const maxDays = isMetro ? 4 : 7;
    const settings = await this.prisma.storeSettings.findUnique({ where: { id: 'default' } });

    return {
      pincode,
      serviceable: true,
      codAvailable: settings?.codEnabled ?? true,
      estimatedDays: `${minDays}-${maxDays} business days`,
      estimatedDate: new Date(Date.now() + maxDays * 24 * 60 * 60 * 1000).toISOString(),
      courierPartners: ['BlueDart Express', 'Delhivery Air', 'DTDC Surface'],
    };
  }

  async dispatchShipment(dto: CreateShiprocketOrderDto, actor: AuthUserSummary) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { items: true, user: true, shipment: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const addr = order.addressSnapshot as {
      recipientName?: string;
      line1?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      phone?: string;
    };

    const token = await this.getShiprocketToken();
    if (!token) {
      throw new BadRequestException(
        'Shiprocket credentials (SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD) are not configured. Use manual tracking assignment or configure Shiprocket.',
      );
    }

    const payload = {
      order_id: order.orderNumber,
      order_date: order.createdAt.toISOString().slice(0, 10),
      pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION ?? 'Primary',
      billing_customer_name: addr.recipientName ?? order.user.firstName,
      billing_last_name: order.user.lastName,
      billing_address: addr.line1 ?? 'Address',
      billing_city: addr.city ?? 'Mumbai',
      billing_pincode: addr.postalCode ?? '400001',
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

    const shipment = await this.prisma.shipment.upsert({
      where: { orderId: order.id },
      update: {
        provider: 'SHIPROCKET',
        shiprocketOrderId: data.order_id ? String(data.order_id) : undefined,
        shiprocketShipmentId: data.shipment_id ? String(data.shipment_id) : undefined,
        awbCode: data.awb_code || undefined,
        courierName: data.courier_name || 'Shiprocket Courier',
        status: data.awb_code ? 'AWB_ASSIGNED' : 'PENDING',
        rawResponse: data as object,
      },
      create: {
        orderId: order.id,
        provider: 'SHIPROCKET',
        shiprocketOrderId: data.order_id ? String(data.order_id) : undefined,
        shiprocketShipmentId: data.shipment_id ? String(data.shipment_id) : undefined,
        awbCode: data.awb_code || undefined,
        courierName: data.courier_name || 'Shiprocket Courier',
        status: data.awb_code ? 'AWB_ASSIGNED' : 'PENDING',
        rawResponse: data as object,
      },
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

  async trackOrder(orderNumber: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      select: {
        orderNumber: true,
        status: true,
        estimatedDeliveryAt: true,
        deliveredAt: true,
        shipment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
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
  estimateDelivery(@Query('pincode') pincode: string) {
    return this.shippingService.estimateDelivery(pincode);
  }

  @Public()
  @Get('shipping/track/:orderNumber')
  trackOrder(@Param('orderNumber') orderNumber: string) {
    return this.shippingService.trackOrder(orderNumber);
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
}

@Module({
  controllers: [ShippingController],
  providers: [ShippingService],
  exports: [ShippingService],
})
export class ShippingModule {}
