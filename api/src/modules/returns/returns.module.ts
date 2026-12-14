import crypto from 'node:crypto';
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
import {
  and,
  desc,
  eq,
  inventory,
  orders,
  orderStatusHistory,
  returnItems,
  returnRequests,
  sql,
  stockMovements,
  storeSettings,
  users,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';
import { AuditService } from '../audit/audit.module';

const RETURN_TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ['APPROVED', 'REJECTED'],
  APPROVED: ['PICKUP_SCHEDULED', 'RECEIVED', 'REJECTED'],
  PICKUP_SCHEDULED: ['RECEIVED', 'REJECTED'],
  RECEIVED: ['REFUNDED'],
  REJECTED: [],
  REFUNDED: [],
};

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
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
    private readonly emailDispatcher: EmailDispatcherService,
  ) {}

  listMyReturns(userId: string) {
    return this.drizzle.db.query.returnRequests.findMany({
      where: eq(returnRequests.userId, userId),
      orderBy: (r) => [desc(r.createdAt)],
      with: {
        order: { columns: { orderNumber: true } },
        items: { with: { orderItem: true } },
        refunds: true,
      },
    });
  }

  async createReturn(userId: string, dto: CreateReturnDto) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Select at least one item to return');
    }

    const [order, settings] = await Promise.all([
      this.drizzle.db.query.orders.findFirst({
        where: and(eq(orders.id, dto.orderId), eq(orders.userId, userId)),
        with: {
          user: true,
          items: true,
          returns: { with: { items: true } },
        },
      }),
      this.drizzle.db.query.storeSettings.findFirst({ where: eq(storeSettings.id, 'default') }),
    ]);

    if (!order) throw new NotFoundException('Order not found');
    if (!['DELIVERED', 'RETURN_REQUESTED'].includes(order.status)) {
      throw new BadRequestException('Returns can only be requested for delivered orders');
    }

    const windowDays = settings?.returnWindowDays ?? 14;
    const deliveryDate = order.deliveredAt ?? order.updatedAt;
    const elapsedDays = (Date.now() - deliveryDate.getTime()) / (1000 * 60 * 60 * 24);
    if (elapsedDays > windowDays) {
      throw new BadRequestException(
        `Return window (${windowDays} days from delivery) has expired for this order`,
      );
    }

    const alreadyReturnedQty = new Map<string, number>();
    for (const prev of order.returns) {
      if (prev.status === 'REJECTED') continue;
      for (const ri of prev.items) {
        alreadyReturnedQty.set(
          ri.orderItemId,
          (alreadyReturnedQty.get(ri.orderItemId) ?? 0) + ri.quantity,
        );
      }
    }

    const orderItemMap = new Map(order.items.map((i) => [i.id, i]));
    let refundAmountPaise = 0;

    for (const reqItem of dto.items) {
      const oi = orderItemMap.get(reqItem.orderItemId);
      if (!oi) {
        throw new BadRequestException('Invalid order item specified for return');
      }
      const remaining = oi.quantity - (alreadyReturnedQty.get(oi.id) ?? 0);
      if (reqItem.quantity > remaining) {
        throw new BadRequestException(
          `Return quantity exceeds remaining returnable quantity (${Math.max(0, remaining)}) for ${oi.productName}`,
        );
      }
      refundAmountPaise += Math.round((oi.totalPaise / oi.quantity) * reqItem.quantity);
    }

    const returnNumber = `SMS-RET-${new Date().getFullYear()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const created = await this.drizzle.db.transaction(async (tx) => {
      const [ret] = await tx
        .insert(returnRequests)
        .values({
          returnNumber,
          orderId: order.id,
          userId,
          reason: dto.reason.trim(),
          description: dto.description.trim(),
          refundAmountPaise,
        })
        .returning();

      const items = await tx
        .insert(returnItems)
        .values(
          dto.items.map((i) => ({
            returnRequestId: ret!.id,
            orderItemId: i.orderItemId,
            quantity: i.quantity,
            condition: i.condition ?? 'TRIED_ON',
            restockable: i.condition !== 'DAMAGED' && i.condition !== 'DEFECTIVE',
          })),
        )
        .returning();

      if (order.status === 'DELIVERED') {
        await tx
          .update(orders)
          .set({ status: 'RETURN_REQUESTED' })
          .where(eq(orders.id, order.id));
        await tx.insert(orderStatusHistory).values({
          orderId: order.id,
          fromStatus: order.status,
          toStatus: 'RETURN_REQUESTED',
          note: `Return requested (${returnNumber})`,
          changedById: userId,
        });
      }

      return { ...ret!, items };
    });

    await this.emailDispatcher.sendEmail({
      userId,
      to: order.user.email,
      type: 'RETURN_REQUESTED',
      subject: `Return Request Received — ${returnNumber}`,
      text: `We received your return request ${returnNumber} for order ${order.orderNumber}.`,
      html: `<p>Your return request <strong>${returnNumber}</strong> for order <strong>${order.orderNumber}</strong> is under review.</p>`,
    });

    return created;
  }

  listAdmin() {
    return this.drizzle.db.query.returnRequests.findMany({
      orderBy: (r) => [desc(r.createdAt)],
      with: {
        order: { columns: { id: true, orderNumber: true, totalPaise: true } },
        user: { columns: { id: true, email: true, firstName: true, lastName: true } },
        items: { with: { orderItem: true } },
      },
    });
  }

  async updateStatusAdmin(
    returnId: string,
    dto: UpdateReturnStatusDto,
    actor: AuthUserSummary,
  ) {
    const ret = await this.drizzle.db.query.returnRequests.findFirst({
      where: eq(returnRequests.id, returnId),
      with: {
        order: { columns: { orderNumber: true, status: true } },
        user: { columns: { email: true, firstName: true } },
        items: { with: { orderItem: true } },
      },
    });
    if (!ret) throw new NotFoundException('Return request not found');

    const allowed = RETURN_TRANSITIONS[ret.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid return status transition from ${ret.status} to ${dto.status}`,
      );
    }

    const updated = await this.drizzle.db.transaction(async (tx) => {
      const [next] = await tx
        .update(returnRequests)
        .set({
          status: dto.status,
          adminNotes: dto.adminNotes ?? ret.adminNotes,
          pickupAwb: dto.pickupAwb ?? ret.pickupAwb,
        })
        .where(eq(returnRequests.id, returnId))
        .returning();

      if (dto.status === 'RECEIVED') {
        await tx
          .update(orders)
          .set({ status: 'RETURNED' })
          .where(eq(orders.id, ret.orderId));
        await tx.insert(orderStatusHistory).values({
          orderId: ret.orderId,
          fromStatus: ret.order.status,
          toStatus: 'RETURNED',
          note: `Return ${ret.returnNumber} items received at warehouse`,
          changedById: actor.id,
        });

        if (dto.restockItems !== false) {
          for (const ri of ret.items) {
            if (!ri.restockable) continue;
            const invRes = await tx.execute(
              sql`SELECT id, "quantityOnHand" FROM "Inventory" WHERE "variantId" = ${ri.orderItem.variantId} FOR UPDATE`,
            );
            const inv = invRes.rows[0] as { id: string; quantityOnHand: number } | undefined;
            if (!inv) continue;

            const nextOnHand = Number(inv.quantityOnHand) + ri.quantity;
            await tx
              .update(inventory)
              .set({ quantityOnHand: nextOnHand })
              .where(eq(inventory.id, inv.id));

            await tx.insert(stockMovements).values({
              variantId: ri.orderItem.variantId,
              inventoryId: inv.id,
              type: 'RETURNED',
              quantityDelta: ri.quantity,
              balanceAfter: nextOnHand,
              referenceType: 'RETURN',
              referenceId: ret.id,
              reason: `Restocked from return ${ret.returnNumber}`,
              performedById: actor.id,
            });
          }
        }
      }

      return next!;
    });

    await this.emailDispatcher.sendEmail({
      userId: ret.userId,
      to: ret.user.email,
      type: `RETURN_${dto.status}`,
      subject: `Return Update (${ret.returnNumber}) — ${dto.status}`,
      text: `Your return request ${ret.returnNumber} status is now ${dto.status}.${
        dto.adminNotes ? ` Note: ${dto.adminNotes}` : ''
      }`,
      html: `<p>Your return request <strong>${ret.returnNumber}</strong> is now <strong>${dto.status}</strong>.</p>${
        dto.adminNotes ? `<p>Note: ${dto.adminNotes}</p>` : ''
      }`,
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `RETURN_${dto.status}`,
      entityType: 'ReturnRequest',
      entityId: returnId,
      afterData: { status: dto.status, adminNotes: dto.adminNotes },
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
