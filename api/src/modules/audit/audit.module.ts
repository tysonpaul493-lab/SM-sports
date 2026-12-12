import { Controller, Get, Global, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { PERMISSION_SLUGS } from '@sm-sports/shared';
import { RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';

export interface AuditEntryInput {
  actorId?: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeData?: unknown;
  afterData?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditEntryInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorEmail: input.actorEmail,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        beforeData: input.beforeData ? (input.beforeData as object) : undefined,
        afterData: input.afterData ? (input.afterData as object) : undefined,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
  }

  async findAll(params: {
    page?: number;
    limit?: number;
    entityType?: string;
    actorEmail?: string;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
    const where: Record<string, unknown> = {};
    if (params.entityType) where.entityType = params.entityType;
    if (params.actorEmail) {
      where.actorEmail = { contains: params.actorEmail, mode: 'insensitive' };
    }

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findLoginAudits(params: { page?: number; limit?: number; portal?: string }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
    const where: Record<string, unknown> = {};
    if (params.portal) where.portal = params.portal;

    const [items, total] = await Promise.all([
      this.prisma.loginAudit.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.loginAudit.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}

@ApiTags('Admin Audit')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN_PORTAL')
@RequirePermissions(PERMISSION_SLUGS.AUDIT_READ)
@Controller('admin/audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  getAuditLogs(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('entityType') entityType?: string,
    @Query('actorEmail') actorEmail?: string,
  ) {
    return this.auditService.findAll({ page, limit, entityType, actorEmail });
  }

  @Get('logins')
  getLoginAudits(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('portal') portal?: string,
  ) {
    return this.auditService.findLoginAudits({ page, limit, portal });
  }
}

@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
