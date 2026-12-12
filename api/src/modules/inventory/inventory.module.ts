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
import { IsEnum, IsInt, IsOptional, IsString, MinLength } from 'class-validator';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';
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
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
    private readonly auditService: AuditService,
  ) {}

  async listInventory(params: { alert?: 'low' | 'out'; search?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));

    const allRows = await this.prisma.inventory.findMany({
      include: {
        variant: {
          include: {
            product: {
              select: { id: true, name: true, slug: true, category: { select: { name: true } } },
            },
          },
        },
      },
      orderBy: { quantityOnHand: 'asc' },
    });

    const filtered = allRows.filter((row) => {
      const available = row.quantityOnHand - row.quantityReserved;
      if (params.alert === 'out' && available > 0) return false;
      if (params.alert === 'low' && (available <= 0 || available > row.lowStockThreshold)) return false;
      if (params.search) {
        const q = params.search.toLowerCase();
        const hit =
          row.variant.sku.toLowerCase().includes(q) ||
          row.variant.product.name.toLowerCase().includes(q) ||
          row.variant.title.toLowerCase().includes(q);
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
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getAlertsSummary() {
    const rows = await this.prisma.inventory.findMany({
      include: {
        variant: { include: { product: { select: { id: true, name: true } } } },
      },
    });
    const outOfStock = rows.filter((r) => r.quantityOnHand - r.quantityReserved <= 0);
    const lowStock = rows.filter((r) => {
      const avail = r.quantityOnHand - r.quantityReserved;
      return avail > 0 && avail <= r.lowStockThreshold;
    });
    return { outOfStockCount: outOfStock.length, lowStockCount: lowStock.length, outOfStock, lowStock };
  }

  async adjustStock(dto: StockAdjustDto, actor: AuthUserSummary) {
    if (dto.quantity === 0) {
      throw new BadRequestException('Quantity must be non-zero');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.inventory.findUnique({
        where: { variantId: dto.variantId },
        include: { variant: true },
      });
      if (!inv) throw new NotFoundException('Inventory record not found for variant');

      let delta = dto.quantity;
      let damagedDelta = 0;

      if (dto.type === 'STOCK_OUT' || dto.type === 'DAMAGED') {
        delta = -Math.abs(dto.quantity);
        if (dto.type === 'DAMAGED') damagedDelta = Math.abs(dto.quantity);
      } else if (dto.type === 'STOCK_IN' || dto.type === 'RETURNED') {
        delta = Math.abs(dto.quantity);
      }

      const nextOnHand = inv.quantityOnHand + delta;
      if (nextOnHand < 0) {
        throw new BadRequestException(
          `Insufficient stock. Available on hand: ${inv.quantityOnHand}`,
        );
      }
      if (nextOnHand < inv.quantityReserved) {
        throw new BadRequestException(
          `Cannot reduce on-hand stock below reserved quantity (${inv.quantityReserved})`,
        );
      }

      const updated = await tx.inventory.update({
        where: { id: inv.id },
        data: {
          quantityOnHand: nextOnHand,
          quantityDamaged: { increment: damagedDelta },
          warehouseLocation: dto.warehouseLocation ?? inv.warehouseLocation,
        },
      });

      const movement = await tx.stockMovement.create({
        data: {
          variantId: dto.variantId,
          inventoryId: inv.id,
          type: dto.type,
          quantityDelta: delta,
          balanceAfter: nextOnHand,
          referenceType: 'MANUAL',
          reason: dto.reason,
          performedById: actor.id,
        },
      });

      return { inventory: updated, movement, productId: inv.variant.productId };
    });

    await this.queueService.enqueueProductSync(result.productId);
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

  async listMovements(params: { variantId?: string; type?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 30));
    const where: Record<string, unknown> = {};
    if (params.variantId) where.variantId = params.variantId;
    if (params.type) where.type = params.type;

    const [items, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          variant: {
            select: { sku: true, title: true, product: { select: { name: true } } },
          },
          performedBy: { select: { email: true, firstName: true, lastName: true } },
        },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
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
