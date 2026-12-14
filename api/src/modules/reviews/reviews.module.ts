import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  and,
  desc,
  eq,
  orderItems,
  orders,
  products,
  reviews,
  sql,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsArray, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { AuditService } from '../audit/audit.module';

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
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  private async recalculateProductRating(productId: string) {
    const [agg] = await this.drizzle.db
      .select({
        avg: sql<number>`COALESCE(AVG(${reviews.rating}), 0)`,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(reviews)
      .where(and(eq(reviews.productId, productId), eq(reviews.isApproved, true)));

    const ratingAvg = Math.round(Number(agg?.avg ?? 0) * 10) / 10;
    const reviewCount = Number(agg?.cnt ?? 0);

    await this.drizzle.db
      .update(products)
      .set({ ratingAvg, reviewCount })
      .where(eq(products.id, productId));
  }

  listForProduct(productId: string) {
    return this.drizzle.db.query.reviews.findMany({
      where: and(eq(reviews.productId, productId), eq(reviews.isApproved, true)),
      orderBy: (r) => [desc(r.createdAt)],
      with: {
        user: { columns: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  async create(userId: string, dto: CreateReviewDto) {
    const existing = await this.drizzle.db.query.reviews.findFirst({
      where: and(eq(reviews.productId, dto.productId), eq(reviews.userId, userId)),
    });
    if (existing) {
      throw new BadRequestException('You have already reviewed this product');
    }

    const purchasedRows = await this.drizzle.db
      .select({ orderId: orders.id })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .where(
        and(
          eq(orders.userId, userId),
          eq(orders.paymentStatus, 'PAID'),
          eq(orderItems.productId, dto.productId),
        ),
      )
      .limit(1);

    const [review] = await this.drizzle.db
      .insert(reviews)
      .values({
        productId: dto.productId,
        userId,
        orderId: purchasedRows[0]?.orderId ?? null,
        rating: dto.rating,
        title: dto.title.trim(),
        comment: dto.comment.trim(),
        images: dto.images ?? [],
        isVerifiedPurchase: purchasedRows.length > 0,
        isApproved: true,
      })
      .returning();

    await this.recalculateProductRating(dto.productId);
    return review;
  }

  listAdmin() {
    return this.drizzle.db.query.reviews.findMany({
      orderBy: (r) => [desc(r.createdAt)],
      with: {
        product: { columns: { id: true, name: true, slug: true } },
        user: { columns: { id: true, email: true, firstName: true, lastName: true } },
      },
    });
  }

  async moderate(id: string, isApproved: boolean, actor: AuthUserSummary) {
    const [updated] = await this.drizzle.db
      .update(reviews)
      .set({ isApproved })
      .where(eq(reviews.id, id))
      .returning();
    if (!updated) throw new NotFoundException('Review not found');

    await this.recalculateProductRating(updated.productId);
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isApproved ? 'APPROVE_REVIEW' : 'HIDE_REVIEW',
      entityType: 'Review',
      entityId: id,
    });
    return updated;
  }

  async remove(id: string, actor: AuthUserSummary) {
    const [deleted] = await this.drizzle.db
      .delete(reviews)
      .where(eq(reviews.id, id))
      .returning();
    if (!deleted) throw new NotFoundException('Review not found');

    await this.recalculateProductRating(deleted.productId);
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_REVIEW',
      entityType: 'Review',
      entityId: id,
    });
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
  moderate(
    @Param('id') id: string,
    @Body() body: { isApproved: boolean },
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.reviewsService.moderate(id, body.isApproved, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.REVIEWS_MODERATE)
  @Delete('admin/reviews/:id')
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.reviewsService.remove(id, actor);
  }
}

@Module({
  controllers: [ReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
