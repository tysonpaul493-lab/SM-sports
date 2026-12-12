import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PERMISSION_SLUGS } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';

class CreateReviewDto {
  @IsString()
  productId!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsString()
  title!: string;

  @IsString()
  comment!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];
}

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  private async recalculateProductRating(productId: string) {
    const agg = await this.prisma.review.aggregate({
      where: { productId, isApproved: true },
      _avg: { rating: true },
      _count: { rating: true },
    });
    await this.prisma.product.update({
      where: { id: productId },
      data: {
        ratingAvg: Math.round((agg._avg.rating ?? 0) * 10) / 10,
        reviewCount: agg._count.rating,
      },
    });
  }

  listForProduct(productId: string) {
    return this.prisma.review.findMany({
      where: { productId, isApproved: true },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { id: true, firstName: true, lastName: true } } },
    });
  }

  async create(userId: string, dto: CreateReviewDto) {
    const existing = await this.prisma.review.findUnique({
      where: { productId_userId: { productId: dto.productId, userId } },
    });
    if (existing) {
      throw new BadRequestException('You have already reviewed this product');
    }

    const purchasedOrder = await this.prisma.order.findFirst({
      where: {
        userId,
        paymentStatus: 'PAID',
        items: { some: { productId: dto.productId } },
      },
      select: { id: true },
    });

    const review = await this.prisma.review.create({
      data: {
        productId: dto.productId,
        userId,
        orderId: purchasedOrder?.id,
        rating: dto.rating,
        title: dto.title,
        comment: dto.comment,
        images: dto.images ?? [],
        isVerifiedPurchase: Boolean(purchasedOrder),
        isApproved: true,
      },
    });

    await this.recalculateProductRating(dto.productId);
    return review;
  }

  listAdmin() {
    return this.prisma.review.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        product: { select: { id: true, name: true, slug: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
    });
  }

  async moderate(id: string, isApproved: boolean) {
    const updated = await this.prisma.review.update({
      where: { id },
      data: { isApproved },
    });
    await this.recalculateProductRating(updated.productId);
    return updated;
  }

  async remove(id: string) {
    const review = await this.prisma.review.delete({ where: { id } });
    await this.recalculateProductRating(review.productId);
    return { deleted: true };
  }
}

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('reviews/product/:productId')
  listForProduct(@Param('productId') productId: string) {
    return this.reviewsService.listForProduct(productId);
  }

  @ApiBearerAuth()
  @Post('reviews')
  create(@CurrentUser('id') userId: string, @Body() dto: CreateReviewDto) {
    return this.reviewsService.create(userId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.REVIEWS_MODERATE)
  @Get('admin/reviews')
  listAdmin() {
    return this.reviewsService.listAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.REVIEWS_MODERATE)
  @Patch('admin/reviews/:id')
  moderate(@Param('id') id: string, @Body() body: { isApproved: boolean }) {
    return this.reviewsService.moderate(id, body.isApproved);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.REVIEWS_MODERATE)
  @Delete('admin/reviews/:id')
  remove(@Param('id') id: string) {
    return this.reviewsService.remove(id);
  }
}

@Module({
  controllers: [ReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
