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
import { asc, brands, count, desc, eq, products } from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { AuditService } from '../audit/audit.module';

class UpsertBrandDto {
  @IsString()
  name!: string;

  @IsString()
  slug!: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;

  @IsOptional()
  @IsString()
  bannerUrl?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class BrandsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  async findAllPublic() {
    const [all, prodCounts] = await Promise.all([
      this.drizzle.db
        .select()
        .from(brands)
        .where(eq(brands.isActive, true))
        .orderBy(desc(brands.isFeatured), asc(brands.name)),
      this.drizzle.db
        .select({ brandId: products.brandId, cnt: count() })
        .from(products)
        .where(eq(products.status, 'PUBLISHED'))
        .groupBy(products.brandId),
    ]);
    const countMap = new Map(prodCounts.map((r) => [r.brandId, Number(r.cnt)]));
    return all.map((b) => ({
      ...b,
      _count: { products: countMap.get(b.id) ?? 0 },
    }));
  }

  async findAllAdmin() {
    const [all, prodCounts] = await Promise.all([
      this.drizzle.db.select().from(brands).orderBy(asc(brands.name)),
      this.drizzle.db
        .select({ brandId: products.brandId, cnt: count() })
        .from(products)
        .groupBy(products.brandId),
    ]);
    const countMap = new Map(prodCounts.map((r) => [r.brandId, Number(r.cnt)]));
    return all.map((b) => ({
      ...b,
      _count: { products: countMap.get(b.id) ?? 0 },
    }));
  }

  async create(dto: UpsertBrandDto, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.brands.findFirst({
      where: eq(brands.slug, dto.slug.trim()),
    });
    if (existing) {
      throw new ConflictException(`Brand slug "${dto.slug}" already exists`);
    }
    const [brand] = await this.drizzle.db
      .insert(brands)
      .values({
        name: dto.name.trim(),
        slug: dto.slug.trim(),
        logoUrl: dto.logoUrl ?? null,
        bannerUrl: dto.bannerUrl ?? null,
        description: dto.description ?? null,
        country: dto.country ?? null,
        isFeatured: dto.isFeatured ?? false,
        isActive: dto.isActive ?? true,
      })
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_BRAND',
      entityType: 'Brand',
      entityId: brand!.id,
      afterData: brand,
    });
    return brand;
  }

  async update(id: string, dto: Partial<UpsertBrandDto>, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.brands.findFirst({
      where: eq(brands.id, id),
    });
    if (!existing) throw new NotFoundException('Brand not found');

    const [brand] = await this.drizzle.db
      .update(brands)
      .set({
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug.trim() } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl } : {}),
        ...(dto.bannerUrl !== undefined ? { bannerUrl: dto.bannerUrl } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.country !== undefined ? { country: dto.country } : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      })
      .where(eq(brands.id, id))
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_BRAND',
      entityType: 'Brand',
      entityId: id,
      beforeData: existing,
      afterData: dto,
    });
    return brand;
  }

  async remove(id: string, actor: AuthUserSummary) {
    const [existing, prodCount] = await Promise.all([
      this.drizzle.db.query.brands.findFirst({ where: eq(brands.id, id) }),
      this.drizzle.db.select({ cnt: count() }).from(products).where(eq(products.brandId, id)),
    ]);
    if (!existing) throw new NotFoundException('Brand not found');
    if (Number(prodCount[0]?.cnt ?? 0) > 0) {
      throw new BadRequestException(
        'Cannot delete brand while products belong to it. Reassign products or set brand inactive.',
      );
    }

    await this.drizzle.db.delete(brands).where(eq(brands.id, id));
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_BRAND',
      entityType: 'Brand',
      entityId: id,
      beforeData: existing,
    });
    return { deleted: true };
  }
}

@ApiTags('Brands')
@Controller()
export class BrandsController {
  constructor(private readonly brandsService: BrandsService) {}

  @Public()
  @Get('brands')
  findAllPublic() {
    return this.brandsService.findAllPublic();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.BRANDS_WRITE)
  @Get('admin/brands')
  findAllAdmin() {
    return this.brandsService.findAllAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.BRANDS_WRITE)
  @Post('admin/brands')
  create(@Body() dto: UpsertBrandDto, @CurrentUser() actor: AuthUserSummary) {
    return this.brandsService.create(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.BRANDS_WRITE)
  @Patch('admin/brands/:id')
  update(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertBrandDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.brandsService.update(id, dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.BRANDS_WRITE)
  @Delete('admin/brands/:id')
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.brandsService.remove(id, actor);
  }
}

@Module({
  controllers: [BrandsController],
  providers: [BrandsService],
  exports: [BrandsService],
})
export class BrandsModule {}
