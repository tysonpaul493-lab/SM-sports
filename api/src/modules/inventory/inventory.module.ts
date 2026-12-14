import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inventory,
  productVariants,
  sql,
  stockMovements,
  type SQL,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsEnum, IsInt, IsOptional, IsString, MinLength } from 'class-validator';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { AuditService } from '../audit/audit.module';

class StockAdjustDto {
  @IsString()
  variantId!: string;

  @IsEnum(['STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'DAMAGED', 'RETURNED'])
  type!: 'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT' | 'DAMAGED' | 'RETURNED';

  @IsInt()
  quantity!: number;

  @IsString()
  @MinLength(3)
  reason!: string;

  @IsOptional()
  @IsString()
  warehouseLocation?: string;

  @IsOptional()
  @IsInt()
  lowStockThreshold?: number;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  async listInventory(params: {
    alert?: 'low' | 'out';
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));

    const allRows = await this.drizzle.db.query.inventory.findMany({
      orderBy: (inv) => [asc(inv.quantityOnHand)],
      with: {
        variant: {
          with: {
            product: {
              columns: { id: true, name: true, slug: true },
              with: { category: { columns: { name: true } } },
            },
          },
        },
      },
    });

    const filtered = allRows.filter((row) => {
      const available = row.quantityOnHand - row.quantityReserved;
      if (params.alert === 'out' && available > 0) return false;
      if (params.alert === 'low' && (available <= 0 || available > row.lowStockThreshold)) return false;
      if (params.search?.trim()) {
        const q = params.search.trim().toLowerCase();
        const hit =
          row.variant.sku.toLowerCase().includes(q) ||
          row.variant.product.name.toLowerCase().includes(q) ||
          row.variant.title.toLowerCase().includes(q) ||
          row.warehouseLocation.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * limit, page * limit);
    return {
      items: paged.map((row) => ({
        ...row,
        availableQuantity: Math.max(0, row.quantityOnHand - row.quantityReserved),
      })),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getAlertsSummary() {
    const rows = await this.drizzle.db.query.inventory.findMany({
      with: {
        variant: {
          with: {
            product: { columns: { id: true, name: true } },
          },
        },
      },
    });

    const outOfStock = rows.filter((r) => r.quantityOnHand - r.quantityReserved <= 0);
    const lowStock = rows.filter((r) => {
      const avail = r.quantityOnHand - r.quantityReserved;
      return avail > 0 && avail <= r.lowStockThreshold;
    });
    return {
      outOfStockCount: outOfStock.length,
      lowStockCount: lowStock.length,
      outOfStock,
      lowStock,
    };
  }

  async adjustStock(dto: StockAdjustDto, actor: AuthUserSummary) {
    if (dto.quantity === 0) {
      throw new BadRequestException('Quantity must be non-zero');
    }

    const result = await this.drizzle.db.transaction(async (tx) => {
      const lockedRes = await tx.execute(
        sql`SELECT * FROM "Inventory" WHERE "variantId" = ${dto.variantId} FOR UPDATE`,
      );
      const locked = lockedRes.rows[0] as
        | {
            id: string;
            variantId: string;
            quantityOnHand: number;
            quantityReserved: number;
            quantityDamaged: number;
            lowStockThreshold: number;
            warehouseLocation: string;
          }
        | undefined;

      if (!locked) {
        throw new NotFoundException('Inventory record not found for variant');
      }

      let delta = dto.quantity;
      let damagedDelta = 0;

      if (dto.type === 'STOCK_OUT' || dto.type === 'DAMAGED') {
        delta = -Math.abs(dto.quantity);
        if (dto.type === 'DAMAGED') damagedDelta = Math.abs(dto.quantity);
      } else if (dto.type === 'STOCK_IN' || dto.type === 'RETURNED') {
        delta = Math.abs(dto.quantity);
      }

      const nextOnHand = Number(locked.quantityOnHand) + delta;
      if (nextOnHand < 0) {
        throw new BadRequestException(
          `Insufficient stock. Available on hand: ${locked.quantityOnHand}`,
        );
      }
      if (nextOnHand < Number(locked.quantityReserved)) {
        throw new BadRequestException(
          `Cannot reduce on-hand stock below reserved quantity (${locked.quantityReserved})`,
        );
      }

      const [updated] = await tx
        .update(inventory)
        .set({
          quantityOnHand: nextOnHand,
          quantityDamaged: Number(locked.quantityDamaged) + damagedDelta,
          warehouseLocation: dto.warehouseLocation?.trim() || locked.warehouseLocation,
          ...(dto.lowStockThreshold !== undefined
            ? { lowStockThreshold: Math.max(0, dto.lowStockThreshold) }
            : {}),
        })
        .where(eq(inventory.id, locked.id))
        .returning();

      const [movement] = await tx
        .insert(stockMovements)
        .values({
          variantId: dto.variantId,
          inventoryId: locked.id,
          type: dto.type,
          quantityDelta: delta,
          balanceAfter: nextOnHand,
          referenceType: 'MANUAL',
          reason: dto.reason.trim(),
          performedById: actor.id,
        })
        .returning();

      const variant = await tx.query.productVariants.findFirst({
        where: eq(productVariants.id, dto.variantId),
        columns: { productId: true },
      });

      return { inventory: updated, movement, productId: variant?.productId };
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `INVENTORY_${dto.type}`,
      entityType: 'Inventory',
      entityId: dto.variantId,
      afterData: dto,
    });

    return result;
  }

  async listMovements(params: {
    variantId?: string;
    type?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 30));

    const conditions: SQL[] = [];
    if (params.variantId) conditions.push(eq(stockMovements.variantId, params.variantId));
    if (params.type) conditions.push(sql`${stockMovements.type}::text = ${params.type}`);
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db.query.stockMovements.findMany({
        where: whereClause,
        orderBy: (m) => [desc(m.createdAt)],
        limit,
        offset: (page - 1) * limit,
        with: {
          variant: {
            columns: { sku: true, title: true },
            with: { product: { columns: { name: true } } },
          },
          performedBy: {
            columns: { email: true, firstName: true, lastName: true },
          },
        },
      }),
      this.drizzle.db.select({ cnt: count() }).from(stockMovements).where(whereClause),
    ]);

    const total = Number(totalRows[0]?.cnt ?? 0);
    return {
      items,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }
}

@ApiTags('Admin Inventory')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN_PORTAL')
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @RequirePermissions(PERMISSION_SLUGS.INVENTORY_READ)
  @Get()
  listInventory(
    @Query('alert') alert?: 'low' | 'out',
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.inventoryService.listInventory({ alert, search, page, limit });
  }

  @RequirePermissions(PERMISSION_SLUGS.INVENTORY_READ)
  @Get('alerts')
  getAlerts() {
    return this.inventoryService.getAlertsSummary();
  }

  @RequirePermissions(PERMISSION_SLUGS.INVENTORY_READ)
  @Get('movements')
  listMovements(
    @Query('variantId') variantId?: string,
    @Query('type') type?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.inventoryService.listMovements({ variantId, type, page, limit });
  }

  @RequirePermissions(PERMISSION_SLUGS.INVENTORY_WRITE)
  @Post('adjust')
  adjustStock(@Body() dto: StockAdjustDto, @CurrentUser() actor: AuthUserSummary) {
    return this.inventoryService.adjustStock(dto, actor);
  }
}

@Module({
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
