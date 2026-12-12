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
import bcrypt from 'bcryptjs';
import { IsBoolean, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { PERMISSION_SLUGS, ROLE_SLUGS } from '@sm-sports/shared';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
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
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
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
        role: { select: { slug: true, name: true } },
        addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatarUrl: true,
      },
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    return { updated: true };
  }

  async listAddresses(userId: string) {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createAddress(userId: string, dto: UpsertAddressDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.create({
        data: {
          userId,
          label: dto.label ?? 'Home',
          recipientName: dto.recipientName,
          phone: dto.phone,
          line1: dto.line1,
          line2: dto.line2,
          city: dto.city,
          state: dto.state,
          postalCode: dto.postalCode,
          gstin: dto.gstin,
          isDefault: dto.isDefault ?? false,
        },
      });
    });
  }

  async updateAddress(userId: string, addressId: string, dto: UpsertAddressDto) {
    const existing = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) throw new NotFoundException('Address not found');

    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.update({
        where: { id: addressId },
        data: dto,
      });
    });
  }

  async deleteAddress(userId: string, addressId: string) {
    const existing = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) throw new NotFoundException('Address not found');
    await this.prisma.address.delete({ where: { id: addressId } });
    return { deleted: true };
  }

  async listCustomersAdmin(params: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const where: Record<string, unknown> = {
      role: { slug: ROLE_SLUGS.CUSTOMER },
    };
    if (params.search) {
      where.OR = [
        { email: { contains: params.search, mode: 'insensitive' } },
        { firstName: { contains: params.search, mode: 'insensitive' } },
        { lastName: { contains: params.search, mode: 'insensitive' } },
        { phone: { contains: params.search } },
      ];
    }

    const [customers, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          isActive: true,
          isEmailVerified: true,
          createdAt: true,
          lastLoginAt: true,
          orders: {
            select: {
              id: true,
              totalPaise: true,
              paymentStatus: true,
              createdAt: true,
            },
          },
          _count: {
            select: { orders: true, returnRequests: true, supportTickets: true },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    const items = customers.map((c) => {
      const paidOrders = c.orders.filter((o) => o.paymentStatus === 'PAID');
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
        orderCount: c._count.orders,
        returnsCount: c._count.returnRequests,
        supportTicketsCount: c._count.supportTickets,
        totalSpentPaise,
        lastPurchaseAt,
      };
    });

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getCustomerDetailAdmin(customerId: string) {
    const customer = await this.prisma.user.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        isEmailVerified: true,
        createdAt: true,
        lastLoginAt: true,
        addresses: true,
        orders: {
          orderBy: { createdAt: 'desc' },
          include: { items: true, payments: true, refunds: true },
        },
        returnRequests: { orderBy: { createdAt: 'desc' }, include: { items: true } },
        supportTickets: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');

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
    const updated = await this.prisma.user.update({
      where: { id: customerId },
      data: { isActive },
      select: { id: true, email: true, isActive: true },
    });
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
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
