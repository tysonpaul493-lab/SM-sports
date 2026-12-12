import {
  BadRequestException,
  Body,
  Controller,
  Injectable,
  Module,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  calculateGstBreakdown,
  resolveIndianStateCode,
  type AuthUserSummary,
} from '@sm-sports/shared';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';
import { RazorpayService } from '../razorpay/razorpay.module';

class BuyNowItemDto {
  @IsString()
  variantId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

class CreateCheckoutDto {
  @IsString()
  addressId!: string;

  @IsEnum([
    'RAZORPAY_UPI',
    'RAZORPAY_CARD',
    'RAZORPAY_NETBANKING',
    'RAZORPAY_WALLET',
    'COD',
  ])
  paymentMethod!:
    | 'RAZORPAY_UPI'
    | 'RAZORPAY_CARD'
    | 'RAZORPAY_NETBANKING'
    | 'RAZORPAY_WALLET'
    | 'COD';

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => BuyNowItemDto)
  buyNowItem?: BuyNowItemDto;
}

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpayService: RazorpayService,
    private readonly queueService: QueueService,
  ) {}

  async createOrderAndInitiatePayment(user: AuthUserSummary, dto: CreateCheckoutDto) {
    const address = await this.prisma.address.findFirst({
      where: { id: dto.addressId, userId: user.id },
    });
    if (!address) {
      throw new NotFoundException('Selected delivery address not found');
    }

    const settings = await this.prisma.storeSettings.findUnique({
      where: { id: 'default' },
    });

    if (dto.paymentMethod === 'COD' && settings && !settings.codEnabled) {
      throw new BadRequestException('Cash on Delivery is currently disabled');
    }

    if (dto.paymentMethod !== 'COD' && settings && !settings.razorpayEnabled) {
      throw new BadRequestException('Online Razorpay payments are currently disabled');
    }

    const orderResult = await this.prisma.$transaction(async (tx) => {
      let lineRequests: Array<{ variantId: string; quantity: number }> = [];
      let cartIdToClear: string | null = null;
      let cartCouponCode: string | null = null;

      if (dto.buyNowItem) {
        lineRequests = [dto.buyNowItem];
      } else {
        const cart = await tx.cart.findUnique({
          where: { userId: user.id },
          include: { items: true, coupon: true },
        });
        if (!cart || cart.items.length === 0) {
          throw new BadRequestException('Your cart is empty');
        }
        cartIdToClear = cart.id;
        cartCouponCode = cart.coupon?.code ?? null;
        lineRequests = cart.items.map((i) => ({
          variantId: i.variantId,
          quantity: i.quantity,
        }));
      }

      const variants = await tx.productVariant.findMany({
        where: { id: { in: lineRequests.map((l) => l.variantId) }, isActive: true },
        include: {
          inventory: true,
          product: {
            include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } },
          },
        },
      });
      const variantMap = new Map(variants.map((v) => [v.id, v]));

      let subtotalPaise = 0;
      const preparedItems: Array<{
        variantId: string;
        productId: string;
        productName: string;
        variantTitle: string;
        sku: string;
        hsnCode: string;
        imageUrl: string | null;
        quantity: number;
        unitMrpPaise: number;
        unitPricePaise: number;
        unitCostPaise: number;
        gstRateBps: number;
        lineSubtotalPaise: number;
        inventoryId: string;
        onHand: number;
        reserved: number;
      }> = [];

      for (const req of lineRequests) {
        const v = variantMap.get(req.variantId);
        if (!v || !v.inventory) {
          throw new BadRequestException('One or more items are no longer available');
        }
        const available = v.inventory.quantityOnHand - v.inventory.quantityReserved;
        if (available < req.quantity) {
          throw new BadRequestException(
            `Insufficient stock for ${v.product.name} (${v.title}). Available: ${Math.max(0, available)}`,
          );
        }
        const lineSub = v.pricePaise * req.quantity;
        subtotalPaise += lineSub;
        preparedItems.push({
          variantId: v.id,
          productId: v.productId,
          productName: v.product.name,
          variantTitle: v.title,
          sku: v.sku,
          hsnCode: v.product.hsnCode,
          imageUrl: v.imageUrl ?? v.product.images[0]?.url ?? null,
          quantity: req.quantity,
          unitMrpPaise: v.mrpPaise,
          unitPricePaise: v.pricePaise,
          unitCostPaise: v.costPricePaise,
          gstRateBps: v.product.gstRateBps,
          lineSubtotalPaise: lineSub,
          inventoryId: v.inventory.id,
          onHand: v.inventory.quantityOnHand,
          reserved: v.inventory.quantityReserved,
        });
      }

      // Coupon validation
      let discountPaise = 0;
      let appliedCouponId: string | null = null;
      let appliedCouponCode: string | null = null;
      let freeShippingFromCoupon = false;

      const requestedCode = (dto.couponCode || cartCouponCode || '').trim().toUpperCase();
      if (requestedCode) {
        const coupon = await tx.coupon.findUnique({ where: { code: requestedCode } });
        const now = new Date();
        if (!coupon || !coupon.isActive || coupon.startsAt > now || coupon.expiresAt < now) {
          throw new BadRequestException('Coupon is invalid or expired');
        }
        if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
          throw new BadRequestException('Coupon global limit reached');
        }
        const userUsageCount = await tx.couponUsage.count({
          where: { couponId: coupon.id, userId: user.id },
        });
        if (userUsageCount >= coupon.perUserLimit) {
          throw new BadRequestException('You have already redeemed this coupon maximum times');
        }
        if (subtotalPaise < coupon.minOrderPaise) {
          throw new BadRequestException(
            `Minimum order ₹${Math.round(coupon.minOrderPaise / 100)} required for coupon ${coupon.code}`,
          );
        }

        if (coupon.type === 'PERCENTAGE') {
          discountPaise = Math.round((subtotalPaise * coupon.value) / 100);
          if (coupon.maxDiscountPaise) {
            discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
          }
        } else if (coupon.type === 'FIXED_PAISE') {
          discountPaise = Math.min(subtotalPaise, coupon.value);
        } else if (coupon.type === 'FREE_SHIPPING') {
          freeShippingFromCoupon = true;
        }
        appliedCouponId = coupon.id;
        appliedCouponCode = coupon.code;
      }

      const freeThreshold = settings?.freeShippingThresholdPaise ?? 199900;
      const flatShipping = settings?.flatShippingPaise ?? 9900;
      const netMerchandise = Math.max(0, subtotalPaise - discountPaise);
      const shippingPaise =
        netMerchandise >= freeThreshold || freeShippingFromCoupon ? 0 : flatShipping;
      const totalPaise = netMerchandise + shippingPaise;

      if (
        dto.paymentMethod === 'COD' &&
        settings &&
        totalPaise > settings.codMaxOrderPaise
      ) {
        throw new BadRequestException(
          `COD is limited to orders up to ₹${Math.round(settings.codMaxOrderPaise / 100)}`,
        );
      }

      const sellerStateCode = settings?.stateCode ?? '27';
      const buyerStateCode = resolveIndianStateCode(address.state);

      let cgstPaise = 0;
      let sgstPaise = 0;
      let igstPaise = 0;
      let totalTaxPaise = 0;
      let remainingDiscount = discountPaise;

      const orderItemsData = preparedItems.map((item, idx) => {
        const itemDiscount =
          idx === preparedItems.length - 1
            ? remainingDiscount
            : subtotalPaise > 0
              ? Math.round((discountPaise * item.lineSubtotalPaise) / subtotalPaise)
              : 0;
        remainingDiscount -= itemDiscount;
        const itemNetTotal = Math.max(0, item.lineSubtotalPaise - itemDiscount);

        const gst = calculateGstBreakdown({
          inclusiveTotalPaise: itemNetTotal,
          gstRateBps: item.gstRateBps,
          sellerStateCode,
          buyerStateCode,
        });

        cgstPaise += gst.cgstPaise;
        sgstPaise += gst.sgstPaise;
        igstPaise += gst.igstPaise;
        totalTaxPaise += gst.totalTaxPaise;

        return {
          productId: item.productId,
          variantId: item.variantId,
          productName: item.productName,
          variantTitle: item.variantTitle,
          sku: item.sku,
          hsnCode: item.hsnCode,
          imageUrl: item.imageUrl,
          quantity: item.quantity,
          unitMrpPaise: item.unitMrpPaise,
          unitPricePaise: item.unitPricePaise,
          unitCostPaise: item.unitCostPaise,
          discountPaise: itemDiscount,
          gstRateBps: item.gstRateBps,
          taxPaise: gst.totalTaxPaise,
          totalPaise: itemNetTotal,
        };
      });

      const orderPrefix = settings?.orderPrefix ?? 'SMS-ORD';
      const orderNumber = `${orderPrefix}-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
      const isCod = dto.paymentMethod === 'COD';
      const invoicePrefix = settings?.invoicePrefix ?? 'SMS-INV';
      const invoiceNumber = isCod
        ? `${invoicePrefix}-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`
        : null;

      const order = await tx.order.create({
        data: {
          orderNumber,
          invoiceNumber,
          userId: user.id,
          addressSnapshot: address as unknown as object,
          billingSnapshot: address as unknown as object,
          status: isCod ? 'CONFIRMED' : 'PENDING',
          paymentStatus: 'PENDING',
          paymentMethod: dto.paymentMethod,
          subtotalPaise,
          discountPaise,
          couponCode: appliedCouponCode,
          shippingPaise,
          cgstPaise,
          sgstPaise,
          igstPaise,
          taxPaise: totalTaxPaise,
          totalPaise,
          estimatedDeliveryAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
          notes: dto.notes,
          items: { create: orderItemsData },
          statusHistory: {
            create: isCod
              ? [
                  { toStatus: 'PENDING', note: 'COD order placed' },
                  { fromStatus: 'PENDING', toStatus: 'CONFIRMED', note: 'COD auto-confirmed' },
                ]
              : [{ toStatus: 'PENDING', note: 'Awaiting Razorpay payment' }],
          },
        },
        include: { items: true },
      });

      // Reserve inventory (for Razorpay) or directly deduct (for COD)
      for (const item of preparedItems) {
        if (isCod) {
          const nextOnHand = item.onHand - item.quantity;
          await tx.inventory.update({
            where: { id: item.inventoryId },
            data: { quantityOnHand: nextOnHand },
          });
          await tx.stockMovement.create({
            data: {
              variantId: item.variantId,
              inventoryId: item.inventoryId,
              type: 'STOCK_OUT',
              quantityDelta: -item.quantity,
              balanceAfter: nextOnHand,
              referenceType: 'ORDER',
              referenceId: order.id,
              reason: `COD order ${order.orderNumber}`,
              performedById: user.id,
            },
          });
        } else {
          await tx.inventory.update({
            where: { id: item.inventoryId },
            data: { quantityReserved: { increment: item.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              variantId: item.variantId,
              inventoryId: item.inventoryId,
              type: 'RESERVE',
              quantityDelta: 0,
              balanceAfter: item.onHand,
              referenceType: 'ORDER',
              referenceId: order.id,
              reason: `Reserved for order ${order.orderNumber}`,
              performedById: user.id,
            },
          });
        }
      }

      if (appliedCouponId) {
        await tx.coupon.update({
          where: { id: appliedCouponId },
          data: { usedCount: { increment: 1 } },
        });
        await tx.couponUsage.create({
          data: {
            couponId: appliedCouponId,
            userId: user.id,
            orderId: order.id,
            discountPaise,
          },
        });
      }

      if (isCod && cartIdToClear) {
        await tx.cartItem.deleteMany({ where: { cartId: cartIdToClear } });
        await tx.cart.update({
          where: { id: cartIdToClear },
          data: { couponId: null },
        });
      }

      let razorpayPayload: {
        keyId: string;
        razorpayOrderId: string;
        amountPaise: number;
        currency: string;
      } | null = null;

      if (!isCod) {
        const rzpOrder = await this.razorpayService.createGatewayOrder({
          amountPaise: totalPaise,
          receipt: order.orderNumber,
          notes: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            userId: user.id,
          },
        });

        await tx.payment.create({
          data: {
            orderId: order.id,
            gateway: 'RAZORPAY',
            razorpayOrderId: rzpOrder.id,
            amountPaise: totalPaise,
            currency: 'INR',
            status: 'CREATED',
            rawPayload: rzpOrder as unknown as object,
          },
        });

        razorpayPayload = {
          keyId: this.razorpayService.getPublicKeyId()!,
          razorpayOrderId: rzpOrder.id,
          amountPaise: totalPaise,
          currency: 'INR',
        };
      }

      return { order, razorpay: razorpayPayload };
    });

    if (dto.paymentMethod === 'COD') {
      await this.queueService.enqueueNotification({
        kind: 'EMAIL',
        to: user.email,
        subject: `Order Confirmed — ${orderResult.order.orderNumber}`,
        text: `Your SM Sports COD order ${orderResult.order.orderNumber} has been confirmed.`,
        html: `<p>Thank you for shopping with SM Sports. Order <strong>${orderResult.order.orderNumber}</strong> is confirmed.</p>`,
      });
    }

    return orderResult;
  }
}

@ApiTags('Checkout')
@ApiBearerAuth()
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post()
  createOrder(@CurrentUser() user: AuthUserSummary, @Body() dto: CreateCheckoutDto) {
    return this.checkoutService.createOrderAndInitiatePayment(user, dto);
  }
}

@Module({
  controllers: [CheckoutController],
  providers: [CheckoutService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
