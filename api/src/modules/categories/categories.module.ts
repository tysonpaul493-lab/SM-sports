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
  asc,
  categories,
  count,
  eq,
  products,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { AuditService } from '../audit/audit.module';

class UpsertCategoryDto {
  @IsString()
  name!: string;

  @IsString()
  slug!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsString()
  parentId?: string | null;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  metaTitle?: string;

  @IsOptional()
  @IsString()
  metaDescription?: string;
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  async findTree() {
    const [all, publishedCounts] = await Promise.all([
      this.drizzle.db
        .select()
        .from(categories)
        .where(eq(categories.isActive, true))
        .orderBy(asc(categories.sortOrder), asc(categories.name)),
      this.drizzle.db
        .select({ categoryId: products.categoryId, cnt: count() })
        .from(products)
        .where(eq(products.status, 'PUBLISHED'))
        .groupBy(products.categoryId),
    ]);

    const countMap = new Map(publishedCounts.map((c) => [c.categoryId, Number(c.cnt)]));
    type CatNode = (typeof all)[number] & {
      _count: { products: number };
      children: CatNode[];
    };

    const map = new Map<string, CatNode>();
    for (const c of all) {
      map.set(c.id, {
        ...c,
        _count: { products: countMap.get(c.id) ?? 0 },
        children: [],
      });
    }

    const roots: CatNode[] = [];
    for (const node of map.values()) {
      if (node.parentId && map.has(node.parentId)) {
        map.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  async findAllFlat() {
    const [all, prodCounts] = await Promise.all([
      this.drizzle.db
        .select()
        .from(categories)
        .orderBy(asc(categories.sortOrder), asc(categories.name)),
      this.drizzle.db
        .select({ categoryId: products.categoryId, cnt: count() })
        .from(products)
        .groupBy(products.categoryId),
    ]);

    const prodMap = new Map(prodCounts.map((r) => [r.categoryId, Number(r.cnt)]));
    const byId = new Map(all.map((c) => [c.id, c]));
    const childCounts = new Map<string, number>();
    for (const c of all) {
      if (c.parentId) {
        childCounts.set(c.parentId, (childCounts.get(c.parentId) ?? 0) + 1);
      }
    }

    return all.map((c) => ({
      ...c,
      parent: c.parentId && byId.get(c.parentId)
        ? {
            id: byId.get(c.parentId)!.id,
            name: byId.get(c.parentId)!.name,
            slug: byId.get(c.parentId)!.slug,
          }
        : null,
      _count: {
        products: prodMap.get(c.id) ?? 0,
        children: childCounts.get(c.id) ?? 0,
      },
    }));
  }

  async findBySlug(slug: string) {
    const cat = await this.drizzle.db.query.categories.findFirst({
      where: eq(categories.slug, slug),
      with: {
        parent: true,
        children: {
          where: (c) => eq(c.isActive, true),
          orderBy: (c) => [asc(c.sortOrder)],
        },
      },
    });
    if (!cat) throw new NotFoundException('Category not found');
    return cat;
  }

  async create(dto: UpsertCategoryDto, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.categories.findFirst({
      where: eq(categories.slug, dto.slug.trim()),
    });
    if (existing) {
      throw new ConflictException(`Category slug "${dto.slug}" already exists`);
    }

    const [cat] = await this.drizzle.db
      .insert(categories)
      .values({
        name: dto.name.trim(),
        slug: dto.slug.trim(),
        description: dto.description ?? null,
        imageUrl: dto.imageUrl ?? null,
        icon: dto.icon ?? null,
        parentId: dto.parentId || null,
        sortOrder: dto.sortOrder ?? 0,
        isFeatured: dto.isFeatured ?? false,
        isActive: dto.isActive ?? true,
        metaTitle: dto.metaTitle ?? null,
        metaDescription: dto.metaDescription ?? null,
      })
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_CATEGORY',
      entityType: 'Category',
      entityId: cat!.id,
      afterData: cat,
    });
    return cat;
  }

  async update(id: string, dto: Partial<UpsertCategoryDto>, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.categories.findFirst({
      where: eq(categories.id, id),
    });
    if (!existing) throw new NotFoundException('Category not found');
    if (dto.parentId === id) {
      throw new BadRequestException('Category cannot be its own parent');
    }

    const [cat] = await this.drizzle.db
      .update(categories)
      .set({
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId || null } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.metaTitle !== undefined ? { metaTitle: dto.metaTitle } : {}),
        ...(dto.metaDescription !== undefined ? { metaDescription: dto.metaDescription } : {}),
      })
      .where(eq(categories.id, id))
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_CATEGORY',
      entityType: 'Category',
      entityId: id,
      beforeData: existing,
      afterData: dto,
    });
    return cat;
  }

  async remove(id: string, actor: AuthUserSummary) {
    const [existing, prodCount, childCount] = await Promise.all([
      this.drizzle.db.query.categories.findFirst({ where: eq(categories.id, id) }),
      this.drizzle.db.select({ cnt: count() }).from(products).where(eq(products.categoryId, id)),
      this.drizzle.db.select({ cnt: count() }).from(categories).where(eq(categories.parentId, id)),
    ]);
    if (!existing) throw new NotFoundException('Category not found');
    if (Number(prodCount[0]?.cnt ?? 0) > 0) {
      throw new BadRequestException(
        'Cannot delete category while products are assigned to it. Reassign products or mark category inactive.',
      );
    }
    if (Number(childCount[0]?.cnt ?? 0) > 0) {
      throw new BadRequestException(
        'Cannot delete category while subcategories depend on it. Delete or move child categories first.',
      );
    }

    await this.drizzle.db.delete(categories).where(eq(categories.id, id));
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_CATEGORY',
      entityType: 'Category',
      entityId: id,
      beforeData: existing,
    });
    return { deleted: true };
  }
}

@ApiTags('Categories')
@Controller()
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Public()
  @Get('categories')
  findTree() {
    return this.categoriesService.findTree();
  }

  @Public()
  @Get('categories/:slug')
  findBySlug(@Param('slug') slug: string) {
    return this.categoriesService.findBySlug(slug);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.CATEGORIES_WRITE)
  @Get('admin/categories')
  findAllFlat() {
    return this.categoriesService.findAllFlat();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.CATEGORIES_WRITE)
  @Post('admin/categories')
  create(@Body() dto: UpsertCategoryDto, @CurrentUser() actor: AuthUserSummary) {
    return this.categoriesService.create(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.CATEGORIES_WRITE)
  @Patch('admin/categories/:id')
  update(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertCategoryDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.categoriesService.update(id, dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.CATEGORIES_WRITE)
  @Delete('admin/categories/:id')
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.categoriesService.remove(id, actor);
  }
}

@Module({
  controllers: [CategoriesController],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
