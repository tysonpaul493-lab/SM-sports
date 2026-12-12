import {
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
import { IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { RedisService } from '../../infra/redis/redis.module';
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
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly auditService: AuditService,
  ) {}

  async findTree() {
    const cacheKey = 'catalog:categories:tree';
    const cached = await this.redis.getJson(cacheKey);
    if (cached) return cached;

    const all = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: { where: { status: 'PUBLISHED' } } } } },
    });

    type CatNode = (typeof all)[number] & { children: CatNode[] };
    const map = new Map<string, CatNode>();
    for (const c of all) {
      map.set(c.id, { ...c, children: [] });
    }
    const roots: CatNode[] = [];
    for (const node of map.values()) {
      if (node.parentId && map.has(node.parentId)) {
        map.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    await this.redis.setJson(cacheKey, roots, 300);
    return roots;
  }

  async findAllFlat() {
    return this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        parent: { select: { id: true, name: true, slug: true } },
        _count: { select: { products: true, children: true } },
      },
    });
  }

  async findBySlug(slug: string) {
    const cat = await this.prisma.category.findUnique({
      where: { slug },
      include: {
        parent: true,
        children: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!cat) throw new NotFoundException('Category not found');
    return cat;
  }

  async create(dto: UpsertCategoryDto, actor: AuthUserSummary) {
    const cat = await this.prisma.category.create({ data: dto });
    await this.redis.del('catalog:categories:tree');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_CATEGORY',
      entityType: 'Category',
      entityId: cat.id,
      afterData: cat,
    });
    return cat;
  }

  async update(id: string, dto: Partial<UpsertCategoryDto>, actor: AuthUserSummary) {
    const cat = await this.prisma.category.update({ where: { id }, data: dto });
    await this.redis.del('catalog:categories:tree');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_CATEGORY',
      entityType: 'Category',
      entityId: cat.id,
      afterData: dto,
    });
    return cat;
  }

  async remove(id: string, actor: AuthUserSummary) {
    await this.prisma.category.delete({ where: { id } });
    await this.redis.del('catalog:categories:tree');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_CATEGORY',
      entityType: 'Category',
      entityId: id,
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
