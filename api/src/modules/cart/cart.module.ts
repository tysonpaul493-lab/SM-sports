import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { calculateGstBreakdown, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infra/prisma/prisma.module';

class AddCartItemDto {
  @IsString()
  variantId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}

class UpdateCartItemDto {
  @IsInt()
  @Min(0)
  quantity!: number;
}

class ApplyCouponDto {
  @IsString()
  code!: string;
}

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveCart(userId?: string, sessionId?: string) {
    if (userId) {
      return this.prisma.cart.upsert({
        where: { userId },
        update: {},
        create: { userId },
      });
    }
    if (!sessionId) {
      throw new BadRequestException('Provide x-cart-session header or sign in');
    }
    return this.prisma.cart.upsert({
      where: { sessionId },
      update: {},
      create: { sessionId },
    });
  }

  async getCart(userId?: string, sessionId?: string) {
    if (!userId && !sessionId) {
      return {
        items: [],
        subtotalPaise: 0,
        discountPaise: 0,
        shippingPaise: 0,
        taxPaise: 0,
        totalPaise: 0,
        freeShippingRemainingPaise: 199900,
        coupon: null,
      };
    }

    const cart = await this.resolveCart(userId, sessionId);
    const fullCart = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cart.id },
      include: {
        coupon: true,
        items: {
          orderBy: { createdAt: 'asc' },
          include: {
            variant: {
              include: {
                inventory: true,
                product: {
                  select: {
                    id: true,
                    name: true,
                    slug: true,
                    gstRateBps: true,
                    hsnCode: true,
                    brand: { select: { name: true } },
                    images: { orderBy: { sortOrder: 'asc' }, take: 1 },
                  },
                },
              },
            },
          },
        },
      },
    });

    const settings = await this.prisma.storeSettings.findUnique({ where: { id: 'default' } });
    const freeShippingThreshold = settings?.freeShippingThresholdPaise ?? 199900;
    const flatShipping = settings?.flatShippingPaise ?? 9900;

    let subtotalPaise = 0;
    let totalTaxPaise = 0;

    const items = fullCart.items.map((item) => {
      const lineTotalPaise = item.variant.pricePaise * item.quantity;
      const availableStock = Math.max(
        0,
        (item.variant.inventory?.quantityOnHand ?? 0) -
          (item.variant.inventory?.quantityReserved ?? 0),
      );
      subtotalPaise += lineTotalPaise;
      const gst = calculateGstBreakdown({
        inclusiveTotalPaise: lineTotalPaise,
        gstRateBps: item.variant.product.gstRateBps,
        sellerStateCode: settings?.stateCode ?? '27',
        buyerStateCode: settings?.stateCode ?? '27',
      });
      totalTaxPaise += gst.totalTaxPaise;

      return {
        id: item.id,
        variantId: item.variantId,
        quantity: item.quantity,
        lineTotalPaise,
        availableStock,
        variant: {
          id: item.variant.id,
          sku: item.variant.sku,
          title: item.variant.title,
          size: item.variant.size,
          color: item.variant.color,
          pricePaise: item.variant.pricePaise,
          mrpPaise: item.variant.mrpPaise,
          imageUrl: item.variant.imageUrl ?? item.variant.product.images[0]?.url ?? null,
        },
        product: item.variant.product,
      };
    });

    let discountPaise = 0;
    let freeShippingFromCoupon = false;
    const now = new Date();
    let validCoupon = fullCart.coupon;

    if (
      validCoupon &&
      (!validCoupon.isActive ||
        validCoupon.startsAt > now ||
        validCoupon.expiresAt < now ||
        subtotalPaise < validCoupon.minOrderPaise)
    ) {
      validCoupon = null;
    }

    if (validCoupon && subtotalPaise > 0) {
      if (validCoupon.type === 'PERCENTAGE') {
        discountPaise = Math.round((subtotalPaise * validCoupon.value) / 100);
        if (validCoupon.maxDiscountPaise) {
          discountPaise = Math.min(discountPaise, validCoupon.maxDiscountPaise);
        }
      } else if (validCoupon.type === 'FIXED_PAISE') {
        discountPaise = Math.min(subtotalPaise, validCoupon.value);
      } else if (validCoupon.type === 'FREE_SHIPPING') {
        freeShippingFromCoupon = true;
      }
    }

    const netMerchandise = Math.max(0, subtotalPaise - discountPaise);
    const shippingPaise =
      netMerchandise === 0 ||
      netMerchandise >= freeShippingThreshold ||
      freeShippingFromCoupon
        ? 0
        : flatShipping;

    return {
      id: fullCart.id,
      items,
      itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
      subtotalPaise,
      discountPaise,
      shippingPaise,
      taxPaise: totalTaxPaise,
      totalPaise: netMerchandise + shippingPaise,
      freeShippingRemainingPaise: Math.max(0, freeShippingThreshold - netMerchandise),
      coupon: validCoupon
        ? { code: validCoupon.code, title: validCoupon.title, type: validCoupon.type }
        : null,
    };
  }

  async addItem(dto: AddCartItemDto, userId?: string, sessionId?: string) {
    const qty = dto.quantity ?? 1;
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: dto.variantId },
      include: { inventory: true },
    });
    if (!variant || !variant.isActive) {
      throw new NotFoundException('Product variant unavailable');
    }
    const available = Math.max(
      0,
      (variant.inventory?.quantityOnHand ?? 0) -
        (variant.inventory?.quantityReserved ?? 0),
    );
    const cart = await this.resolveCart(userId, sessionId);
    const existingItem = await this.prisma.cartItem.findUnique({
      where: { cartId_variantId: { cartId: cart.id, variantId: dto.variantId } },
    });
    const desiredQty = (existingItem?.quantity ?? 0) + qty;
    if (desiredQty > available) {
      throw new BadRequestException(`Only ${available} unit(s) available in stock`);
    }

    await this.prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId: dto.variantId } },
      update: { quantity: desiredQty },
      create: { cartId: cart.id, variantId: dto.variantId, quantity: qty },
    });

    return this.getCart(userId, sessionId);
  }

  async updateItem(
    itemId: string,
    dto: UpdateCartItemDto,
    userId?: string,
    sessionId?: string,
  ) {
    const cart = await this.resolveCart(userId, sessionId);
    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
      include: { variant: { include: { inventory: true } } },
    });
    if (!item) throw new NotFoundException('Cart item not found');

    if (dto.quantity <= 0) {
      await this.prisma.cartItem.delete({ where: { id: item.id } });
    } else {
      const available = Math.max(
        0,
        (item.variant.inventory?.quantityOnHand ?? 0) -
          (item.variant.inventory?.quantityReserved ?? 0),
      );
      if (dto.quantity > available) {
        throw new BadRequestException(`Only ${available} unit(s) available in stock`);
      }
      await this.prisma.cartItem.update({
        where: { id: item.id },
        data: { quantity: dto.quantity },
      });
    }

    return this.getCart(userId, sessionId);
  }

  async removeItem(itemId: string, userId?: string, sessionId?: string) {
    const cart = await this.resolveCart(userId, sessionId);
    await this.prisma.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
    return this.getCart(userId, sessionId);
  }

  async applyCoupon(code: string, userId?: string, sessionId?: string) {
    const cart = await this.resolveCart(userId, sessionId);
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: code.trim().toUpperCase() },
    });
    const now = new Date();
    if (!coupon || !coupon.isActive || coupon.startsAt > now || coupon.expiresAt < now) {
      throw new BadRequestException('Invalid or expired coupon code');
    }
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestException('Coupon usage limit reached');
    }

    const summary = await this.getCart(userId, sessionId);
    if (summary.subtotalPaise < coupon.minOrderPaise) {
      throw new BadRequestException(
        `Minimum order value of ₹${Math.round(coupon.minOrderPaise / 100)} required for this coupon`,
      );
    }

    await this.prisma.cart.update({
      where: { id: cart.id },
      data: { couponId: coupon.id },
    });
    return this.getCart(userId, sessionId);
  }

  async removeCoupon(userId?: string, sessionId?: string) {
    const cart = await this.resolveCart(userId, sessionId);
    await this.prisma.cart.update({
      where: { id: cart.id },
      data: { couponId: null },
    });
    return this.getCart(userId, sessionId);
  }
}

@ApiTags('Cart')
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Public()
  @Get()
  getCart(
    @CurrentUser() user: AuthUserSummary | undefined,
    @Headers('x-cart-session') sessionId?: string,
  ) {
    return this.cartService.getCart(user?.id, sessionId);
  }

  @Public()
  @Post('items')
  addItem(
    @Body() dto: AddCartItemDto,
    @CurrentUser() user: AuthUserSummary | undefined,
    @Headers('x-cart-session') sessionId?: string,
  ) {
    return this.cartService.addItem(dto, user?.id, sessionId);
  }

  @Public()
  @Patch('items/:itemId')
  updateItem(
    @Param('itemId') itemId: string,
    @Body() dto: UpdateCartItemDto,
    @CurrentUser() user: AuthUserSummary | undefined,
    @Headers('x-cart-session') sessionId?: string,
  ) {
    return this.cartService.updateItem(itemId, dto, user?.id, sessionId);
  }

  @Public()
  @Delete('items/:itemId')
  removeItem(
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthUserSummary | undefined,
    @Headers('x-cart-session') sessionId?: string,
  ) {
    return this.cartService.removeItem(itemId, user?.id, sessionId);
  }

  @Public()
  @Post('coupon')
  applyCoupon(
    @Body() dto: ApplyCouponDto,
    @CurrentUser() user: AuthUserSummary | undefined,
    @Headers('x-cart-session') sessionId?: string,
  ) {
    return this.cartService.applyCoupon(dto.code, user?.id, sessionId);
  }

  @Public()
  @Delete('coupon')
  removeCoupon(
    @CurrentUser() user: AuthUserSummary | undefined,
    @Headers('x-cart-session') sessionId?: string,
  ) {
    return this.cartService.removeCoupon(user?.id, sessionId);
  }
}

@Module({
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
