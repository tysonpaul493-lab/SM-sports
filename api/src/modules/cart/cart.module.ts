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
import { ApiTags } from '@nestjs/swagger';
import {
  and,
  asc,
  cartItems,
  carts,
  eq,
  productVariants,
  storeSettings,
} from '@sm-sports/database';
import { calculateGstBreakdown, type AuthUserSummary } from '@sm-sports/shared';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { CouponsModule, CouponsService } from '../coupons/coupons.module';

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
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly couponsService: CouponsService,
  ) {}

  private async resolveCart(userId?: string, sessionId?: string) {
    if (userId) {
      const existing = await this.drizzle.db.query.carts.findFirst({
        where: eq(carts.userId, userId),
      });
      if (existing) return existing;
      const [created] = await this.drizzle.db
        .insert(carts)
        .values({ userId })
        .onConflictDoNothing()
        .returning();
      return (
        created ??
        (await this.drizzle.db.query.carts.findFirst({ where: eq(carts.userId, userId) }))!
      );
    }
    if (!sessionId) {
      throw new BadRequestException('Provide x-cart-session header or sign in');
    }
    const existing = await this.drizzle.db.query.carts.findFirst({
      where: eq(carts.sessionId, sessionId),
    });
    if (existing) return existing;
    const [created] = await this.drizzle.db
      .insert(carts)
      .values({ sessionId })
      .onConflictDoNothing()
      .returning();
    return (
      created ??
      (await this.drizzle.db.query.carts.findFirst({ where: eq(carts.sessionId, sessionId) }))!
    );
  }

  async getCart(userId?: string, sessionId?: string) {
    const settings = await this.drizzle.db.query.storeSettings.findFirst({
      where: eq(storeSettings.id, 'default'),
    });
    const freeShippingThreshold = settings?.freeShippingThresholdPaise ?? 199900;
    const flatShipping = settings?.flatShippingPaise ?? 9900;

    if (!userId && !sessionId) {
      return {
        items: [],
        itemCount: 0,
        subtotalPaise: 0,
        discountPaise: 0,
        shippingPaise: 0,
        taxPaise: 0,
        totalPaise: 0,
        freeShippingRemainingPaise: freeShippingThreshold,
        freeShippingThresholdPaise: freeShippingThreshold,
        flatShippingPaise: flatShipping,
        coupon: null,
      };
    }

    const cart = await this.resolveCart(userId, sessionId);
    const fullCart = await this.drizzle.db.query.carts.findFirst({
      where: eq(carts.id, cart.id),
      with: {
        coupon: true,
        items: {
          orderBy: (ci) => [asc(ci.createdAt)],
          with: {
            variant: {
              with: {
                inventory: true,
                product: {
                  columns: {
                    id: true,
                    name: true,
                    slug: true,
                    categoryId: true,
                    gstRateBps: true,
                    hsnCode: true,
                  },
                  with: {
                    brand: { columns: { name: true } },
                    images: { orderBy: (img) => [asc(img.sortOrder)], limit: 1 },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!fullCart) {
      throw new NotFoundException('Cart not found');
    }

    let subtotalPaise = 0;
    let totalTaxPaise = 0;

    const evalLines: Array<{ categoryId: string; lineSubtotalPaise: number }> = [];

    const items = fullCart.items.map((item) => {
      const lineTotalPaise = item.variant.pricePaise * item.quantity;
      const availableStock = Math.max(
        0,
        (item.variant.inventory?.quantityOnHand ?? 0) -
          (item.variant.inventory?.quantityReserved ?? 0),
      );
      subtotalPaise += lineTotalPaise;
      evalLines.push({
        categoryId: item.variant.product.categoryId,
        lineSubtotalPaise: lineTotalPaise,
      });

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
    let validCouponSummary: { code: string; title: string; type: string } | null = null;

    if (fullCart.coupon && subtotalPaise > 0) {
      const evaluated = await this.couponsService.evaluateCoupon({
        code: fullCart.coupon.code,
        userId,
        items: evalLines,
        subtotalPaise,
        enforceStrict: false,
      });
      if (evaluated) {
        discountPaise = evaluated.discountPaise;
        freeShippingFromCoupon = evaluated.freeShipping;
        validCouponSummary = {
          code: evaluated.code,
          title: evaluated.title,
          type: evaluated.type,
        };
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
      freeShippingThresholdPaise: freeShippingThreshold,
      flatShippingPaise: flatShipping,
      coupon: validCouponSummary,
    };
  }

  async addItem(dto: AddCartItemDto, userId?: string, sessionId?: string) {
    const qty = dto.quantity ?? 1;
    const variant = await this.drizzle.db.query.productVariants.findFirst({
      where: eq(productVariants.id, dto.variantId),
      with: { inventory: true, product: { columns: { status: true } } },
    });
    if (!variant || !variant.isActive || variant.product.status !== 'PUBLISHED') {
      throw new NotFoundException('Product variant unavailable');
    }
    const available = Math.max(
      0,
      (variant.inventory?.quantityOnHand ?? 0) - (variant.inventory?.quantityReserved ?? 0),
    );
    const cart = await this.resolveCart(userId, sessionId);
    const existingItem = await this.drizzle.db.query.cartItems.findFirst({
      where: and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, dto.variantId)),
    });
    const desiredQty = (existingItem?.quantity ?? 0) + qty;
    if (desiredQty > available) {
      throw new BadRequestException(`Only ${available} unit(s) available in stock`);
    }

    await this.drizzle.db
      .insert(cartItems)
      .values({
        cartId: cart.id,
        variantId: dto.variantId,
        quantity: desiredQty,
      })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.variantId],
        set: { quantity: desiredQty, updatedAt: new Date() },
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
    const item = await this.drizzle.db.query.cartItems.findFirst({
      where: and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)),
      with: { variant: { with: { inventory: true } } },
    });
    if (!item) throw new NotFoundException('Cart item not found');

    if (dto.quantity <= 0) {
      await this.drizzle.db.delete(cartItems).where(eq(cartItems.id, item.id));
    } else {
      const available = Math.max(
        0,
        (item.variant.inventory?.quantityOnHand ?? 0) -
          (item.variant.inventory?.quantityReserved ?? 0),
      );
      if (dto.quantity > available) {
        throw new BadRequestException(`Only ${available} unit(s) available in stock`);
      }
      await this.drizzle.db
        .update(cartItems)
        .set({ quantity: dto.quantity })
        .where(eq(cartItems.id, item.id));
    }

    return this.getCart(userId, sessionId);
  }

  async removeItem(itemId: string, userId?: string, sessionId?: string) {
    const cart = await this.resolveCart(userId, sessionId);
    await this.drizzle.db
      .delete(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)));
    return this.getCart(userId, sessionId);
  }

  async applyCoupon(code: string, userId?: string, sessionId?: string) {
    const cart = await this.resolveCart(userId, sessionId);
    const fullCart = await this.drizzle.db.query.carts.findFirst({
      where: eq(carts.id, cart.id),
      with: {
        items: {
          with: {
            variant: { with: { product: { columns: { categoryId: true } } } },
          },
        },
      },
    });
    if (!fullCart || fullCart.items.length === 0) {
      throw new BadRequestException('Add items to your cart before applying a coupon');
    }

    const evalLines = fullCart.items.map((item) => ({
      categoryId: item.variant.product.categoryId,
      lineSubtotalPaise: item.variant.pricePaise * item.quantity,
    }));
    const subtotalPaise = evalLines.reduce((sum, l) => sum + l.lineSubtotalPaise, 0);

    const evaluated = await this.couponsService.evaluateCoupon({
      code,
      userId,
      items: evalLines,
      subtotalPaise,
      enforceStrict: true,
    });

    await this.drizzle.db
      .update(carts)
      .set({ couponId: evaluated!.couponId })
      .where(eq(carts.id, cart.id));

    return this.getCart(userId, sessionId);
  }

  async removeCoupon(userId?: string, sessionId?: string) {
    const cart = await this.resolveCart(userId, sessionId);
    await this.drizzle.db.update(carts).set({ couponId: null }).where(eq(carts.id, cart.id));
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
  imports: [CouponsModule],
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
