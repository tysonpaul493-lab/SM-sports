import {
  BadRequestException,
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
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  addresses,
  and,
  count,
  desc,
  eq,
  ilike,
  or,
  orders,
  roles,
  users,
  type SQL,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, ROLE_SLUGS } from '@sm-sports/shared';
import bcrypt from 'bcryptjs';
import { IsBoolean, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { AuditService } from '../audit/audit.module';

class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  lastName?: string;

  @IsOptional()
  @Matches(/^[6-9]\d{9}$/)
  phone?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;
}

class UpsertAddressDto {
  @IsOptional()
  @IsString()
  label?: string;

  @IsString()
  recipientName!: string;

  @Matches(/^[6-9]\d{9}$/)
  phone!: string;

  @IsString()
  line1!: string;

  @IsOptional()
  @IsString()
  line2?: string;

  @IsString()
  city!: string;

  @IsString()
  state!: string;

  @Matches(/^\d{6}$/)
  postalCode!: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatarUrl: true,
        isEmailVerified: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        createdAt: true,
      },
      with: {
        role: { columns: { slug: true, name: true } },
        addresses: {
          orderBy: (a) => [desc(a.isDefault), desc(a.createdAt)],
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const [updated] = await this.drizzle.db
      .update(users)
      .set({
        ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
        avatarUrl: users.avatarUrl,
      });
    if (!updated) throw new NotFoundException('User not found');
    return updated;
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (!user) throw new NotFoundException('User not found');
    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.drizzle.db.update(users).set({ passwordHash }).where(eq(users.id, userId));
    return { updated: true };
  }

  async listAddresses(userId: string) {
    return this.drizzle.db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, userId))
      .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
  }

  async createAddress(userId: string, dto: UpsertAddressDto) {
    return this.drizzle.db.transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, userId));
      }
      const [created] = await tx
        .insert(addresses)
        .values({
          userId,
          label: dto.label ?? 'Home',
          recipientName: dto.recipientName,
          phone: dto.phone,
          line1: dto.line1,
          line2: dto.line2 ?? null,
          city: dto.city,
          state: dto.state,
          postalCode: dto.postalCode,
          country: dto.country ?? 'India',
          gstin: dto.gstin ?? null,
          isDefault: dto.isDefault ?? false,
        })
        .returning();
      return created;
    });
  }

  async updateAddress(userId: string, addressId: string, dto: UpsertAddressDto) {
    const existing = await this.drizzle.db.query.addresses.findFirst({
      where: and(eq(addresses.id, addressId), eq(addresses.userId, userId)),
    });
    if (!existing) throw new NotFoundException('Address not found');

    return this.drizzle.db.transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, userId));
      }
      const [updated] = await tx
        .update(addresses)
        .set({
          label: dto.label ?? existing.label,
          recipientName: dto.recipientName,
          phone: dto.phone,
          line1: dto.line1,
          line2: dto.line2 ?? null,
          city: dto.city,
          state: dto.state,
          postalCode: dto.postalCode,
          country: dto.country ?? existing.country,
          gstin: dto.gstin ?? null,
          isDefault: dto.isDefault ?? existing.isDefault,
        })
        .where(and(eq(addresses.id, addressId), eq(addresses.userId, userId)))
        .returning();
      return updated;
    });
  }

  async deleteAddress(userId: string, addressId: string) {
    const existing = await this.drizzle.db.query.addresses.findFirst({
      where: and(eq(addresses.id, addressId), eq(addresses.userId, userId)),
    });
    if (!existing) throw new NotFoundException('Address not found');
    await this.drizzle.db
      .delete(addresses)
      .where(and(eq(addresses.id, addressId), eq(addresses.userId, userId)));
    return { deleted: true };
  }

  async listCustomersAdmin(params: { page?: number; limit?: number; search?: string }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));

    const customerRole = await this.drizzle.db.query.roles.findFirst({
      where: eq(roles.slug, ROLE_SLUGS.CUSTOMER),
    });
    if (!customerRole) {
      return { items: [], meta: { total: 0, page, limit, totalPages: 1 } };
    }

    const conditions: SQL[] = [eq(users.roleId, customerRole.id)];
    if (params.search?.trim()) {
      const pattern = `%${params.search.trim()}%`;
      conditions.push(
        or(
          ilike(users.email, pattern),
          ilike(users.firstName, pattern),
          ilike(users.lastName, pattern),
          ilike(users.phone, pattern),
        )!,
      );
    }

    const whereClause = and(...conditions);

    const [customers, totalRows] = await Promise.all([
      this.drizzle.db.query.users.findMany({
        where: whereClause,
        orderBy: (u) => [desc(u.createdAt)],
        limit,
        offset: (page - 1) * limit,
        columns: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          isActive: true,
          isEmailVerified: true,
          createdAt: true,
          lastLoginAt: true,
        },
        with: {
          orders: {
            columns: {
              id: true,
              totalPaise: true,
              paymentStatus: true,
              createdAt: true,
            },
          },
          returnRequests: { columns: { id: true } },
          supportTickets: { columns: { id: true } },
        },
      }),
      this.drizzle.db.select({ cnt: count() }).from(users).where(whereClause),
    ]);

    const items = customers.map((c) => {
      const paidOrders = c.orders.filter(
        (o) => o.paymentStatus === 'PAID' || o.paymentStatus === 'PARTIALLY_REFUNDED',
      );
      const totalSpentPaise = paidOrders.reduce((acc, o) => acc + o.totalPaise, 0);
      const lastPurchaseAt =
        c.orders.length > 0
          ? c.orders.reduce((max, o) => (o.createdAt > max ? o.createdAt : max), c.orders[0]!.createdAt)
          : null;

      return {
        id: c.id,
        email: c.email,
        firstName: c.firstName,
        lastName: c.lastName,
        phone: c.phone,
        isActive: c.isActive,
        isEmailVerified: c.isEmailVerified,
        createdAt: c.createdAt,
        lastLoginAt: c.lastLoginAt,
        orderCount: c.orders.length,
        returnsCount: c.returnRequests.length,
        supportTicketsCount: c.supportTickets.length,
        totalSpentPaise,
        lastPurchaseAt,
      };
    });

    const total = Number(totalRows[0]?.cnt ?? 0);
    return {
      items,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getCustomerDetailAdmin(customerId: string) {
    const customer = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, customerId),
      columns: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        isEmailVerified: true,
        createdAt: true,
        lastLoginAt: true,
      },
      with: {
        role: { columns: { slug: true } },
        addresses: true,
        orders: {
          orderBy: (o) => [desc(o.createdAt)],
          with: { items: true, payments: true, refunds: true },
        },
        returnRequests: {
          orderBy: (r) => [desc(r.createdAt)],
          with: { items: true },
        },
        supportTickets: {
          orderBy: (t) => [desc(t.createdAt)],
        },
      },
    });
    if (!customer || customer.role?.slug !== ROLE_SLUGS.CUSTOMER) {
      throw new NotFoundException('Customer not found');
    }

    const totalSpentPaise = customer.orders
      .filter((o) => o.paymentStatus === 'PAID' || o.paymentStatus === 'PARTIALLY_REFUNDED')
      .reduce((sum, o) => sum + o.totalPaise, 0);
    const totalRefundedPaise = customer.orders.reduce(
      (sum, o) => sum + o.refunds.reduce((rSum, r) => rSum + r.amountPaise, 0),
      0,
    );

    return {
      ...customer,
      totalSpentPaise,
      totalRefundedPaise,
      orderCount: customer.orders.length,
    };
  }

  async toggleCustomerStatus(
    customerId: string,
    isActive: boolean,
    actor: { id: string; email: string; role: string },
  ) {
    const target = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, customerId),
      with: { role: { columns: { slug: true } } },
    });
    if (!target || target.role?.slug !== ROLE_SLUGS.CUSTOMER) {
      throw new NotFoundException('Customer account not found');
    }

    const [updated] = await this.drizzle.db
      .update(users)
      .set({ isActive })
      .where(eq(users.id, customerId))
      .returning({ id: users.id, email: users.email, isActive: users.isActive });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isActive ? 'ACTIVATE_CUSTOMER' : 'DEACTIVATE_CUSTOMER',
      entityType: 'User',
      entityId: customerId,
      afterData: { isActive },
    });
    return updated;
  }
}

@ApiTags('Users & Customers')
@ApiBearerAuth()
@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('users/me')
  getProfile(@CurrentUser('id') userId: string) {
    return this.usersService.getProfile(userId);
  }

  @Patch('users/me')
  updateProfile(@CurrentUser('id') userId: string, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(userId, dto);
  }

  @Post('users/me/password')
  changePassword(@CurrentUser('id') userId: string, @Body() dto: ChangePasswordDto) {
    return this.usersService.changePassword(userId, dto);
  }

  @Get('users/me/addresses')
  listAddresses(@CurrentUser('id') userId: string) {
    return this.usersService.listAddresses(userId);
  }

  @Post('users/me/addresses')
  createAddress(@CurrentUser('id') userId: string, @Body() dto: UpsertAddressDto) {
    return this.usersService.createAddress(userId, dto);
  }

  @Patch('users/me/addresses/:id')
  updateAddress(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpsertAddressDto,
  ) {
    return this.usersService.updateAddress(userId, id, dto);
  }

  @Delete('users/me/addresses/:id')
  deleteAddress(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.usersService.deleteAddress(userId, id);
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.CUSTOMERS_READ)
  @Get('admin/customers')
  listCustomersAdmin(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    return this.usersService.listCustomersAdmin({ page, limit, search });
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.CUSTOMERS_READ)
  @Get('admin/customers/:id')
  getCustomerDetailAdmin(@Param('id') id: string) {
    return this.usersService.getCustomerDetailAdmin(id);
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.CUSTOMERS_WRITE)
  @Patch('admin/customers/:id/status')
  toggleCustomerStatus(
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
    @CurrentUser() actor: { id: string; email: string; role: string },
  ) {
    return this.usersService.toggleCustomerStatus(id, body.isActive, actor);
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
