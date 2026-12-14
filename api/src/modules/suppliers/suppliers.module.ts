import crypto from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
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
  asc,
  count,
  desc,
  eq,
  inventory,
  purchaseOrderItems,
  purchaseOrders,
  sql,
  stockMovements,
  suppliers,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { AuditService } from '../audit/audit.module';

class CreateSupplierDto {
  @IsString()
  name!: string;

  @IsString()
  code!: string;

  @IsString()
  contactName!: string;

  @IsEmail()
  email!: string;

  @IsString()
  phone!: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsString()
  address!: string;

  @IsOptional()
  @IsString()
  paymentTerms?: string;

  @IsOptional()
  @IsInt()
  leadTimeDays?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class PoItemDto {
  @IsString()
  variantId!: string;

  @IsInt()
  @Min(1)
  quantityOrdered!: number;

  @IsInt()
  @Min(0)
  unitCostPaise!: number;
}

class CreatePurchaseOrderDto {
  @IsString()
  supplierId!: string;

  @IsOptional()
  @IsString()
  expectedDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PoItemDto)
  items!: PoItemDto[];
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  async listSuppliers() {
    const [all, poCounts] = await Promise.all([
      this.drizzle.db.select().from(suppliers).orderBy(asc(suppliers.name)),
      this.drizzle.db
        .select({ supplierId: purchaseOrders.supplierId, cnt: count() })
        .from(purchaseOrders)
        .groupBy(purchaseOrders.supplierId),
    ]);
    const poMap = new Map(poCounts.map((r) => [r.supplierId, Number(r.cnt)]));
    return all.map((s) => ({
      ...s,
      _count: { purchaseOrders: poMap.get(s.id) ?? 0 },
    }));
  }

  async createSupplier(dto: CreateSupplierDto, actor: AuthUserSummary) {
    const codeClean = dto.code.trim().toUpperCase();
    const existing = await this.drizzle.db.query.suppliers.findFirst({
      where: eq(suppliers.code, codeClean),
    });
    if (existing) {
      throw new ConflictException(`Supplier code "${codeClean}" already exists`);
    }

    const [created] = await this.drizzle.db
      .insert(suppliers)
      .values({
        name: dto.name.trim(),
        code: codeClean,
        contactName: dto.contactName.trim(),
        email: dto.email.trim().toLowerCase(),
        phone: dto.phone.trim(),
        gstin: dto.gstin?.trim() || null,
        address: dto.address.trim(),
        paymentTerms: dto.paymentTerms?.trim() || 'Net 30',
        leadTimeDays: dto.leadTimeDays ?? 7,
        isActive: dto.isActive ?? true,
      })
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_SUPPLIER',
      entityType: 'Supplier',
      entityId: created!.id,
      afterData: created,
    });
    return created;
  }

  async updateSupplier(id: string, dto: Partial<CreateSupplierDto>, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.suppliers.findFirst({
      where: eq(suppliers.id, id),
    });
    if (!existing) throw new NotFoundException('Supplier not found');

    const [updated] = await this.drizzle.db
      .update(suppliers)
      .set({
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.code !== undefined ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.contactName !== undefined ? { contactName: dto.contactName.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.gstin !== undefined ? { gstin: dto.gstin?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.paymentTerms !== undefined ? { paymentTerms: dto.paymentTerms.trim() } : {}),
        ...(dto.leadTimeDays !== undefined ? { leadTimeDays: dto.leadTimeDays } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      })
      .where(eq(suppliers.id, id))
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_SUPPLIER',
      entityType: 'Supplier',
      entityId: id,
      beforeData: existing,
      afterData: dto,
    });
    return updated;
  }

  listPurchaseOrders() {
    return this.drizzle.db.query.purchaseOrders.findMany({
      orderBy: (po) => [desc(po.createdAt)],
      with: {
        supplier: { columns: { id: true, name: true, code: true } },
        items: {
          with: {
            variant: {
              columns: { sku: true, title: true },
              with: { product: { columns: { name: true } } },
            },
          },
        },
      },
    });
  }

  async createPurchaseOrder(dto: CreatePurchaseOrderDto, actor: AuthUserSummary) {
    if (!dto.items.length) {
      throw new BadRequestException('Purchase order needs at least 1 item');
    }
    const supplier = await this.drizzle.db.query.suppliers.findFirst({
      where: eq(suppliers.id, dto.supplierId),
    });
    if (!supplier) throw new NotFoundException('Supplier not found');

    const subtotalPaise = dto.items.reduce(
      (sum, item) => sum + item.quantityOrdered * item.unitCostPaise,
      0,
    );
    const taxPaise = Math.round(subtotalPaise * 0.18);
    const totalPaise = subtotalPaise + taxPaise;
    const poNumber = `PO-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const poId = await this.drizzle.db.transaction(async (tx) => {
      const [po] = await tx
        .insert(purchaseOrders)
        .values({
          poNumber,
          supplierId: dto.supplierId,
          status: 'ORDERED',
          expectedDate: dto.expectedDate ? new Date(dto.expectedDate) : null,
          subtotalPaise,
          taxPaise,
          totalPaise,
          notes: dto.notes ?? null,
          createdById: actor.id,
        })
        .returning({ id: purchaseOrders.id });

      await tx.insert(purchaseOrderItems).values(
        dto.items.map((item) => ({
          purchaseOrderId: po!.id,
          variantId: item.variantId,
          quantityOrdered: item.quantityOrdered,
          quantityReceived: 0,
          unitCostPaise: item.unitCostPaise,
          totalPaise: item.quantityOrdered * item.unitCostPaise,
        })),
      );

      return po!.id;
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_PURCHASE_ORDER',
      entityType: 'PurchaseOrder',
      entityId: poId,
      afterData: { poNumber, supplierId: dto.supplierId, totalPaise },
    });

    return this.drizzle.db.query.purchaseOrders.findFirst({
      where: eq(purchaseOrders.id, poId),
      with: { supplier: true, items: true },
    });
  }

  async receivePurchaseOrder(poId: string, actor: AuthUserSummary) {
    const received = await this.drizzle.db.transaction(async (tx) => {
      const po = await tx.query.purchaseOrders.findFirst({
        where: eq(purchaseOrders.id, poId),
        with: { items: true },
      });
      if (!po) throw new NotFoundException('Purchase order not found');
      if (po.status === 'RECEIVED') {
        throw new BadRequestException('Purchase order already received');
      }
      if (po.status === 'CANCELLED') {
        throw new BadRequestException('Cancelled purchase order cannot be received');
      }

      for (const item of po.items) {
        const remaining = item.quantityOrdered - item.quantityReceived;
        if (remaining <= 0) continue;

        const invRes = await tx.execute(
          sql`SELECT id, "quantityOnHand" FROM "Inventory" WHERE "variantId" = ${item.variantId} FOR UPDATE`,
        );
        const inv = invRes.rows[0] as { id: string; quantityOnHand: number } | undefined;
        if (!inv) {
          throw new NotFoundException(`Inventory record missing for variant ${item.variantId}`);
        }

        const nextOnHand = Number(inv.quantityOnHand) + remaining;
        await tx
          .update(inventory)
          .set({ quantityOnHand: nextOnHand })
          .where(eq(inventory.id, inv.id));

        await tx.insert(stockMovements).values({
          variantId: item.variantId,
          inventoryId: inv.id,
          type: 'PURCHASE_RECEIPT',
          quantityDelta: remaining,
          balanceAfter: nextOnHand,
          referenceType: 'PURCHASE_ORDER',
          referenceId: po.id,
          reason: `Received PO ${po.poNumber}`,
          performedById: actor.id,
        });

        await tx
          .update(purchaseOrderItems)
          .set({ quantityReceived: item.quantityOrdered })
          .where(eq(purchaseOrderItems.id, item.id));
      }

      await tx
        .update(purchaseOrders)
        .set({ status: 'RECEIVED', receivedDate: new Date() })
        .where(eq(purchaseOrders.id, poId));

      return tx.query.purchaseOrders.findFirst({
        where: eq(purchaseOrders.id, poId),
        with: { supplier: true, items: true },
      });
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'RECEIVE_PURCHASE_ORDER',
      entityType: 'PurchaseOrder',
      entityId: poId,
    });

    return received;
  }
}

@ApiTags('Admin Suppliers & Purchase Orders')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN_PORTAL')
@RequirePermissions(PERMISSION_SLUGS.SUPPLIERS_WRITE)
@Controller('admin/suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Get()
  listSuppliers() {
    return this.suppliersService.listSuppliers();
  }

  @Post()
  createSupplier(@Body() dto: CreateSupplierDto, @CurrentUser() actor: AuthUserSummary) {
    return this.suppliersService.createSupplier(dto, actor);
  }

  @Patch(':id')
  updateSupplier(
    @Param('id') id: string,
    @Body() dto: Partial<CreateSupplierDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.suppliersService.updateSupplier(id, dto, actor);
  }

  @Get('purchase-orders')
  listPurchaseOrders() {
    return this.suppliersService.listPurchaseOrders();
  }

  @Post('purchase-orders')
  createPurchaseOrder(
    @Body() dto: CreatePurchaseOrderDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.suppliersService.createPurchaseOrder(dto, actor);
  }

  @Post('purchase-orders/:id/receive')
  receivePurchaseOrder(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.suppliersService.receivePurchaseOrder(id, actor);
  }
}

@Module({
  controllers: [SuppliersController],
  providers: [SuppliersService],
  exports: [SuppliersService],
})
export class SuppliersModule {}
