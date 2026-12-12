import {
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
import { IsOptional, IsString } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infra/prisma/prisma.module';

class ToggleWishlistDto {
  @IsString()
  productId!: string;

  @IsOptional()
  @IsString()
  variantId?: string;
}

@Injectable()
export class WishlistService {
  constructor(private readonly prisma: PrismaService) {}

  async getWishlist(userId: string) {
    const wl = await this.prisma.wishlist.upsert({
      where: { userId },
      update: {},
      create: { userId },
      include: {
        items: {
          orderBy: { createdAt: 'desc' },
          include: {
            product: {
              include: {
                brand: { select: { name: true, slug: true } },
                images: { orderBy: { sortOrder: 'asc' }, take: 1 },
                variants: { where: { isActive: true }, include: { inventory: true } },
              },
            },
            variant: true,
          },
        },
      },
    });
    return wl.items;
  }

  async addItem(userId: string, dto: ToggleWishlistDto) {
    const wl = await this.prisma.wishlist.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
    await this.prisma.wishlistItem.upsert({
      where: { wishlistId_productId: { wishlistId: wl.id, productId: dto.productId } },
      update: { variantId: dto.variantId ?? null },
      create: {
        wishlistId: wl.id,
        productId: dto.productId,
        variantId: dto.variantId ?? null,
      },
    });
    return this.getWishlist(userId);
  }

  async removeItem(userId: string, productId: string) {
    const wl = await this.prisma.wishlist.findUnique({ where: { userId } });
    if (wl) {
      await this.prisma.wishlistItem.deleteMany({
        where: { wishlistId: wl.id, productId },
      });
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
