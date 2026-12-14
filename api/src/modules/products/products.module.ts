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
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import {
  and,
  asc,
  brands,
  categories,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  inventory,
  lte,
  ne,
  or,
  orderItems,
  productAttributes,
  productImages,
  products,
  productVariants,
  sql,
  stockMovements,
  type SQL,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { Type } from 'class-transformer';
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
import type { FastifyRequest } from 'fastify';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { DatabaseSearchService } from '../../infra/search/database-search.module';
import { StorageService } from '../../infra/storage/storage.module';
import { AuditService } from '../audit/audit.module';

class VariantInputDto {
  @IsOptional()
  @IsString()
  id?: string;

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

class ProductAttributeDto {
  @IsOptional()
  @IsString()
  groupName?: string;

  @IsString()
  name!: string;

  @IsString()
  value!: string;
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
  @IsString()
  metaTitle?: string;

  @IsOptional()
  @IsString()
  metaDescription?: string;

  @IsOptional()
  @IsObject()
  specifications?: Record<string, string>;

  @IsOptional()
  @IsArray()
  sizeGuide?: Array<{
    size: string;
    chestOrLength: string;
    waistOrWidth: string;
    fitNote?: string;
  }>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductAttributeDto)
  attributes?: ProductAttributeDto[];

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

class AttachImageUrlDto {
  @IsString()
  url!: string;

  @IsOptional()
  @IsString()
  altText?: string;

  @IsOptional()
  @IsString()
  publicId?: string;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly searchService: DatabaseSearchService,
    private readonly storageService: StorageService,
    private readonly auditService: AuditService,
  ) {}

  private async resolveCategoryAndDescendants(categorySlug: string): Promise<string[]> {
    const all = await this.drizzle.db
      .select({ id: categories.id, slug: categories.slug, parentId: categories.parentId })
      .from(categories);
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

    const conditions: SQL[] = [eq(products.status, 'PUBLISHED')];

    if (query.q?.trim()) {
      const qClean = query.q.trim();
      const pattern = `%${qClean}%`;
      conditions.push(
        or(
          sql`(
            setweight(to_tsvector('english', coalesce(${products.name}, '')), 'A') ||
            setweight(to_tsvector('english', coalesce(${products.skuPrefix}, '')), 'A') ||
            setweight(to_tsvector('english', coalesce(${products.shortDescription}, '')), 'B') ||
            setweight(to_tsvector('english', coalesce(${products.description}, '')), 'C')
          ) @@ plainto_tsquery('english', ${qClean})`,
          ilike(products.name, pattern),
          ilike(products.shortDescription, pattern),
          ilike(products.skuPrefix, pattern),
          sql`EXISTS (SELECT 1 FROM "Brand" b WHERE b.id = ${products.brandId} AND b.name ILIKE ${pattern})`,
          sql`EXISTS (SELECT 1 FROM "Category" c WHERE c.id = ${products.categoryId} AND c.name ILIKE ${pattern})`,
          sql`EXISTS (SELECT 1 FROM "ProductVariant" pv WHERE pv."productId" = ${products.id} AND pv."isActive" = true AND pv.sku ILIKE ${pattern})`,
        )!,
      );
    }

    if (query.category) {
      const catIds = await this.resolveCategoryAndDescendants(query.category);
      if (catIds.length === 0) {
        return {
          items: [],
          facets: { sizes: [], colors: [] },
          meta: { total: 0, page, limit, totalPages: 1 },
        };
      }
      conditions.push(inArray(products.categoryId, catIds));
    }

    if (query.brand) {
      const slugs = query.brand.split(',').map((s) => s.trim()).filter(Boolean);
      if (slugs.length > 0) {
        const brandRows = await this.drizzle.db
          .select({ id: brands.id })
          .from(brands)
          .where(inArray(brands.slug, slugs));
        if (brandRows.length === 0) {
          return {
            items: [],
            facets: { sizes: [], colors: [] },
            meta: { total: 0, page, limit, totalPages: 1 },
          };
        }
        conditions.push(inArray(products.brandId, brandRows.map((b) => b.id)));
      }
    }

    if (query.minPrice) conditions.push(gte(products.pricePaise, Number(query.minPrice)));
    if (query.maxPrice) conditions.push(lte(products.pricePaise, Number(query.maxPrice)));
    if (query.minRating) conditions.push(gte(products.ratingAvg, Number(query.minRating)));
    if (query.featured === 'true') conditions.push(eq(products.isFeatured, true));
    if (query.trending === 'true') conditions.push(eq(products.isTrending, true));
    if (query.bestSeller === 'true') conditions.push(eq(products.isBestSeller, true));
    if (query.newArrival === 'true') conditions.push(eq(products.isNewArrival, true));

    if (query.size || query.color || query.inStock === 'true') {
      const vConds: SQL[] = [
        sql`pv."productId" = ${products.id}`,
        sql`pv."isActive" = true`,
      ];
      if (query.size) {
        const sizes = query.size.split(',').map((s) => s.trim()).filter(Boolean);
        if (sizes.length > 0) {
          vConds.push(
            sql`pv.size IN (${sql.join(sizes.map((s) => sql`${s}`), sql`, `)})`,
          );
        }
      }
      if (query.color) {
        const colors = query.color.split(',').map((c) => c.trim()).filter(Boolean);
        if (colors.length > 0) {
          vConds.push(
            sql`pv.color IN (${sql.join(colors.map((c) => sql`${c}`), sql`, `)})`,
          );
        }
      }
      if (query.inStock === 'true') {
        vConds.push(
          sql`EXISTS (SELECT 1 FROM "Inventory" inv WHERE inv."variantId" = pv.id AND (inv."quantityOnHand" - inv."quantityReserved") > 0)`,
        );
      }
      conditions.push(
        sql`EXISTS (SELECT 1 FROM "ProductVariant" pv WHERE ${sql.join(vConds, sql` AND `)})`,
      );
    }

    const whereClause = and(...conditions);

    let orderExpr;
    switch (query.sort) {
      case 'price_asc':
        orderExpr = [asc(products.pricePaise), desc(products.createdAt)];
        break;
      case 'price_desc':
        orderExpr = [desc(products.pricePaise), desc(products.createdAt)];
        break;
      case 'rating':
        orderExpr = [desc(products.ratingAvg), desc(products.reviewCount)];
        break;
      case 'best_seller':
        orderExpr = [desc(products.isBestSeller), desc(products.ratingAvg)];
        break;
      default:
        orderExpr = [desc(products.createdAt)];
    }

    const [items, totalRows, sizeFacetRows, colorFacetRows] = await Promise.all([
      this.drizzle.db.query.products.findMany({
        where: whereClause,
        orderBy: () => orderExpr,
        limit,
        offset: (page - 1) * limit,
        with: {
          category: { columns: { id: true, name: true, slug: true } },
          brand: { columns: { id: true, name: true, slug: true } },
          images: { orderBy: (img) => [asc(img.sortOrder)] },
          variants: {
            where: (v) => eq(v.isActive, true),
            with: { inventory: true },
          },
        },
      }),
      this.drizzle.db.select({ cnt: count() }).from(products).where(whereClause),
      this.drizzle.db
        .selectDistinct({ size: productVariants.size })
        .from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(and(eq(products.status, 'PUBLISHED'), eq(productVariants.isActive, true))),
      this.drizzle.db
        .selectDistinct({ color: productVariants.color })
        .from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(and(eq(products.status, 'PUBLISHED'), eq(productVariants.isActive, true))),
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

    const total = Number(totalRows[0]?.cnt ?? 0);
    return {
      items: normalized,
      facets: {
        sizes: sizeFacetRows.map((r) => r.size).filter((v): v is string => Boolean(v)),
        colors: colorFacetRows.map((r) => r.color).filter((v): v is string => Boolean(v)),
      },
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getBySlug(slug: string) {
    const product = await this.drizzle.db.query.products.findFirst({
      where: eq(products.slug, slug),
      with: {
        category: { with: { parent: true } },
        brand: true,
        images: { orderBy: (img) => [asc(img.sortOrder)] },
        attributes: true,
        variants: {
          where: (v) => eq(v.isActive, true),
          orderBy: (v) => [asc(v.pricePaise)],
          with: { inventory: true },
        },
        reviews: {
          where: (r) => eq(r.isApproved, true),
          orderBy: (r) => [desc(r.createdAt)],
          limit: 20,
          with: {
            user: { columns: { id: true, firstName: true, lastName: true } },
          },
        },
      },
    });

    if (!product || product.status !== 'PUBLISHED') {
      throw new NotFoundException('Product not found');
    }

    const related = await this.drizzle.db.query.products.findMany({
      where: and(
        eq(products.status, 'PUBLISHED'),
        ne(products.id, product.id),
        or(eq(products.categoryId, product.categoryId), eq(products.brandId, product.brandId)),
      ),
      limit: 4,
      with: {
        brand: { columns: { name: true, slug: true } },
        category: { columns: { name: true, slug: true } },
        images: { orderBy: (img) => [asc(img.sortOrder)], limit: 1 },
        variants: {
          where: (v) => eq(v.isActive, true),
          with: { inventory: true },
        },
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
    const conditions: SQL[] = [];

    if (params.status) {
      conditions.push(sql`${products.status}::text = ${params.status}`);
    }
    if (params.categoryId) {
      conditions.push(eq(products.categoryId, params.categoryId));
    }
    if (params.search?.trim()) {
      const pattern = `%${params.search.trim()}%`;
      conditions.push(or(ilike(products.name, pattern), ilike(products.skuPrefix, pattern))!);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db.query.products.findMany({
        where: whereClause,
        orderBy: (p) => [desc(p.updatedAt)],
        limit,
        offset: (page - 1) * limit,
        with: {
          category: { columns: { id: true, name: true } },
          brand: { columns: { id: true, name: true } },
          images: { orderBy: (img) => [asc(img.sortOrder)] },
          attributes: true,
          variants: { with: { inventory: true } },
        },
      }),
      this.drizzle.db.select({ cnt: count() }).from(products).where(whereClause),
    ]);

    const total = Number(totalRows[0]?.cnt ?? 0);
    return {
      items,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getByIdAdmin(id: string) {
    const product = await this.drizzle.db.query.products.findFirst({
      where: eq(products.id, id),
      with: {
        category: true,
        brand: true,
        images: { orderBy: (img) => [asc(img.sortOrder)] },
        attributes: true,
        variants: { with: { inventory: true } },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  async create(dto: CreateProductDto, actor: AuthUserSummary) {
    if (dto.pricePaise > dto.mrpPaise) {
      throw new BadRequestException('Selling price cannot exceed MRP');
    }
    const [existingSlug, existingSku] = await Promise.all([
      this.drizzle.db.query.products.findFirst({ where: eq(products.slug, dto.slug.trim()) }),
      this.drizzle.db.query.products.findFirst({
        where: eq(products.skuPrefix, dto.skuPrefix.trim().toUpperCase()),
      }),
    ]);
    if (existingSlug) throw new ConflictException(`Product slug "${dto.slug}" already exists`);
    if (existingSku) throw new ConflictException(`SKU prefix "${dto.skuPrefix}" already exists`);

    const createdId = await this.drizzle.db.transaction(async (tx) => {
      const [product] = await tx
        .insert(products)
        .values({
          name: dto.name.trim(),
          slug: dto.slug.trim(),
          skuPrefix: dto.skuPrefix.trim().toUpperCase(),
          shortDescription: dto.shortDescription.trim(),
          description: dto.description.trim(),
          categoryId: dto.categoryId,
          brandId: dto.brandId,
          mrpPaise: dto.mrpPaise,
          pricePaise: dto.pricePaise,
          costPricePaise: dto.costPricePaise ?? 0,
          gstRateBps: dto.gstRateBps ?? 1800,
          hsnCode: dto.hsnCode?.trim() || '9506',
          weightGrams: dto.weightGrams ?? 500,
          warrantyInfo: dto.warrantyInfo?.trim() || null,
          videoUrl: dto.videoUrl?.trim() || null,
          metaTitle: dto.metaTitle?.trim() || `${dto.name.trim()} | SM Sports`,
          metaDescription: dto.metaDescription?.trim() || dto.shortDescription.trim(),
          specifications: dto.specifications ?? {},
          sizeGuide: dto.sizeGuide ?? null,
          isFeatured: dto.isFeatured ?? false,
          isTrending: dto.isTrending ?? false,
          isBestSeller: dto.isBestSeller ?? false,
          isNewArrival: dto.isNewArrival ?? true,
          status: dto.status ?? 'PUBLISHED',
        })
        .returning({ id: products.id, name: products.name, slug: products.slug });

      if (dto.attributes?.length) {
        await tx.insert(productAttributes).values(
          dto.attributes.map((a) => ({
            productId: product!.id,
            groupName: a.groupName?.trim() || 'General',
            name: a.name.trim(),
            value: a.value.trim(),
          })),
        );
      }

      if (dto.imageUrls?.length) {
        const cleanUrls = dto.imageUrls.map((u) => u.trim()).filter(Boolean);
        if (cleanUrls.length > 0) {
          await tx.insert(productImages).values(
            cleanUrls.map((url, idx) => ({
              productId: product!.id,
              url,
              altText: `${product!.name} image ${idx + 1}`,
              sortOrder: idx,
              isPrimary: idx === 0,
            })),
          );
        }
      }

      const variantInputs =
        dto.variants && dto.variants.length > 0
          ? dto.variants
          : [
              {
                sku: `${dto.skuPrefix.trim().toUpperCase()}-STD`,
                title: 'Standard',
                mrpPaise: dto.mrpPaise,
                pricePaise: dto.pricePaise,
                costPricePaise: dto.costPricePaise ?? 0,
                initialStock: 0,
              },
            ];

      for (const v of variantInputs) {
        const [variant] = await tx
          .insert(productVariants)
          .values({
            productId: product!.id,
            sku: v.sku.trim().toUpperCase(),
            title: v.title.trim(),
            size: v.size?.trim() || null,
            color: v.color?.trim() || null,
            colorHex: v.colorHex?.trim() || null,
            weight: v.weight?.trim() || null,
            mrpPaise: v.mrpPaise,
            pricePaise: v.pricePaise,
            costPricePaise: v.costPricePaise ?? dto.costPricePaise ?? 0,
            imageUrl: dto.imageUrls?.[0] ?? null,
          })
          .returning();

        const initialStock = v.initialStock ?? 0;
        const [inv] = await tx
          .insert(inventory)
          .values({
            variantId: variant!.id,
            quantityOnHand: initialStock,
          })
          .returning();

        if (inv && initialStock > 0) {
          await tx.insert(stockMovements).values({
            variantId: variant!.id,
            inventoryId: inv.id,
            type: 'STOCK_IN',
            quantityDelta: initialStock,
            balanceAfter: initialStock,
            referenceType: 'PRODUCT_CREATE',
            referenceId: product!.id,
            reason: 'Initial stock on product creation',
            performedById: actor.id,
          });
        }
      }

      return product!;
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_PRODUCT',
      entityType: 'Product',
      entityId: createdId.id,
      afterData: { name: createdId.name, slug: createdId.slug },
    });

    return this.getByIdAdmin(createdId.id);
  }

  async update(id: string, dto: Partial<CreateProductDto>, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.products.findFirst({
      where: eq(products.id, id),
    });
    if (!existing) throw new NotFoundException('Product not found');

    const nextMrp = dto.mrpPaise ?? existing.mrpPaise;
    const nextPrice = dto.pricePaise ?? existing.pricePaise;
    if (nextPrice > nextMrp) {
      throw new BadRequestException('Selling price cannot exceed MRP');
    }

    await this.drizzle.db.transaction(async (tx) => {
      await tx
        .update(products)
        .set({
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.slug !== undefined ? { slug: dto.slug.trim() } : {}),
          ...(dto.skuPrefix !== undefined ? { skuPrefix: dto.skuPrefix.trim().toUpperCase() } : {}),
          ...(dto.shortDescription !== undefined
            ? { shortDescription: dto.shortDescription.trim() }
            : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.brandId !== undefined ? { brandId: dto.brandId } : {}),
          ...(dto.mrpPaise !== undefined ? { mrpPaise: dto.mrpPaise } : {}),
          ...(dto.pricePaise !== undefined ? { pricePaise: dto.pricePaise } : {}),
          ...(dto.costPricePaise !== undefined ? { costPricePaise: dto.costPricePaise } : {}),
          ...(dto.gstRateBps !== undefined ? { gstRateBps: dto.gstRateBps } : {}),
          ...(dto.hsnCode !== undefined ? { hsnCode: dto.hsnCode.trim() } : {}),
          ...(dto.weightGrams !== undefined ? { weightGrams: dto.weightGrams } : {}),
          ...(dto.warrantyInfo !== undefined ? { warrantyInfo: dto.warrantyInfo } : {}),
          ...(dto.videoUrl !== undefined ? { videoUrl: dto.videoUrl || null } : {}),
          ...(dto.metaTitle !== undefined ? { metaTitle: dto.metaTitle } : {}),
          ...(dto.metaDescription !== undefined ? { metaDescription: dto.metaDescription } : {}),
          ...(dto.specifications !== undefined ? { specifications: dto.specifications } : {}),
          ...(dto.sizeGuide !== undefined ? { sizeGuide: dto.sizeGuide } : {}),
          ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
          ...(dto.isTrending !== undefined ? { isTrending: dto.isTrending } : {}),
          ...(dto.isBestSeller !== undefined ? { isBestSeller: dto.isBestSeller } : {}),
          ...(dto.isNewArrival !== undefined ? { isNewArrival: dto.isNewArrival } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        })
        .where(eq(products.id, id));

      if (dto.attributes !== undefined) {
        await tx.delete(productAttributes).where(eq(productAttributes.productId, id));
        if (dto.attributes.length > 0) {
          await tx.insert(productAttributes).values(
            dto.attributes.map((a) => ({
              productId: id,
              groupName: a.groupName?.trim() || 'General',
              name: a.name.trim(),
              value: a.value.trim(),
            })),
          );
        }
      }

      if (dto.imageUrls !== undefined) {
        const cleanUrls = dto.imageUrls.map((u) => u.trim()).filter(Boolean);
        await tx.delete(productImages).where(eq(productImages.productId, id));
        if (cleanUrls.length > 0) {
          await tx.insert(productImages).values(
            cleanUrls.map((url, idx) => ({
              productId: id,
              url,
              altText: `${dto.name ?? existing.name} image ${idx + 1}`,
              sortOrder: idx,
              isPrimary: idx === 0,
            })),
          );
        }
      }

      if (dto.variants && dto.variants.length > 0) {
        for (const v of dto.variants) {
          const skuClean = v.sku.trim().toUpperCase();
          const match = v.id
            ? await tx.query.productVariants.findFirst({
                where: and(eq(productVariants.id, v.id), eq(productVariants.productId, id)),
              })
            : await tx.query.productVariants.findFirst({
                where: and(eq(productVariants.sku, skuClean), eq(productVariants.productId, id)),
              });
          if (match) {
            await tx
              .update(productVariants)
              .set({
                sku: skuClean,
                title: v.title.trim(),
                size: v.size ?? null,
                color: v.color ?? null,
                colorHex: v.colorHex ?? null,
                weight: v.weight ?? null,
                mrpPaise: v.mrpPaise,
                pricePaise: v.pricePaise,
                costPricePaise: v.costPricePaise ?? 0,
              })
              .where(eq(productVariants.id, match.id));
          } else {
            const [createdVar] = await tx
              .insert(productVariants)
              .values({
                productId: id,
                sku: skuClean,
                title: v.title.trim(),
                size: v.size ?? null,
                color: v.color ?? null,
                colorHex: v.colorHex ?? null,
                weight: v.weight ?? null,
                mrpPaise: v.mrpPaise,
                pricePaise: v.pricePaise,
                costPricePaise: v.costPricePaise ?? 0,
              })
              .returning();
            const initialQty = v.initialStock ?? 0;
            const [inv] = await tx
              .insert(inventory)
              .values({ variantId: createdVar!.id, quantityOnHand: initialQty })
              .returning();
            if (inv && initialQty > 0) {
              await tx.insert(stockMovements).values({
                variantId: createdVar!.id,
                inventoryId: inv.id,
                type: 'STOCK_IN',
                quantityDelta: initialQty,
                balanceAfter: initialQty,
                referenceType: 'PRODUCT_UPDATE',
                referenceId: id,
                reason: `Added variant ${skuClean}`,
                performedById: actor.id,
              });
            }
          }
        }
      }
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_PRODUCT',
      entityType: 'Product',
      entityId: id,
      afterData: { name: dto.name, pricePaise: dto.pricePaise, status: dto.status },
    });
    return this.getByIdAdmin(id);
  }

  async updateStatus(
    id: string,
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
    actor: AuthUserSummary,
  ) {
    const [updated] = await this.drizzle.db
      .update(products)
      .set({ status })
      .where(eq(products.id, id))
      .returning();
    if (!updated) throw new NotFoundException('Product not found');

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

  async remove(id: string, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.products.findFirst({
      where: eq(products.id, id),
      with: { images: true },
    });
    if (!existing) throw new NotFoundException('Product not found');

    const [orderedCount] = await this.drizzle.db
      .select({ cnt: count() })
      .from(orderItems)
      .where(eq(orderItems.productId, id));

    if (Number(orderedCount?.cnt ?? 0) > 0) {
      await this.drizzle.db
        .update(products)
        .set({ status: 'ARCHIVED' })
        .where(eq(products.id, id));
      await this.auditService.log({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'ARCHIVE_ORDERED_PRODUCT',
        entityType: 'Product',
        entityId: id,
      });
      return { archived: true, deleted: false };
    }

    for (const img of existing.images) {
      if (img.publicId) {
        await this.storageService.deleteImage(img.publicId);
      }
    }
    await this.drizzle.db.delete(products).where(eq(products.id, id));
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_PRODUCT',
      entityType: 'Product',
      entityId: id,
      beforeData: { name: existing.name, slug: existing.slug },
    });
    return { deleted: true, archived: false };
  }

  async uploadImages(productId: string, req: FastifyRequest) {
    const product = await this.drizzle.db.query.products.findFirst({
      where: eq(products.id, productId),
    });
    if (!product) throw new NotFoundException('Product not found');

    const existingRows = await this.drizzle.db
      .select({ cnt: count() })
      .from(productImages)
      .where(eq(productImages.productId, productId));
    let index = Number(existingRows[0]?.cnt ?? 0);
    const uploaded: Array<{ id: string; url: string; publicId: string | null; sortOrder: number }> = [];

    const parts = req.parts();
    for await (const part of parts) {
      if (part.type === 'file') {
        const buffer = await part.toBuffer();
        const saved = await this.storageService.uploadImage(buffer, part.mimetype);
        const [img] = await this.drizzle.db
          .insert(productImages)
          .values({
            productId,
            url: saved.url,
            publicId: saved.publicId,
            altText: product.name,
            sortOrder: index,
            isPrimary: index === 0,
          })
          .returning();
        uploaded.push({
          id: img!.id,
          url: img!.url,
          publicId: img!.publicId,
          sortOrder: img!.sortOrder,
        });
        index++;
      }
    }

    if (uploaded.length === 0) {
      throw new BadRequestException('No valid image files found in upload payload');
    }
    return uploaded;
  }

  async attachImageUrl(productId: string, dto: AttachImageUrlDto) {
    const product = await this.drizzle.db.query.products.findFirst({
      where: eq(products.id, productId),
    });
    if (!product) throw new NotFoundException('Product not found');

    const existingRows = await this.drizzle.db
      .select({ cnt: count() })
      .from(productImages)
      .where(eq(productImages.productId, productId));
    const index = Number(existingRows[0]?.cnt ?? 0);

    const [img] = await this.drizzle.db
      .insert(productImages)
      .values({
        productId,
        url: dto.url.trim(),
        publicId: dto.publicId?.trim() || null,
        altText: dto.altText?.trim() || product.name,
        sortOrder: index,
        isPrimary: index === 0,
      })
      .returning();
    return img;
  }

  async reorderImages(productId: string, imageIds: string[]) {
    await this.drizzle.db.transaction(async (tx) => {
      for (let idx = 0; idx < imageIds.length; idx++) {
        await tx
          .update(productImages)
          .set({ sortOrder: idx, isPrimary: idx === 0 })
          .where(and(eq(productImages.id, imageIds[idx]!), eq(productImages.productId, productId)));
      }
    });
    return this.drizzle.db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, productId))
      .orderBy(asc(productImages.sortOrder));
  }

  async deleteImage(productId: string, imageId: string) {
    const img = await this.drizzle.db.query.productImages.findFirst({
      where: and(eq(productImages.id, imageId), eq(productImages.productId, productId)),
    });
    if (!img) throw new NotFoundException('Product image not found');
    if (img.publicId) {
      await this.storageService.deleteImage(img.publicId);
    }
    await this.drizzle.db
      .delete(productImages)
      .where(and(eq(productImages.id, imageId), eq(productImages.productId, productId)));
    return { deleted: true };
  }
}

@ApiTags('Products')
@Controller()
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly searchService: DatabaseSearchService,
    private readonly storageService: StorageService,
  ) {}

  @Public()
  @Get('products')
  listPublic(
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('brand') brand?: string,
    @Query('minPrice') minPrice?: number,
    @Query('maxPrice') maxPrice?: number,
    @Query('size') size?: string,
    @Query('color') color?: string,
    @Query('minRating') minRating?: number,
    @Query('inStock') inStock?: string,
    @Query('featured') featured?: string,
    @Query('trending') trending?: string,
    @Query('bestSeller') bestSeller?: string,
    @Query('newArrival') newArrival?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.productsService.listPublic({
      q,
      category,
      brand,
      minPrice,
      maxPrice,
      size,
      color,
      minRating,
      inStock,
      featured,
      trending,
      bestSeller,
      newArrival,
      sort,
      page,
      limit,
    });
  }

  @Public()
  @Get('products/search/autocomplete')
  autocomplete(@Query('q') q: string, @Query('limit') limit?: number) {
    return this.searchService.autocomplete(q ?? '', limit ? Number(limit) : 8);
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
  @Post('admin/products/upload-signature')
  createUploadSignature(@Body() body?: { folder?: string }) {
    return this.storageService.createSignedUploadParams(body?.folder);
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
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_DELETE)
  @Delete('admin/products/:id')
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.productsService.remove(id, actor);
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
  @Post('admin/products/:id/images/url')
  attachImageUrl(@Param('id') id: string, @Body() dto: AttachImageUrlDto) {
    return this.productsService.attachImageUrl(id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
  @Patch('admin/products/:id/images/reorder')
  reorderImages(@Param('id') id: string, @Body() body: { imageIds: string[] }) {
    return this.productsService.reorderImages(id, body.imageIds ?? []);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
  @Delete('admin/products/:id/images/:imageId')
  deleteImage(@Param('id') id: string, @Param('imageId') imageId: string) {
    return this.productsService.deleteImage(id, imageId);
  }
}

@Module({
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
