import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  and,
  asc,
  desc,
  eq,
  products,
  wishlistItems,
  wishlists,
} from '@sm-sports/database';
import { IsOptional, IsString } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';

class ToggleWishlistDto {
  @IsString()
  productId!: string;

  @IsOptional()
  @IsString()
  variantId?: string;
}

@Injectable()
export class WishlistService {
  constructor(private readonly drizzle: DrizzleService) {}

  private async ensureWishlistId(userId: string): Promise<string> {
    const existing = await this.drizzle.db.query.wishlists.findFirst({
      where: eq(wishlists.userId, userId),
    });
    if (existing) return existing.id;
    const [created] = await this.drizzle.db
      .insert(wishlists)
      .values({ userId })
      .onConflictDoNothing()
      .returning({ id: wishlists.id });
    if (created) return created.id;
    const retried = await this.drizzle.db.query.wishlists.findFirst({
      where: eq(wishlists.userId, userId),
    });
    return retried!.id;
  }

  async getWishlist(userId: string) {
    const wishlistId = await this.ensureWishlistId(userId);
    const wl = await this.drizzle.db.query.wishlists.findFirst({
      where: eq(wishlists.id, wishlistId),
      with: {
        items: {
          orderBy: (t) => [desc(t.createdAt)],
          with: {
            product: {
              with: {
                brand: { columns: { name: true, slug: true } },
                images: { orderBy: (img) => [asc(img.sortOrder)], limit: 1 },
                variants: {
                  where: (v) => eq(v.isActive, true),
                  with: { inventory: true },
                },
              },
            },
            variant: true,
          },
        },
      },
    });
    return wl?.items ?? [];
  }

  async addItem(userId: string, dto: ToggleWishlistDto) {
    const product = await this.drizzle.db.query.products.findFirst({
      where: eq(products.id, dto.productId),
      columns: { id: true },
    });
    if (!product) {
      throw new BadRequestException('Product not found');
    }

    const wishlistId = await this.ensureWishlistId(userId);
    await this.drizzle.db
      .insert(wishlistItems)
      .values({
        wishlistId,
        productId: dto.productId,
        variantId: dto.variantId ?? null,
      })
      .onConflictDoUpdate({
        target: [wishlistItems.wishlistId, wishlistItems.productId],
        set: { variantId: dto.variantId ?? null },
      });

    return this.getWishlist(userId);
  }

  async removeItem(userId: string, productId: string) {
    const wl = await this.drizzle.db.query.wishlists.findFirst({
      where: eq(wishlists.userId, userId),
      columns: { id: true },
    });
    if (wl) {
      await this.drizzle.db
        .delete(wishlistItems)
        .where(and(eq(wishlistItems.wishlistId, wl.id), eq(wishlistItems.productId, productId)));
    }
    return this.getWishlist(userId);
  }
}

@ApiTags('Wishlist')
@ApiBearerAuth()
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  getWishlist(@CurrentUser('id') userId: string) {
    return this.wishlistService.getWishlist(userId);
  }

  @Post()
  addItem(@CurrentUser('id') userId: string, @Body() dto: ToggleWishlistDto) {
    return this.wishlistService.addItem(userId, dto);
  }

  @Delete(':productId')
  removeItem(@CurrentUser('id') userId: string, @Param('productId') productId: string) {
    return this.wishlistService.removeItem(userId, productId);
  }
}

@Module({
  controllers: [WishlistController],
  providers: [WishlistService],
  exports: [WishlistService],
})
export class WishlistModule {}
