import {
  BadRequestException,
  Body,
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
import { IsArray, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { AuditService } from '../audit/audit.module';

class CreateSupplierDto {
  @IsString()
  name!: string;

  @IsString()
  code!: string;

  @IsString()
  contactName!: string;

  @IsString()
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
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  listSuppliers() {
    return this.prisma.supplier.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { purchaseOrders: true } } },
    });
  }

  createSupplier(dto: CreateSupplierDto) {
    return this.prisma.supplier.create({ data: dto });
  }

  updateSupplier(id: string, dto: Partial<CreateSupplierDto>) {
    return this.prisma.supplier.update({ where: { id }, data: dto });
  }

  listPurchaseOrders() {
    return this.prisma.purchaseOrder.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        supplier: { select: { id: true, name: true, code: true } },
        items: {
          include: {
            variant: { select: { sku: true, title: true, product: { select: { name: true } } } },
          },
        },
      },
    });
  }

  async createPurchaseOrder(dto: CreatePurchaseOrderDto, actor: AuthUserSummary) {
    if (!dto.items.length) throw new BadRequestException('Purchase order needs at least 1 item');

    const subtotalPaise = dto.items.reduce(
      (sum, item) => sum + item.quantityOrdered * item.unitCostPaise,
      0,
    );
    const taxPaise = Math.round(subtotalPaise * 0.18);
    const totalPaise = subtotalPaise + taxPaise;
    const poNumber = `PO-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;

    return this.prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: dto.supplierId,
        status: 'ORDERED',
        expectedDate: dto.expectedDate ? new Date(dto.expectedDate) : undefined,
        subtotalPaise,
        taxPaise,
        totalPaise,
        notes: dto.notes,
        createdById: actor.id,
        items: {
          create: dto.items.map((item) => ({
            variantId: item.variantId,
            quantityOrdered: item.quantityOrdered,
            unitCostPaise: item.unitCostPaise,
            totalPaise: item.quantityOrdered * item.unitCostPaise,
          })),
        },
      },
      include: { supplier: true, items: true },
    });
  }

  async receivePurchaseOrder(poId: string, actor: AuthUserSummary) {
    const received = await this.prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.findUnique({
        where: { id: poId },
        include: { items: true },
      });
      if (!po) throw new NotFoundException('Purchase order not found');
      if (po.status === 'RECEIVED') {
        throw new BadRequestException('Purchase order already received');
      }

      for (const item of po.items) {
        const remaining = item.quantityOrdered - item.quantityReceived;
        if (remaining <= 0) continue;

        const inv = await tx.inventory.findUniqueOrThrow({
          where: { variantId: item.variantId },
        });
        const nextOnHand = inv.quantityOnHand + remaining;
        await tx.inventory.update({
          where: { id: inv.id },
          data: { quantityOnHand: nextOnHand },
        });
        await tx.stockMovement.create({
          data: {
            variantId: item.variantId,
            inventoryId: inv.id,
            type: 'PURCHASE_RECEIPT',
            quantityDelta: remaining,
            balanceAfter: nextOnHand,
            referenceType: 'PURCHASE_ORDER',
            referenceId: po.id,
            reason: `Received PO ${po.poNumber}`,
            performedById: actor.id,
          },
        });
        await tx.purchaseOrderItem.update({
          where: { id: item.id },
          data: { quantityReceived: item.quantityOrdered },
        });
      }

      return tx.purchaseOrder.update({
        where: { id: poId },
        data: { status: 'RECEIVED', receivedDate: new Date() },
        include: { supplier: true, items: true },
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
  createSupplier(@Body() dto: CreateSupplierDto) {
    return this.suppliersService.createSupplier(dto);
  }

  @Patch(':id')
  updateSupplier(@Param('id') id: string, @Body() dto: Partial<CreateSupplierDto>) {
    return this.suppliersService.updateSupplier(id, dto);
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
