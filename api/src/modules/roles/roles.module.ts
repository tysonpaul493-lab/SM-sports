import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import bcrypt from 'bcryptjs';
import { IsArray, IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { ADMIN_ROLE_SLUGS, PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { AuditService } from '../audit/audit.module';

class CreateStaffDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  firstName!: string;

  @IsString()
  lastName!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  roleId!: string;
}

class UpdateRolePermissionsDto {
  @IsArray()
  @IsString({ each: true })
  permissionIds!: string[];
}

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listRoles() {
    return this.prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });
  }

  async listPermissions() {
    return this.prisma.permission.findMany({ orderBy: { slug: 'asc' } });
  }

  async updateRolePermissions(
    roleId: string,
    dto: UpdateRolePermissionsDto,
    actor: AuthUserSummary,
  ) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new BadRequestException('Role not found');

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      this.prisma.rolePermission.createMany({
        data: dto.permissionIds.map((permissionId) => ({ roleId, permissionId })),
      }),
    ]);

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_ROLE_PERMISSIONS',
      entityType: 'Role',
      entityId: roleId,
      afterData: { permissionIds: dto.permissionIds },
    });

    return this.prisma.role.findUnique({
      where: { id: roleId },
      include: { permissions: { include: { permission: true } } },
    });
  }

  async listStaff() {
    return this.prisma.user.findMany({
      where: { role: { slug: { in: ADMIN_ROLE_SLUGS } } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        isActive: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
        role: { select: { id: true, name: true, slug: true } },
      },
    });
  }

  async createStaff(dto: CreateStaffDto, actor: AuthUserSummary) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('Email already in use');

    const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } });
    if (!role) throw new BadRequestException('Invalid role');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const staff = await this.prisma.user.create({
      data: {
        email,
        firstName: dto.firstName,
        lastName: dto.lastName,
        passwordHash,
        roleId: dto.roleId,
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: { select: { id: true, name: true, slug: true } },
      },
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_STAFF_USER',
      entityType: 'User',
      entityId: staff.id,
      afterData: { email: staff.email, role: staff.role.slug },
    });

    return staff;
  }

  async assignRole(userId: string, roleId: string, actor: AuthUserSummary) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { roleId },
      select: { id: true, email: true, role: { select: { id: true, name: true, slug: true } } },
    });
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ASSIGN_USER_ROLE',
      entityType: 'User',
      entityId: userId,
      afterData: { roleId },
    });
    return updated;
  }
}

@ApiTags('Admin Roles & Permissions')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN_PORTAL')
@RequirePermissions(PERMISSION_SLUGS.ROLES_MANAGE)
@Controller('admin/roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  listRoles() {
    return this.rolesService.listRoles();
  }

  @Get('permissions')
  listPermissions() {
    return this.rolesService.listPermissions();
  }

  @Patch(':id/permissions')
  updateRolePermissions(
    @Param('id') id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.rolesService.updateRolePermissions(id, dto, actor);
  }

  @Get('staff')
  listStaff() {
    return this.rolesService.listStaff();
  }

  @Post('staff')
  createStaff(@Body() dto: CreateStaffDto, @CurrentUser() actor: AuthUserSummary) {
    return this.rolesService.createStaff(dto, actor);
  }

  @Patch('staff/:userId/role')
  assignRole(
    @Param('userId') userId: string,
    @Body() body: { roleId: string },
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.rolesService.assignRole(userId, body.roleId, actor);
  }
}

@Module({
  controllers: [RolesController],
  providers: [RolesService],
  exports: [RolesService],
})
export class RolesModule {}
