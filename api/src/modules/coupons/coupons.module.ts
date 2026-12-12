import {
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
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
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
  maxDiscountPaise?: number;

  @IsOptional()
  @IsInt()
  minOrderPaise?: number;

  @IsOptional()
  @IsInt()
  usageLimit?: number;

  @IsOptional()
  @IsInt()
  perUserLimit?: number;

  @IsString()
  startsAt!: string;

  @IsString()
  expiresAt!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class CouponsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  listPublicActive() {
    const now = new Date();
    return this.prisma.coupon.findMany({
      where: { isActive: true, startsAt: { lte: now }, expiresAt: { gte: now } },
      select: {
        code: true,
        title: true,
        description: true,
        type: true,
        value: true,
        minOrderPaise: true,
        maxDiscountPaise: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  listAdmin() {
    return this.prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { usages: true } } },
    });
  }

  async create(dto: UpsertCouponDto, actor: AuthUserSummary) {
    const coupon = await this.prisma.coupon.create({
      data: {
        ...dto,
        code: dto.code.trim().toUpperCase(),
        startsAt: new Date(dto.startsAt),
        expiresAt: new Date(dto.expiresAt),
      },
    });
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_COUPON',
      entityType: 'Coupon',
      entityId: coupon.id,
      afterData: { code: coupon.code },
    });
    return coupon;
  }

  update(id: string, dto: Partial<UpsertCouponDto>) {
    return this.prisma.coupon.update({
      where: { id },
      data: {
        ...dto,
        code: dto.code ? dto.code.trim().toUpperCase() : undefined,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : undefined,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
    });
  }

  remove(id: string) {
    return this.prisma.coupon.delete({ where: { id } });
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
  update(@Param('id') id: string, @Body() dto: Partial<UpsertCouponDto>) {
    return this.couponsService.update(id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.COUPONS_WRITE)
  @Delete('admin/coupons/:id')
  remove(@Param('id') id: string) {
    return this.couponsService.remove(id);
  }
}

@Module({
  controllers: [CouponsController],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
