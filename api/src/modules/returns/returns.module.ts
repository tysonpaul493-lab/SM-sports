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
import { IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { AuditService } from '../audit/audit.module';

class ReturnItemDto {
  @IsString()
  orderItemId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString()
  condition?: string;
}

class CreateReturnDto {
  @IsString()
  orderId!: string;

  @IsString()
  reason!: string;

  @IsString()
  description!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReturnItemDto)
  items!: ReturnItemDto[];
}

class UpdateReturnStatusDto {
  @IsEnum(['APPROVED', 'REJECTED', 'PICKUP_SCHEDULED', 'RECEIVED', 'REFUNDED'])
  status!: 'APPROVED' | 'REJECTED' | 'PICKUP_SCHEDULED' | 'RECEIVED' | 'REFUNDED';

  @IsOptional()
  @IsString()
  adminNotes?: string;

  @IsOptional()
  @IsString()
  pickupAwb?: string;

  @IsOptional()
  @IsBoolean()
  restockItems?: boolean;
}

@Injectable()
export class ReturnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  listMyReturns(userId: string) {
    return this.prisma.returnRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        order: { select: { orderNumber: true } },
        items: { include: { orderItem: true } },
        refunds: true,
      },
    });
  }

  async createReturn(userId: string, dto: CreateReturnDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, userId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'DELIVERED') {
      throw new BadRequestException('Returns can only be requested for delivered orders');
    }

    const orderItemMap = new Map(order.items.map((i) => [i.id, i]));
    let refundAmountPaise = 0;

    for (const reqItem of dto.items) {
      const oi = orderItemMap.get(reqItem.orderItemId);
      if (!oi || reqItem.quantity > oi.quantity) {
        throw new BadRequestException('Invalid return item or quantity');
      }
      refundAmountPaise += Math.round((oi.totalPaise / oi.quantity) * reqItem.quantity);
    }

    const returnNumber = `SMS-RET-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.returnRequest.create({
        data: {
          returnNumber,
          orderId: order.id,
          userId,
          reason: dto.reason,
          description: dto.description,
          refundAmountPaise,
          items: {
            create: dto.items.map((i) => ({
              orderItemId: i.orderItemId,
              quantity: i.quantity,
              condition: i.condition ?? 'TRIED_ON',
              restockable: i.condition !== 'DAMAGED' && i.condition !== 'DEFECTIVE',
            })),
          },
        },
        include: { items: true },
      });

      await tx.order.update({
        where: { id: order.id },
        data: { status: 'RETURN_REQUESTED' },
      });

      return created;
    });
  }

  listAdmin() {
    return this.prisma.returnRequest.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        order: { select: { id: true, orderNumber: true, totalPaise: true } },
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
        items: { include: { orderItem: true } },
      },
    });
  }

  async updateStatusAdmin(
    returnId: string,
    dto: UpdateReturnStatusDto,
    actor: AuthUserSummary,
  ) {
    const ret = await this.prisma.returnRequest.findUnique({
      where: { id: returnId },
      include: { items: { include: { orderItem: true } } },
    });
    if (!ret) throw new NotFoundException('Return request not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.returnRequest.update({
        where: { id: returnId },
        data: {
          status: dto.status,
          adminNotes: dto.adminNotes ?? ret.adminNotes,
          pickupAwb: dto.pickupAwb ?? ret.pickupAwb,
        },
      });

      if (dto.status === 'RECEIVED') {
        await tx.order.update({
          where: { id: ret.orderId },
          data: { status: 'RETURNED' },
        });

        if (dto.restockItems !== false) {
          for (const ri of ret.items) {
            if (!ri.restockable) continue;
            const inv = await tx.inventory.findUnique({
              where: { variantId: ri.orderItem.variantId },
            });
            if (!inv) continue;
            const nextOnHand = inv.quantityOnHand + ri.quantity;
            await tx.inventory.update({
              where: { id: inv.id },
              data: { quantityOnHand: nextOnHand },
            });
            await tx.stockMovement.create({
              data: {
                variantId: ri.orderItem.variantId,
                inventoryId: inv.id,
                type: 'RETURNED',
                quantityDelta: ri.quantity,
                balanceAfter: nextOnHand,
                referenceType: 'RETURN',
                referenceId: ret.id,
                reason: `Restocked from return ${ret.returnNumber}`,
                performedById: actor.id,
              },
            });
          }
        }
      }

      return next;
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `RETURN_${dto.status}`,
      entityType: 'ReturnRequest',
      entityId: returnId,
    });

    return updated;
  }
}

@ApiTags('Returns')
@ApiBearerAuth()
@Controller()
export class ReturnsController {
  constructor(private readonly returnsService: ReturnsService) {}

  @Get('returns/my')
  listMyReturns(@CurrentUser('id') userId: string) {
    return this.returnsService.listMyReturns(userId);
  }

  @Post('returns')
  createReturn(@CurrentUser('id') userId: string, @Body() dto: CreateReturnDto) {
    return this.returnsService.createReturn(userId, dto);
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.RETURNS_WRITE)
  @Get('admin/returns')
  listAdmin() {
    return this.returnsService.listAdmin();
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.RETURNS_WRITE)
  @Patch('admin/returns/:id')
  updateStatusAdmin(
    @Param('id') id: string,
    @Body() dto: UpdateReturnStatusDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.returnsService.updateStatusAdmin(id, dto, actor);
  }
}

@Module({
  controllers: [ReturnsController],
  providers: [ReturnsService],
  exports: [ReturnsService],
})
export class ReturnsModule {}
