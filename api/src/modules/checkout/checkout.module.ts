import crypto from 'node:crypto';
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
  addresses,
  and,
  asc,
  cartItems,
  carts,
  coupons,
  couponUsages,
  eq,
  inArray,
  inventory,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  productVariants,
  sql,
  stockMovements,
  storeSettings,
} from '@sm-sports/database';
import {
  calculateGstBreakdown,
  resolveIndianStateCode,
  type AuthUserSummary,
} from '@sm-sports/shared';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';
import { CouponsModule, CouponsService } from '../coupons/coupons.module';
import { RazorpayService } from '../razorpay/razorpay.module';

class BuyNowItemDto {
  @IsString()
  variantId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

class PreviewCheckoutDto {
  @IsOptional()
  @IsString()
  addressId?: string;

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => BuyNowItemDto)
  buyNowItem?: BuyNowItemDto;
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
    private readonly drizzle: DrizzleService,
    private readonly razorpayService: RazorpayService,
    private readonly couponsService: CouponsService,
    private readonly emailDispatcher: EmailDispatcherService,
  ) {}

  async previewCheckout(user: AuthUserSummary, dto: PreviewCheckoutDto) {
    const [settings, selectedAddress] = await Promise.all([
      this.drizzle.db.query.storeSettings.findFirst({ where: eq(storeSettings.id, 'default') }),
      dto.addressId
        ? this.drizzle.db.query.addresses.findFirst({
            where: and(eq(addresses.id, dto.addressId), eq(addresses.userId, user.id)),
          })
        : Promise.resolve(null),
    ]);

    let lineRequests: Array<{ variantId: string; quantity: number }> = [];
    let cartCouponCode: string | null = null;

    if (dto.buyNowItem) {
      lineRequests = [dto.buyNowItem];
    } else {
      const cart = await this.drizzle.db.query.carts.findFirst({
        where: eq(carts.userId, user.id),
        with: { items: true, coupon: true },
      });
      if (cart) {
        cartCouponCode = cart.coupon?.code ?? null;
        lineRequests = cart.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity }));
      }
    }

    const freeThreshold = settings?.freeShippingThresholdPaise ?? 199900;
    const flatShipping = settings?.flatShippingPaise ?? 9900;
    const codEnabled = settings?.codEnabled ?? true;
    const codMaxOrderPaise = settings?.codMaxOrderPaise ?? 1500000;
    const razorpayEnabled = settings?.razorpayEnabled ?? true;
    const razorpayConfigured = this.razorpayService.isConfigured();

    if (lineRequests.length === 0) {
      return {
        items: [],
        subtotalPaise: 0,
        discountPaise: 0,
        shippingPaise: 0,
        taxPaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalPaise: 0,
        couponCode: null,
        codEnabled,
        codEligible: false,
        codMaxOrderPaise,
        razorpayEnabled,
        razorpayConfigured,
      };
    }

    const variants = await this.drizzle.db.query.productVariants.findMany({
      where: and(
        inArray(productVariants.id, lineRequests.map((l) => l.variantId)),
        eq(productVariants.isActive, true),
      ),
      with: {
        inventory: true,
        product: {
          with: { images: { orderBy: (img) => [asc(img.sortOrder)], limit: 1 } },
        },
      },
    });
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    let subtotalPaise = 0;
    const items = lineRequests.map((req) => {
      const v = variantMap.get(req.variantId);
      if (!v) throw new BadRequestException('Selected product variant is unavailable');
      const lineTotalPaise = v.pricePaise * req.quantity;
      subtotalPaise += lineTotalPaise;
      const available = Math.max(
        0,
        (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0),
      );
      return {
        variantId: v.id,
        productId: v.productId,
        categoryId: v.product.categoryId,
        productName: v.product.name,
        variantTitle: v.title,
        sku: v.sku,
        imageUrl: v.imageUrl ?? v.product.images[0]?.url ?? null,
        quantity: req.quantity,
        unitPricePaise: v.pricePaise,
        lineSubtotalPaise: lineTotalPaise,
        gstRateBps: v.product.gstRateBps,
        availableStock: available,
      };
    });

    let discountPaise = 0;
    let freeShippingFromCoupon = false;
    let appliedCouponCode: string | null = null;
    const requestedCode = (dto.couponCode ?? cartCouponCode ?? '').trim().toUpperCase();

    if (requestedCode) {
      const evaluated = await this.couponsService.evaluateCoupon({
        code: requestedCode,
        userId: user.id,
        items: items.map((i) => ({
          categoryId: i.categoryId,
          lineSubtotalPaise: i.lineSubtotalPaise,
        })),
        subtotalPaise,
        enforceStrict: Boolean(dto.couponCode),
      });
      if (evaluated) {
        discountPaise = evaluated.discountPaise;
        freeShippingFromCoupon = evaluated.freeShipping;
        appliedCouponCode = evaluated.code;
      }
    }

    const netMerchandise = Math.max(0, subtotalPaise - discountPaise);
    const shippingPaise =
      netMerchandise === 0 || netMerchandise >= freeThreshold || freeShippingFromCoupon
        ? 0
        : flatShipping;
    const totalPaise = netMerchandise + shippingPaise;

    const sellerStateCode = settings?.stateCode ?? '27';
    const buyerStateCode = selectedAddress
      ? resolveIndianStateCode(selectedAddress.state)
      : sellerStateCode;

    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;
    let taxPaise = 0;
    let remDiscount = discountPaise;

    items.forEach((item, idx) => {
      const itemDisc =
        idx === items.length - 1
          ? remDiscount
          : subtotalPaise > 0
            ? Math.round((discountPaise * item.lineSubtotalPaise) / subtotalPaise)
            : 0;
      remDiscount -= itemDisc;
      const gst = calculateGstBreakdown({
        inclusiveTotalPaise: Math.max(0, item.lineSubtotalPaise - itemDisc),
        gstRateBps: item.gstRateBps,
        sellerStateCode,
        buyerStateCode,
      });
      cgstPaise += gst.cgstPaise;
      sgstPaise += gst.sgstPaise;
      igstPaise += gst.igstPaise;
      taxPaise += gst.totalTaxPaise;
    });

    return {
      items,
      subtotalPaise,
      discountPaise,
      shippingPaise,
      taxPaise,
      cgstPaise,
      sgstPaise,
      igstPaise,
      totalPaise,
      couponCode: appliedCouponCode,
      codEnabled,
      codEligible: codEnabled && totalPaise <= codMaxOrderPaise,
      codMaxOrderPaise,
      razorpayEnabled,
      razorpayConfigured,
    };
  }

  async createOrderAndInitiatePayment(user: AuthUserSummary, dto: CreateCheckoutDto) {
    const address = await this.drizzle.db.query.addresses.findFirst({
      where: and(eq(addresses.id, dto.addressId), eq(addresses.userId, user.id)),
    });
    if (!address) {
      throw new NotFoundException('Selected delivery address not found');
    }

    const settings = await this.drizzle.db.query.storeSettings.findFirst({
      where: eq(storeSettings.id, 'default'),
    });

    if (dto.paymentMethod === 'COD' && settings && !settings.codEnabled) {
      throw new BadRequestException('Cash on Delivery is currently disabled');
    }

    if (dto.paymentMethod !== 'COD') {
      if (settings && !settings.razorpayEnabled) {
        throw new BadRequestException('Online Razorpay payments are currently disabled');
      }
      if (!this.razorpayService.isConfigured()) {
        throw new BadRequestException(
          'Online payment gateway is not configured on the server yet. Use COD if enabled or configure Razorpay credentials.',
        );
      }
    }

    const isCod = dto.paymentMethod === 'COD';
    const isBuyNow = Boolean(dto.buyNowItem);

    // Phase 1 DB Transaction: Lock inventory & claim coupon atomically BEFORE external HTTP call
    const createdState = await this.drizzle.db.transaction(async (tx) => {
      let lineRequests: Array<{ variantId: string; quantity: number }> = [];
      let cartIdToClear: string | null = null;
      let cartCouponCode: string | null = null;

      if (dto.buyNowItem) {
        lineRequests = [dto.buyNowItem];
      } else {
        const cart = await tx.query.carts.findFirst({
          where: eq(carts.userId, user.id),
          with: { items: true, coupon: true },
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

      const uniqueVariantIds = Array.from(new Set(lineRequests.map((l) => l.variantId))).sort();
      // Acquire row-level FOR UPDATE locks on Inventory in deterministic sorted order to prevent deadlocks
      await tx.execute(
        sql`SELECT id, "variantId", "quantityOnHand", "quantityReserved"
            FROM "Inventory"
            WHERE "variantId" IN (${sql.join(uniqueVariantIds.map((id) => sql`${id}`), sql`, `)})
            ORDER BY "variantId" ASC
            FOR UPDATE`,
      );

      const variantRows = await tx.query.productVariants.findMany({
        where: and(inArray(productVariants.id, uniqueVariantIds), eq(productVariants.isActive, true)),
        with: {
          inventory: true,
          product: {
            with: { images: { orderBy: (img) => [asc(img.sortOrder)], limit: 1 } },
          },
        },
      });
      const variantMap = new Map(variantRows.map((v) => [v.id, v]));

      let subtotalPaise = 0;
      const preparedItems: Array<{
        variantId: string;
        productId: string;
        categoryId: string;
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
        if (!v || !v.inventory || v.product.status !== 'PUBLISHED') {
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
          categoryId: v.product.categoryId,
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

      let discountPaise = 0;
      let appliedCouponId: string | null = null;
      let appliedCouponCode: string | null = null;
      let freeShippingFromCoupon = false;

      const requestedCode = (dto.couponCode ?? cartCouponCode ?? '').trim().toUpperCase();
      if (requestedCode) {
        const evaluated = await this.couponsService.evaluateCoupon({
          code: requestedCode,
          userId: user.id,
          items: preparedItems.map((p) => ({
            categoryId: p.categoryId,
            lineSubtotalPaise: p.lineSubtotalPaise,
          })),
          subtotalPaise,
          db: tx as unknown as never,
          enforceStrict: true,
        });
        if (evaluated) {
          // Atomic global coupon usage claim
          const updatedCoupon = await tx
            .update(coupons)
            .set({ usedCount: sql`${coupons.usedCount} + 1` })
            .where(
              and(
                eq(coupons.id, evaluated.couponId),
                sql`(${coupons.usageLimit} IS NULL OR ${coupons.usedCount} < ${coupons.usageLimit})`,
              ),
            )
            .returning({ id: coupons.id });
          if (updatedCoupon.length === 0) {
            throw new BadRequestException('Coupon global limit reached');
          }
          discountPaise = evaluated.discountPaise;
          freeShippingFromCoupon = evaluated.freeShipping;
          appliedCouponId = evaluated.couponId;
          appliedCouponCode = evaluated.code;
        }
      }

      const freeThreshold = settings?.freeShippingThresholdPaise ?? 199900;
      const flatShipping = settings?.flatShippingPaise ?? 9900;
      const netMerchandise = Math.max(0, subtotalPaise - discountPaise);
      const shippingPaise =
        netMerchandise >= freeThreshold || freeShippingFromCoupon ? 0 : flatShipping;
      const totalPaise = netMerchandise + shippingPaise;

      if (isCod && settings && totalPaise > settings.codMaxOrderPaise) {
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

      const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
      const year = new Date().getFullYear();
      const orderPrefix = settings?.orderPrefix ?? 'SMS-ORD';
      const orderNumber = `${orderPrefix}-${year}-${suffix}`;
      const invoicePrefix = settings?.invoicePrefix ?? 'SMS-INV';
      const invoiceNumber = isCod ? `${invoicePrefix}-${year}-${suffix}` : null;

      const addrSnap = {
        recipientName: address.recipientName,
        phone: address.phone,
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        country: address.country,
        gstin: address.gstin,
      };

      const billingSnap = {
        ...addrSnap,
        checkoutSource: isBuyNow ? 'BUY_NOW' : 'CART',
      };

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          invoiceNumber,
          userId: user.id,
          addressSnapshot: addrSnap,
          billingSnapshot: billingSnap as unknown as typeof addrSnap,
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
          notes: dto.notes?.trim() || null,
        })
        .returning();

      const insertedItems = await tx
        .insert(orderItems)
        .values(orderItemsData.map((oi) => ({ ...oi, orderId: order!.id })))
        .returning();

      if (isCod) {
        await tx.insert(orderStatusHistory).values([
          { orderId: order!.id, toStatus: 'PENDING', note: 'COD order placed' },
          {
            orderId: order!.id,
            fromStatus: 'PENDING',
            toStatus: 'CONFIRMED',
            note: 'COD auto-confirmed',
          },
        ]);
      } else {
        await tx.insert(orderStatusHistory).values({
          orderId: order!.id,
          toStatus: 'PENDING',
          note: 'Awaiting Razorpay payment',
        });
      }

      for (const item of preparedItems) {
        if (isCod) {
          const nextOnHand = item.onHand - item.quantity;
          await tx
            .update(inventory)
            .set({ quantityOnHand: nextOnHand })
            .where(eq(inventory.id, item.inventoryId));
          await tx.insert(stockMovements).values({
            variantId: item.variantId,
            inventoryId: item.inventoryId,
            type: 'STOCK_OUT',
            quantityDelta: -item.quantity,
            balanceAfter: nextOnHand,
            referenceType: 'ORDER',
            referenceId: order!.id,
            reason: `COD order ${order!.orderNumber}`,
            performedById: user.id,
          });
        } else {
          await tx
            .update(inventory)
            .set({ quantityReserved: sql`${inventory.quantityReserved} + ${item.quantity}` })
            .where(eq(inventory.id, item.inventoryId));
          await tx.insert(stockMovements).values({
            variantId: item.variantId,
            inventoryId: item.inventoryId,
            type: 'RESERVE',
            quantityDelta: 0,
            balanceAfter: item.onHand,
            referenceType: 'ORDER',
            referenceId: order!.id,
            reason: `Reserved for order ${order!.orderNumber}`,
            performedById: user.id,
          });
        }
      }

      if (appliedCouponId) {
        await tx.insert(couponUsages).values({
          couponId: appliedCouponId,
          userId: user.id,
          orderId: order!.id,
          discountPaise,
        });
      }

      if (isCod && !isBuyNow && cartIdToClear) {
        await tx.delete(cartItems).where(eq(cartItems.cartId, cartIdToClear));
        await tx.update(carts).set({ couponId: null }).where(eq(carts.id, cartIdToClear));
      }

      return {
        order: { ...order!, items: insertedItems },
        preparedItems,
        appliedCouponId,
      };
    });

    // Phase 2: Create Razorpay order strictly OUTSIDE the database lock
    let razorpayPayload: {
      keyId: string;
      razorpayOrderId: string;
      amountPaise: number;
      currency: string;
    } | null = null;

    if (!isCod) {
      try {
        const rzpOrder = await this.razorpayService.createGatewayOrder({
          amountPaise: createdState.order.totalPaise,
          receipt: createdState.order.orderNumber,
          notes: {
            orderId: createdState.order.id,
            orderNumber: createdState.order.orderNumber,
            userId: user.id,
          },
        });

        await this.drizzle.db.insert(payments).values({
          orderId: createdState.order.id,
          gateway: 'RAZORPAY',
          razorpayOrderId: rzpOrder.id,
          amountPaise: createdState.order.totalPaise,
          currency: 'INR',
          status: 'CREATED',
          rawPayload: rzpOrder as unknown as Record<string, unknown>,
        });

        razorpayPayload = {
          keyId: this.razorpayService.getPublicKeyId()!,
          razorpayOrderId: rzpOrder.id,
          amountPaise: createdState.order.totalPaise,
          currency: 'INR',
        };
      } catch (err) {
        // Compensate immediately if gateway initiation failed so stock is never leaked
        await this.releaseFailedGatewayReservation(
          createdState.order.id,
          createdState.order.orderNumber,
          createdState.appliedCouponId,
          user.id,
        );
        throw err;
      }
    }

    if (isCod) {
      await this.emailDispatcher.sendEmail({
        userId: user.id,
        to: user.email,
        type: 'ORDER_CONFIRMED',
        subject: `Order Confirmed — ${createdState.order.orderNumber}`,
        text: `Your SM Sports COD order ${createdState.order.orderNumber} for ₹${(
          createdState.order.totalPaise / 100
        ).toFixed(2)} has been confirmed.`,
        html: `<p>Thank you for shopping with SM Sports. Order <strong>${createdState.order.orderNumber}</strong> is confirmed.</p>`,
      });
    }

    return { order: createdState.order, razorpay: razorpayPayload };
  }

  private async releaseFailedGatewayReservation(
    orderId: string,
    orderNumber: string,
    appliedCouponId: string | null,
    userId: string,
  ) {
    await this.drizzle.db.transaction(async (tx) => {
      const items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, orderId));

      for (const item of items) {
        const invRes = await tx.execute(
          sql`SELECT id, "quantityOnHand", "quantityReserved" FROM "Inventory" WHERE "variantId" = ${item.variantId} FOR UPDATE`,
        );
        const inv = invRes.rows[0] as
          | { id: string; quantityOnHand: number; quantityReserved: number }
          | undefined;
        if (!inv) continue;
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
            referenceType: 'GATEWAY_ABORT',
            referenceId: orderId,
            reason: `Gateway init aborted for ${orderNumber}`,
            performedById: userId,
          });
        }
      }

      if (appliedCouponId) {
        await tx
          .delete(couponUsages)
          .where(and(eq(couponUsages.orderId, orderId), eq(couponUsages.couponId, appliedCouponId)));
        await tx
          .update(coupons)
          .set({ usedCount: sql`GREATEST(0, ${coupons.usedCount} - 1)` })
          .where(eq(coupons.id, appliedCouponId));
      }

      await tx
        .update(orders)
        .set({
          status: 'CANCELLED',
          paymentStatus: 'FAILED',
          cancelledAt: new Date(),
          cancelReason: 'Payment gateway initiation failed',
        })
        .where(eq(orders.id, orderId));

      await tx.insert(orderStatusHistory).values({
        orderId,
        fromStatus: 'PENDING',
        toStatus: 'CANCELLED',
        note: 'Payment gateway initiation failed; stock released',
        changedById: userId,
      });
    });
  }
}

@ApiTags('Checkout')
@ApiBearerAuth()
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post('preview')
  previewCheckout(
    @CurrentUser() user: AuthUserSummary,
    @Body() dto: PreviewCheckoutDto,
  ) {
    return this.checkoutService.previewCheckout(user, dto);
  }

  @Post()
  createOrder(@CurrentUser() user: AuthUserSummary, @Body() dto: CreateCheckoutDto) {
    return this.checkoutService.createOrderAndInitiatePayment(user, dto);
  }
}

@Module({
  imports: [CouponsModule],
  controllers: [CheckoutController],
  providers: [CheckoutService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
