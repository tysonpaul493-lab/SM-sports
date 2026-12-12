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
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { RedisService } from '../../infra/redis/redis.module';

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
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async findAllPublic() {
    const cacheKey = 'catalog:brands:all';
    const cached = await this.redis.getJson(cacheKey);
    if (cached) return cached;

    const brands = await this.prisma.brand.findMany({
      where: { isActive: true },
      orderBy: [{ isFeatured: 'desc' }, { name: 'asc' }],
      include: { _count: { select: { products: { where: { status: 'PUBLISHED' } } } } },
    });
    await this.redis.setJson(cacheKey, brands, 300);
    return brands;
  }

  findAllAdmin() {
    return this.prisma.brand.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    });
  }

  async create(dto: UpsertBrandDto) {
    const brand = await this.prisma.brand.create({ data: dto });
    await this.redis.del('catalog:brands:all');
    return brand;
  }

  async update(id: string, dto: Partial<UpsertBrandDto>) {
    const brand = await this.prisma.brand.update({ where: { id }, data: dto });
    await this.redis.del('catalog:brands:all');
    return brand;
  }

  async remove(id: string) {
    await this.prisma.brand.delete({ where: { id } });
    await this.redis.del('catalog:brands:all');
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
  create(@Body() dto: UpsertBrandDto) {
    return this.brandsService.create(dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.BRANDS_WRITE)
  @Patch('admin/brands/:id')
  update(@Param('id') id: string, @Body() dto: Partial<UpsertBrandDto>) {
    return this.brandsService.update(id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.BRANDS_WRITE)
  @Delete('admin/brands/:id')
  remove(@Param('id') id: string) {
    return this.brandsService.remove(id);
  }
}

@Module({
  controllers: [BrandsController],
  providers: [BrandsService],
  exports: [BrandsService],
})
export class BrandsModule {}
