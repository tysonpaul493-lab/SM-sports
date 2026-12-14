import {
  BadRequestException,
  Body,
  ConflictException,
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
  count,
  coupons,
  couponUsages,
  desc,
  eq,
  gte,
  lte,
  type DrizzleDb,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { CurrentUser, RequirePermissions, Roles, Public } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { AuditService } from '../audit/audit.module';

class UpsertCouponDto {
  @IsString()
  code!: string;

  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(['PERCENTAGE', 'FIXED_PAISE', 'FREE_SHIPPING'])
  type!: 'PERCENTAGE' | 'FIXED_PAISE' | 'FREE_SHIPPING';

  @IsInt()
  @Min(0)
  value!: number;

  @IsOptional()
  @IsInt()
  maxDiscountPaise?: number | null;

  @IsOptional()
  @IsInt()
  minOrderPaise?: number;

  @IsOptional()
  @IsInt()
  usageLimit?: number | null;

  @IsOptional()
  @IsInt()
  perUserLimit?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableCategoryIds?: string[];

  @IsString()
  startsAt!: string;

  @IsString()
  expiresAt!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export interface CouponEvaluationLineItem {
  categoryId: string;
  lineSubtotalPaise: number;
}

export interface EvaluatedCouponResult {
  couponId: string;
  code: string;
  title: string;
  type: 'PERCENTAGE' | 'FIXED_PAISE' | 'FREE_SHIPPING';
  discountPaise: number;
  freeShipping: boolean;
  eligibleSubtotalPaise: number;
}

@Injectable()
export class CouponsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  async evaluateCoupon(params: {
    code: string;
    userId?: string;
    items: CouponEvaluationLineItem[];
    subtotalPaise: number;
    db?: DrizzleDb;
    enforceStrict?: boolean;
  }): Promise<EvaluatedCouponResult | null> {
    const db = params.db ?? this.drizzle.db;
    const cleanCode = params.code.trim().toUpperCase();
    const coupon = await db.query.coupons.findFirst({
      where: eq(coupons.code, cleanCode),
    });

    const failOrNull = (msg: string) => {
      if (params.enforceStrict) {
        throw new BadRequestException(msg);
      }
      return null;
    };

    const now = new Date();
    if (!coupon || !coupon.isActive || coupon.startsAt > now || coupon.expiresAt < now) {
      return failOrNull('Invalid or expired coupon code');
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      return failOrNull('Coupon usage limit reached');
    }

    if (params.userId) {
      const [usageRow] = await db
        .select({ cnt: count() })
        .from(couponUsages)
        .where(and(eq(couponUsages.couponId, coupon.id), eq(couponUsages.userId, params.userId)));
      if (Number(usageRow?.cnt ?? 0) >= coupon.perUserLimit) {
        return failOrNull('You have already redeemed this coupon the maximum number of times');
      }
    }

    const categoryRestrictions = Array.isArray(coupon.applicableCategoryIds)
      ? coupon.applicableCategoryIds.filter(Boolean)
      : [];

    const eligibleSubtotalPaise =
      categoryRestrictions.length > 0
        ? params.items
            .filter((item) => categoryRestrictions.includes(item.categoryId))
            .reduce((sum, item) => sum + item.lineSubtotalPaise, 0)
        : params.subtotalPaise;

    if (categoryRestrictions.length > 0 && eligibleSubtotalPaise <= 0) {
      return failOrNull('This coupon applies only to selected product categories not present in your bag');
    }

    if (params.subtotalPaise < coupon.minOrderPaise) {
      return failOrNull(
        `Minimum order value of ₹${Math.round(coupon.minOrderPaise / 100)} required for coupon ${coupon.code}`,
      );
    }

    let discountPaise = 0;
    let freeShipping = false;

    if (coupon.type === 'PERCENTAGE') {
      discountPaise = Math.round((eligibleSubtotalPaise * coupon.value) / 100);
      if (coupon.maxDiscountPaise) {
        discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
      }
      discountPaise = Math.min(eligibleSubtotalPaise, discountPaise);
    } else if (coupon.type === 'FIXED_PAISE') {
      discountPaise = Math.min(eligibleSubtotalPaise, coupon.value);
    } else if (coupon.type === 'FREE_SHIPPING') {
      freeShipping = true;
    }

    return {
      couponId: coupon.id,
      code: coupon.code,
      title: coupon.title,
      type: coupon.type,
      discountPaise,
      freeShipping,
      eligibleSubtotalPaise,
    };
  }

  listPublicActive() {
    const now = new Date();
    return this.drizzle.db
      .select({
        code: coupons.code,
        title: coupons.title,
        description: coupons.description,
        type: coupons.type,
        value: coupons.value,
        minOrderPaise: coupons.minOrderPaise,
        maxDiscountPaise: coupons.maxDiscountPaise,
        applicableCategoryIds: coupons.applicableCategoryIds,
        expiresAt: coupons.expiresAt,
      })
      .from(coupons)
      .where(
        and(eq(coupons.isActive, true), lte(coupons.startsAt, now), gte(coupons.expiresAt, now)),
      )
      .orderBy(desc(coupons.createdAt));
  }

  async listAdmin() {
    const [all, usageCounts] = await Promise.all([
      this.drizzle.db.select().from(coupons).orderBy(desc(coupons.createdAt)),
      this.drizzle.db
        .select({ couponId: couponUsages.couponId, cnt: count() })
        .from(couponUsages)
        .groupBy(couponUsages.couponId),
    ]);
    const usageMap = new Map(usageCounts.map((r) => [r.couponId, Number(r.cnt)]));
    return all.map((c) => ({
      ...c,
      _count: { usages: usageMap.get(c.id) ?? 0 },
    }));
  }

  async create(dto: UpsertCouponDto, actor: AuthUserSummary) {
    const cleanCode = dto.code.trim().toUpperCase();
    const existing = await this.drizzle.db.query.coupons.findFirst({
      where: eq(coupons.code, cleanCode),
    });
    if (existing) {
      throw new ConflictException(`Coupon code "${cleanCode}" already exists`);
    }

    const startsAt = new Date(dto.startsAt);
    const expiresAt = new Date(dto.expiresAt);
    if (expiresAt <= startsAt) {
      throw new BadRequestException('Coupon expiry must be later than start time');
    }
    if (dto.type === 'PERCENTAGE' && (dto.value <= 0 || dto.value > 100)) {
      throw new BadRequestException('Percentage discount value must be between 1 and 100');
    }

    const [coupon] = await this.drizzle.db
      .insert(coupons)
      .values({
        code: cleanCode,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        type: dto.type,
        value: dto.value,
        maxDiscountPaise: dto.maxDiscountPaise ?? null,
        minOrderPaise: dto.minOrderPaise ?? 0,
        usageLimit: dto.usageLimit ?? null,
        perUserLimit: dto.perUserLimit ?? 1,
        applicableCategoryIds: dto.applicableCategoryIds ?? [],
        startsAt,
        expiresAt,
        isActive: dto.isActive ?? true,
      })
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_COUPON',
      entityType: 'Coupon',
      entityId: coupon!.id,
      afterData: { code: coupon!.code },
    });
    return coupon;
  }

  async update(id: string, dto: Partial<UpsertCouponDto>, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.coupons.findFirst({
      where: eq(coupons.id, id),
    });
    if (!existing) throw new NotFoundException('Coupon not found');

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : existing.expiresAt;
    if (expiresAt <= startsAt) {
      throw new BadRequestException('Coupon expiry must be later than start time');
    }

    const [updated] = await this.drizzle.db
      .update(coupons)
      .set({
        ...(dto.code !== undefined ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.value !== undefined ? { value: dto.value } : {}),
        ...(dto.maxDiscountPaise !== undefined ? { maxDiscountPaise: dto.maxDiscountPaise } : {}),
        ...(dto.minOrderPaise !== undefined ? { minOrderPaise: dto.minOrderPaise } : {}),
        ...(dto.usageLimit !== undefined ? { usageLimit: dto.usageLimit } : {}),
        ...(dto.perUserLimit !== undefined ? { perUserLimit: dto.perUserLimit } : {}),
        ...(dto.applicableCategoryIds !== undefined
          ? { applicableCategoryIds: dto.applicableCategoryIds }
          : {}),
        ...(dto.startsAt !== undefined ? { startsAt } : {}),
        ...(dto.expiresAt !== undefined ? { expiresAt } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      })
      .where(eq(coupons.id, id))
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_COUPON',
      entityType: 'Coupon',
      entityId: id,
      beforeData: existing,
      afterData: dto,
    });
    return updated;
  }

  async remove(id: string, actor: AuthUserSummary) {
    const [existing, usageRow] = await Promise.all([
      this.drizzle.db.query.coupons.findFirst({ where: eq(coupons.id, id) }),
      this.drizzle.db
        .select({ cnt: count() })
        .from(couponUsages)
        .where(eq(couponUsages.couponId, id)),
    ]);
    if (!existing) throw new NotFoundException('Coupon not found');

    if (Number(usageRow[0]?.cnt ?? 0) > 0) {
      await this.drizzle.db
        .update(coupons)
        .set({ isActive: false })
        .where(eq(coupons.id, id));
      await this.auditService.log({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'DEACTIVATE_COUPON',
        entityType: 'Coupon',
        entityId: id,
      });
      return { deleted: false, deactivated: true };
    }

    await this.drizzle.db.delete(coupons).where(eq(coupons.id, id));
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_COUPON',
      entityType: 'Coupon',
      entityId: id,
      beforeData: existing,
    });
    return { deleted: true, deactivated: false };
  }
}

@ApiTags('Coupons')
@Controller()
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Public()
  @Get('coupons/active')
  listPublicActive() {
    return this.couponsService.listPublicActive();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.COUPONS_WRITE)
  @Get('admin/coupons')
  listAdmin() {
    return this.couponsService.listAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.COUPONS_WRITE)
  @Post('admin/coupons')
  create(@Body() dto: UpsertCouponDto, @CurrentUser() actor: AuthUserSummary) {
    return this.couponsService.create(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.COUPONS_WRITE)
  @Patch('admin/coupons/:id')
  update(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertCouponDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.couponsService.update(id, dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.COUPONS_WRITE)
  @Delete('admin/coupons/:id')
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.couponsService.remove(id, actor);
  }
}

@Module({
  controllers: [CouponsController],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
