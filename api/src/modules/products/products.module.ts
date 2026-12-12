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
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';
import { RedisService } from '../../infra/redis/redis.module';
import { SearchService } from '../../infra/search/search.module';
import { StorageService } from '../../infra/storage/storage.module';
import { AuditService } from '../audit/audit.module';

class VariantInputDto {
  @IsString()
  sku!: string;

  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  size?: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsString()
  colorHex?: string;

  @IsOptional()
  @IsString()
  weight?: string;

  @IsInt()
  @Min(100)
  mrpPaise!: number;

  @IsInt()
  @Min(100)
  pricePaise!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  costPricePaise?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  initialStock?: number;
}

class CreateProductDto {
  @IsString()
  name!: string;

  @IsString()
  slug!: string;

  @IsString()
  skuPrefix!: string;

  @IsString()
  shortDescription!: string;

  @IsString()
  description!: string;

  @IsString()
  categoryId!: string;

  @IsString()
  brandId!: string;

  @IsInt()
  @Min(100)
  mrpPaise!: number;

  @IsInt()
  @Min(100)
  pricePaise!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  costPricePaise?: number;

  @IsOptional()
  @IsInt()
  gstRateBps?: number;

  @IsOptional()
  @IsString()
  hsnCode?: string;

  @IsOptional()
  @IsInt()
  weightGrams?: number;

  @IsOptional()
  @IsString()
  warrantyInfo?: string;

  @IsOptional()
  @IsString()
  videoUrl?: string;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, string>;

  @IsOptional()
  @IsArray()
  sizeGuide?: Array<Record<string, string>>;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  isTrending?: boolean;

  @IsOptional()
  @IsBoolean()
  isBestSeller?: boolean;

  @IsOptional()
  @IsBoolean()
  isNewArrival?: boolean;

  @IsOptional()
  @IsEnum(['DRAFT', 'PUBLISHED', 'ARCHIVED'])
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  imageUrls?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VariantInputDto)
  variants?: VariantInputDto[];
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly searchService: SearchService,
    private readonly queueService: QueueService,
    private readonly storageService: StorageService,
    private readonly auditService: AuditService,
  ) {}

  private async resolveCategoryAndDescendants(categorySlug: string): Promise<string[]> {
    const all = await this.prisma.category.findMany({
      select: { id: true, slug: true, parentId: true },
    });
    const root = all.find((c) => c.slug === categorySlug);
    if (!root) return [];

    const ids = new Set<string>([root.id]);
    let added = true;
    while (added) {
      added = false;
      for (const c of all) {
        if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) {
          ids.add(c.id);
          added = true;
        }
      }
    }
    return Array.from(ids);
  }

  async listPublic(query: {
    q?: string;
    category?: string;
    brand?: string;
    minPrice?: number;
    maxPrice?: number;
    size?: string;
    color?: string;
    minRating?: number;
    inStock?: string;
    featured?: string;
    trending?: string;
    bestSeller?: string;
    newArrival?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(query.limit) || 12));
    const cacheKey = `catalog:products:${JSON.stringify({ ...query, page, limit })}`;

    const cached = await this.redis.getJson(cacheKey);
    if (cached) return cached;

    const where: Record<string, unknown> = { status: 'PUBLISHED' };

    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { shortDescription: { contains: q, mode: 'insensitive' } },
        { skuPrefix: { contains: q, mode: 'insensitive' } },
        { brand: { name: { contains: q, mode: 'insensitive' } } },
        { category: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    if (query.category) {
      const catIds = await this.resolveCategoryAndDescendants(query.category);
      where.categoryId = catIds.length > 0 ? { in: catIds } : '__nonexistent__';
    }

    if (query.brand) {
      const slugs = query.brand.split(',').filter(Boolean);
      where.brand = { slug: { in: slugs } };
    }

    if (query.minPrice || query.maxPrice) {
      const priceFilter: Record<string, number> = {};
      if (query.minPrice) priceFilter.gte = Number(query.minPrice);
      if (query.maxPrice) priceFilter.lte = Number(query.maxPrice);
      where.pricePaise = priceFilter;
    }

    if (query.minRating) {
      where.ratingAvg = { gte: Number(query.minRating) };
    }

    if (query.featured === 'true') where.isFeatured = true;
    if (query.trending === 'true') where.isTrending = true;
    if (query.bestSeller === 'true') where.isBestSeller = true;
    if (query.newArrival === 'true') where.isNewArrival = true;

    const variantFilter: Record<string, unknown> = { isActive: true };
    if (query.size) variantFilter.size = { in: query.size.split(',').filter(Boolean) };
    if (query.color) variantFilter.color = { in: query.color.split(',').filter(Boolean) };
    if (query.inStock === 'true') {
      variantFilter.inventory = { quantityOnHand: { gt: 0 } };
    }

    if (query.size || query.color || query.inStock === 'true') {
      where.variants = { some: variantFilter };
    }

    let orderBy: Record<string, string> = { createdAt: 'desc' };
    switch (query.sort) {
      case 'price_asc':
        orderBy = { pricePaise: 'asc' };
        break;
      case 'price_desc':
        orderBy = { pricePaise: 'desc' };
        break;
      case 'rating':
        orderBy = { ratingAvg: 'desc' };
        break;
      case 'best_seller':
        orderBy = { isBestSeller: 'desc' };
        break;
      default:
        orderBy = { createdAt: 'desc' };
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          brand: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' } },
          variants: {
            where: { isActive: true },
            include: { inventory: true },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    const normalized = items.map((p) => {
      const availableStock = p.variants.reduce(
        (sum, v) =>
          sum +
          Math.max(
            0,
            (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0),
          ),
        0,
      );
      return {
        ...p,
        availableStock,
      };
    });

    const result = {
      items: normalized,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };

    await this.redis.setJson(cacheKey, result, 60);
    return result;
  }

  async getBySlug(slug: string) {
    const product = await this.prisma.product.findUnique({
      where: { slug },
      include: {
        category: { include: { parent: true } },
        brand: true,
        images: { orderBy: { sortOrder: 'asc' } },
        attributes: true,
        variants: {
          where: { isActive: true },
          orderBy: { pricePaise: 'asc' },
          include: { inventory: true },
        },
        reviews: {
          where: { isApproved: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
    });

    if (!product || product.status !== 'PUBLISHED') {
      throw new NotFoundException('Product not found');
    }

    const related = await this.prisma.product.findMany({
      where: {
        status: 'PUBLISHED',
        id: { not: product.id },
        OR: [{ categoryId: product.categoryId }, { brandId: product.brandId }],
      },
      take: 4,
      include: {
        brand: { select: { name: true, slug: true } },
        category: { select: { name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        variants: { where: { isActive: true }, include: { inventory: true } },
      },
    });

    return {
      ...product,
      variants: product.variants.map((v) => ({
        ...v,
        availableStock: Math.max(
          0,
          (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0),
        ),
      })),
      relatedProducts: related,
    };
  }

  async listAdmin(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    categoryId?: string;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const where: Record<string, unknown> = {};
    if (params.status) where.status = params.status;
    if (params.categoryId) where.categoryId = params.categoryId;
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { skuPrefix: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          category: { select: { id: true, name: true } },
          brand: { select: { id: true, name: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          variants: { include: { inventory: true } },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getByIdAdmin(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        brand: true,
        images: { orderBy: { sortOrder: 'asc' } },
        attributes: true,
        variants: { include: { inventory: true } },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async create(dto: CreateProductDto, actor: AuthUserSummary) {
    const created = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: dto.name,
          slug: dto.slug,
          skuPrefix: dto.skuPrefix,
          shortDescription: dto.shortDescription,
          description: dto.description,
          categoryId: dto.categoryId,
          brandId: dto.brandId,
          mrpPaise: dto.mrpPaise,
          pricePaise: dto.pricePaise,
          costPricePaise: dto.costPricePaise ?? 0,
          gstRateBps: dto.gstRateBps ?? 1800,
          hsnCode: dto.hsnCode ?? '9506',
          weightGrams: dto.weightGrams ?? 500,
          warrantyInfo: dto.warrantyInfo,
          videoUrl: dto.videoUrl || null,
          specifications: dto.specifications ?? {},
          sizeGuide: dto.sizeGuide ?? undefined,
          isFeatured: dto.isFeatured ?? false,
          isTrending: dto.isTrending ?? false,
          isBestSeller: dto.isBestSeller ?? false,
          isNewArrival: dto.isNewArrival ?? true,
          status: dto.status ?? 'PUBLISHED',
        },
      });

      if (dto.imageUrls?.length) {
        await tx.productImage.createMany({
          data: dto.imageUrls.map((url, idx) => ({
            productId: product.id,
            url,
            altText: `${product.name} image ${idx + 1}`,
            sortOrder: idx,
            isPrimary: idx === 0,
          })),
        });
      }

      const variants =
        dto.variants && dto.variants.length > 0
          ? dto.variants
          : [
              {
                sku: `${dto.skuPrefix}-STD`,
                title: 'Standard',
                mrpPaise: dto.mrpPaise,
                pricePaise: dto.pricePaise,
                costPricePaise: dto.costPricePaise ?? 0,
                initialStock: 10,
              },
            ];

      for (const v of variants) {
        const variant = await tx.productVariant.create({
          data: {
            productId: product.id,
            sku: v.sku,
            title: v.title,
            size: v.size,
            color: v.color,
            colorHex: v.colorHex,
            weight: v.weight,
            mrpPaise: v.mrpPaise,
            pricePaise: v.pricePaise,
            costPricePaise: v.costPricePaise ?? dto.costPricePaise ?? 0,
            imageUrl: dto.imageUrls?.[0] ?? null,
          },
        });
        const initialStock = v.initialStock ?? 0;
        const inv = await tx.inventory.create({
          data: {
            variantId: variant.id,
            quantityOnHand: initialStock,
          },
        });
        if (initialStock > 0) {
          await tx.stockMovement.create({
            data: {
              variantId: variant.id,
              inventoryId: inv.id,
              type: 'STOCK_IN',
              quantityDelta: initialStock,
              balanceAfter: initialStock,
              referenceType: 'PRODUCT_CREATE',
              referenceId: product.id,
              reason: 'Initial stock on product creation',
              performedById: actor.id,
            },
          });
        }
      }

      return product;
    });

    await this.redis.delByPrefix('catalog:products:');
    await this.queueService.enqueueProductSync(created.id);
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_PRODUCT',
      entityType: 'Product',
      entityId: created.id,
      afterData: { name: created.name, slug: created.slug },
    });

    return this.getByIdAdmin(created.id);
  }

  async update(id: string, dto: Partial<CreateProductDto>, actor: AuthUserSummary) {
    const { imageUrls, variants, ...rest } = dto;
    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        ...rest,
        videoUrl: rest.videoUrl === '' ? null : rest.videoUrl,
      },
    });

    await this.redis.delByPrefix('catalog:products:');
    await this.queueService.enqueueProductSync(updated.id);
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_PRODUCT',
      entityType: 'Product',
      entityId: id,
      afterData: rest,
    });
    return this.getByIdAdmin(id);
  }

  async updateStatus(
    id: string,
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
    actor: AuthUserSummary,
  ) {
    const updated = await this.prisma.product.update({ where: { id }, data: { status } });
    await this.redis.delByPrefix('catalog:products:');
    await this.queueService.enqueueProductSync(id);
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `PRODUCT_STATUS_${status}`,
      entityType: 'Product',
      entityId: id,
    });
    return updated;
  }

  async uploadImages(productId: string, req: FastifyRequest) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException('Product not found');

    const currentMax = await this.prisma.productImage.count({ where: { productId } });
    const uploaded: Array<{ id: string; url: string; sortOrder: number }> = [];
    let index = currentMax;

    const parts = req.parts();
    for await (const part of parts) {
      if (part.type === 'file') {
        const buffer = await part.toBuffer();
        const saved = await this.storageService.uploadFile(
          buffer,
          part.filename,
          part.mimetype,
          'products',
        );
        const img = await this.prisma.productImage.create({
          data: {
            productId,
            url: saved.url,
            publicId: saved.publicId,
            altText: product.name,
            sortOrder: index,
            isPrimary: index === 0,
          },
        });
        uploaded.push({ id: img.id, url: img.url, sortOrder: img.sortOrder });
        index++;
      }
    }

    if (uploaded.length === 0) {
      throw new BadRequestException('No valid image files found in request');
    }

    await this.redis.delByPrefix('catalog:products:');
    await this.queueService.enqueueProductSync(productId);
    return uploaded;
  }

  async reorderImages(productId: string, imageIds: string[]) {
    await this.prisma.$transaction(
      imageIds.map((id, idx) =>
        this.prisma.productImage.update({
          where: { id, productId },
          data: { sortOrder: idx, isPrimary: idx === 0 },
        }),
      ),
    );
    await this.redis.delByPrefix('catalog:products:');
    return this.prisma.productImage.findMany({
      where: { productId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async deleteImage(productId: string, imageId: string) {
    await this.prisma.productImage.delete({ where: { id: imageId, productId } });
    await this.redis.delByPrefix('catalog:products:');
    return { deleted: true };
  }
}

@ApiTags('Products')
@Controller()
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly searchService: SearchService,
  ) {}

  @Public()
  @Get('products')
  listPublic(@Query() query: Record<string, string>) {
    return this.productsService.listPublic({
      ...query,
      minPrice: query.minPrice ? Number(query.minPrice) : undefined,
      maxPrice: query.maxPrice ? Number(query.maxPrice) : undefined,
      minRating: query.minRating ? Number(query.minRating) : undefined,
      page: query.page ? Number(query.page) : undefined,
      limit: query.limit ? Number(query.limit) : undefined,
    });
  }

  @Public()
  @Get('products/search/autocomplete')
  autocomplete(@Query('q') q = '', @Query('limit') limit?: number) {
    return this.searchService.autocomplete(q, limit ? Number(limit) : 8);
  }

  @Public()
  @Get('products/:slug')
  getBySlug(@Param('slug') slug: string) {
    return this.productsService.getBySlug(slug);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_READ)
  @Get('admin/products')
  listAdmin(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('categoryId') categoryId?: string,
  ) {
    return this.productsService.listAdmin({ page, limit, search, status, categoryId });
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_READ)
  @Get('admin/products/:id')
  getByIdAdmin(@Param('id') id: string) {
    return this.productsService.getByIdAdmin(id);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
  @Post('admin/products')
  create(@Body() dto: CreateProductDto, @CurrentUser() actor: AuthUserSummary) {
    return this.productsService.create(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
  @Patch('admin/products/:id')
  update(
    @Param('id') id: string,
    @Body() dto: Partial<CreateProductDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.productsService.update(id, dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
  @Patch('admin/products/:id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() body: { status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' },
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.productsService.updateStatus(id, body.status, actor);
  }

  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
  @Post('admin/products/:id/images')
  uploadImages(@Param('id') id: string, @Req() req: FastifyRequest) {
    return this.productsService.uploadImages(id, req);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
  @Patch('admin/products/:id/images/reorder')
  reorderImages(@Param('id') id: string, @Body() body: { imageIds: string[] }) {
    return this.productsService.reorderImages(id, body.imageIds);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_DELETE)
  @Delete('admin/products/:id/images/:imageId')
  deleteImage(@Param('id') id: string, @Param('imageId') imageId: string) {
    return this.productsService.deleteImage(id, imageId);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
  @Post('admin/products/reindex')
  reindex() {
    return this.searchService.reindexAllProducts();
  }
}

@Module({
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
