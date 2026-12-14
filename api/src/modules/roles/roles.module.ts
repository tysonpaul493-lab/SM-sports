import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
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
  asc,
  desc,
  eq,
  inArray,
  permissions,
  rolePermissions,
  roles,
  users,
} from '@sm-sports/database';
import { ADMIN_ROLE_SLUGS, PERMISSION_SLUGS, ROLE_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import bcrypt from 'bcryptjs';
import { IsArray, IsBoolean, IsEmail, IsString, MinLength } from 'class-validator';
import { CurrentUser, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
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

class ToggleStaffStatusDto {
  @IsBoolean()
  isActive!: boolean;
}

@Injectable()
export class RolesService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
  ) {}

  async listRoles() {
    const rows = await this.drizzle.db.query.roles.findMany({
      orderBy: (r) => [asc(r.name)],
      with: {
        rolePermissions: {
          with: { permission: true },
        },
        users: {
          columns: { id: true },
        },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      isSystem: r.isSystem,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      permissions: r.rolePermissions,
      _count: { users: r.users.length },
    }));
  }

  async listPermissions() {
    return this.drizzle.db.select().from(permissions).orderBy(asc(permissions.slug));
  }

  async updateRolePermissions(
    roleId: string,
    dto: UpdateRolePermissionsDto,
    actor: AuthUserSummary,
  ) {
    const role = await this.drizzle.db.query.roles.findFirst({
      where: eq(roles.id, roleId),
    });
    if (!role) throw new BadRequestException('Role not found');
    if (role.slug === ROLE_SLUGS.SUPER_ADMIN && actor.role !== ROLE_SLUGS.SUPER_ADMIN) {
      throw new ForbiddenException('Only a Super Admin can modify Super Admin permissions');
    }
    if (role.slug === ROLE_SLUGS.CUSTOMER) {
      throw new BadRequestException('Customer role permissions cannot be elevated');
    }

    await this.drizzle.db.transaction(async (tx) => {
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
      const uniquePermIds = Array.from(new Set(dto.permissionIds));
      if (uniquePermIds.length > 0) {
        await tx
          .insert(rolePermissions)
          .values(uniquePermIds.map((permissionId) => ({ roleId, permissionId })))
          .onConflictDoNothing();
      }
    });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_ROLE_PERMISSIONS',
      entityType: 'Role',
      entityId: roleId,
      afterData: { permissionIds: dto.permissionIds },
    });

    const updated = await this.drizzle.db.query.roles.findFirst({
      where: eq(roles.id, roleId),
      with: { rolePermissions: { with: { permission: true } } },
    });
    return updated ? { ...updated, permissions: updated.rolePermissions } : null;
  }

  async listStaff() {
    const adminRoles = await this.drizzle.db
      .select({ id: roles.id })
      .from(roles)
      .where(inArray(roles.slug, ADMIN_ROLE_SLUGS));
    const roleIds = adminRoles.map((r) => r.id);
    if (roleIds.length === 0) return [];

    return this.drizzle.db.query.users.findMany({
      where: inArray(users.roleId, roleIds),
      orderBy: (u) => [desc(u.createdAt)],
      columns: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        isActive: true,
        twoFactorEnabled: true,
        lastLoginAt: true,
      },
      with: {
        role: { columns: { id: true, name: true, slug: true } },
      },
    });
  }

  async createStaff(dto: CreateStaffDto, actor: AuthUserSummary) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.drizzle.db.query.users.findFirst({
      where: eq(users.email, email),
      columns: { id: true },
    });
    if (exists) throw new ConflictException('Email already in use');

    const role = await this.drizzle.db.query.roles.findFirst({
      where: eq(roles.id, dto.roleId),
    });
    if (!role || role.slug === ROLE_SLUGS.CUSTOMER) {
      throw new BadRequestException('Invalid staff role');
    }
    if (role.slug === ROLE_SLUGS.SUPER_ADMIN && actor.role !== ROLE_SLUGS.SUPER_ADMIN) {
      throw new ForbiddenException('Only a Super Admin can create another Super Admin');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const [created] = await this.drizzle.db
      .insert(users)
      .values({
        email,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        passwordHash,
        roleId: dto.roleId,
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
      })
      .returning({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        isActive: users.isActive,
      });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_STAFF_USER',
      entityType: 'User',
      entityId: created!.id,
      afterData: { email: created!.email, role: role.slug },
    });

    return {
      ...created!,
      role: { id: role.id, name: role.name, slug: role.slug },
    };
  }

  async assignRole(userId: string, roleId: string, actor: AuthUserSummary) {
    const targetUser = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, userId),
      with: { role: true },
    });
    if (!targetUser) throw new NotFoundException('Staff user not found');

    const newRole = await this.drizzle.db.query.roles.findFirst({
      where: eq(roles.id, roleId),
    });
    if (!newRole) throw new BadRequestException('Target role not found');

    if (
      (targetUser.role?.slug === ROLE_SLUGS.SUPER_ADMIN || newRole.slug === ROLE_SLUGS.SUPER_ADMIN) &&
      actor.role !== ROLE_SLUGS.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Only a Super Admin can assign or alter Super Admin roles');
    }
    if (userId === actor.id && newRole.slug !== actor.role) {
      throw new BadRequestException('You cannot change your own role directly');
    }

    const [updated] = await this.drizzle.db
      .update(users)
      .set({ roleId })
      .where(eq(users.id, userId))
      .returning({ id: users.id, email: users.email });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'ASSIGN_USER_ROLE',
      entityType: 'User',
      entityId: userId,
      beforeData: { roleId: targetUser.roleId },
      afterData: { roleId },
    });

    return {
      ...updated!,
      role: { id: newRole.id, name: newRole.name, slug: newRole.slug },
    };
  }

  async toggleStaffStatus(userId: string, isActive: boolean, actor: AuthUserSummary) {
    if (userId === actor.id) {
      throw new BadRequestException('You cannot deactivate your own active session account');
    }
    const target = await this.drizzle.db.query.users.findFirst({
      where: eq(users.id, userId),
      with: { role: true },
    });
    if (!target) throw new NotFoundException('Staff user not found');
    if (target.role?.slug === ROLE_SLUGS.SUPER_ADMIN && actor.role !== ROLE_SLUGS.SUPER_ADMIN) {
      throw new ForbiddenException('Only a Super Admin can deactivate another Super Admin');
    }

    const [updated] = await this.drizzle.db
      .update(users)
      .set({ isActive })
      .where(eq(users.id, userId))
      .returning({ id: users.id, email: users.email, isActive: users.isActive });

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: isActive ? 'ACTIVATE_STAFF_USER' : 'DEACTIVATE_STAFF_USER',
      entityType: 'User',
      entityId: userId,
      afterData: { isActive },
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

  @Patch('staff/:userId/status')
  toggleStaffStatus(
    @Param('userId') userId: string,
    @Body() dto: ToggleStaffStatusDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.rolesService.toggleStaffStatus(userId, dto.isActive, actor);
  }

  @Delete('staff/:userId')
  deactivateStaff(
    @Param('userId') userId: string,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.rolesService.toggleStaffStatus(userId, false, actor);
  }
}

@Module({
  controllers: [RolesController],
  providers: [RolesService],
  exports: [RolesService],
})
export class RolesModule {}
