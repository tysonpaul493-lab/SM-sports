import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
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
  eq,
  inventory,
  products,
  productVariants,
  stockMovements,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { AuditService } from '../audit/audit.module';

class CreateVariantDto {
  @IsString()
  productId!: string;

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

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class VariantsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateVariantDto, actor?: AuthUserSummary) {
    if (dto.pricePaise > dto.mrpPaise) {
      throw new BadRequestException('Selling price cannot exceed MRP');
    }
    const product = await this.drizzle.db.query.products.findFirst({
      where: eq(products.id, dto.productId),
      columns: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    const skuClean = dto.sku.trim().toUpperCase();
    const existingSku = await this.drizzle.db.query.productVariants.findFirst({
      where: eq(productVariants.sku, skuClean),
      columns: { id: true },
    });
    if (existingSku) {
      throw new ConflictException(`SKU "${skuClean}" already exists`);
    }

    const variant = await this.drizzle.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(productVariants)
        .values({
          productId: dto.productId,
          sku: skuClean,
          title: dto.title.trim(),
          size: dto.size?.trim() || null,
          color: dto.color?.trim() || null,
          colorHex: dto.colorHex?.trim() || null,
          weight: dto.weight?.trim() || null,
          mrpPaise: dto.mrpPaise,
          pricePaise: dto.pricePaise,
          costPricePaise: dto.costPricePaise ?? 0,
          isActive: dto.isActive ?? true,
        })
        .returning();

      const initialQty = dto.initialStock ?? 0;
      const [inv] = await tx
        .insert(inventory)
        .values({
          variantId: created!.id,
          quantityOnHand: initialQty,
        })
        .returning();

      if (inv && initialQty > 0) {
        await tx.insert(stockMovements).values({
          variantId: created!.id,
          inventoryId: inv.id,
          type: 'STOCK_IN',
          quantityDelta: initialQty,
          balanceAfter: initialQty,
          referenceType: 'VARIANT_OPENING',
          referenceId: created!.id,
          reason: `Opening stock for ${created!.sku}`,
          performedById: actor?.id ?? null,
        });
      }

      return created!;
    });

    if (actor) {
      await this.auditService.log({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'CREATE_VARIANT',
        entityType: 'ProductVariant',
        entityId: variant.id,
        afterData: variant,
      });
    }

    return variant;
  }

  async update(id: string, dto: Partial<CreateVariantDto>, actor?: AuthUserSummary) {
    const existing = await this.drizzle.db.query.productVariants.findFirst({
      where: eq(productVariants.id, id),
    });
    if (!existing) throw new NotFoundException('Variant not found');

    const nextMrp = dto.mrpPaise ?? existing.mrpPaise;
    const nextPrice = dto.pricePaise ?? existing.pricePaise;
    if (nextPrice > nextMrp) {
      throw new BadRequestException('Selling price cannot exceed MRP');
    }

    const [updated] = await this.drizzle.db
      .update(productVariants)
      .set({
        ...(dto.sku !== undefined ? { sku: dto.sku.trim().toUpperCase() } : {}),
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.size !== undefined ? { size: dto.size || null } : {}),
        ...(dto.color !== undefined ? { color: dto.color || null } : {}),
        ...(dto.colorHex !== undefined ? { colorHex: dto.colorHex || null } : {}),
        ...(dto.weight !== undefined ? { weight: dto.weight || null } : {}),
        ...(dto.mrpPaise !== undefined ? { mrpPaise: dto.mrpPaise } : {}),
        ...(dto.pricePaise !== undefined ? { pricePaise: dto.pricePaise } : {}),
        ...(dto.costPricePaise !== undefined ? { costPricePaise: dto.costPricePaise } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      })
      .where(eq(productVariants.id, id))
      .returning();

    if (actor) {
      await this.auditService.log({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'UPDATE_VARIANT',
        entityType: 'ProductVariant',
        entityId: id,
        beforeData: existing,
        afterData: dto,
      });
    }

    return updated;
  }

  async remove(id: string, actor?: AuthUserSummary) {
    const existing = await this.drizzle.db.query.productVariants.findFirst({
      where: eq(productVariants.id, id),
    });
    if (!existing) throw new NotFoundException('Variant not found');

    await this.drizzle.db
      .update(productVariants)
      .set({ isActive: false })
      .where(eq(productVariants.id, id));

    if (actor) {
      await this.auditService.log({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'DEACTIVATE_VARIANT',
        entityType: 'ProductVariant',
        entityId: id,
      });
    }
    return { deactivated: true };
  }
}

@ApiTags('Admin Variants')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN_PORTAL')
@RequirePermissions(PERMISSION_SLUGS.PRODUCTS_WRITE)
@Controller('admin/variants')
export class VariantsController {
  constructor(private readonly variantsService: VariantsService) {}

  @Post()
  create(@Body() dto: CreateVariantDto, @CurrentUser() actor: AuthUserSummary) {
    return this.variantsService.create(dto, actor);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: Partial<CreateVariantDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.variantsService.update(id, dto, actor);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.variantsService.remove(id, actor);
  }
}

@Module({
  controllers: [VariantsController],
  providers: [VariantsService],
  exports: [VariantsService],
})
export class VariantsModule {}
