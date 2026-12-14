import { Controller, Get, Global, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSION_SLUGS } from '@sm-sports/shared';
import {
  and,
  auditLogs,
  count,
  desc,
  eq,
  ilike,
  loginAudits,
  type SQL,
} from '@sm-sports/database';
import { RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';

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
  constructor(private readonly drizzle: DrizzleService) {}

  async log(input: AuditEntryInput): Promise<void> {
    await this.drizzle.db.insert(auditLogs).values({
      actorId: input.actorId ?? null,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      beforeData: (input.beforeData as Record<string, unknown> | undefined) ?? null,
      afterData: (input.afterData as Record<string, unknown> | undefined) ?? null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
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

    const conditions: SQL[] = [];
    if (params.entityType?.trim()) {
      conditions.push(eq(auditLogs.entityType, params.entityType.trim()));
    }
    if (params.actorEmail?.trim()) {
      conditions.push(ilike(auditLogs.actorEmail, `%${params.actorEmail.trim()}%`));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db
        .select()
        .from(auditLogs)
        .where(whereClause)
        .orderBy(desc(auditLogs.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
      this.drizzle.db.select({ cnt: count() }).from(auditLogs).where(whereClause),
    ]);

    const total = Number(totalRows[0]?.cnt ?? 0);
    return {
      items,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findLoginAudits(params: { page?: number; limit?: number; portal?: string }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));

    const whereClause = params.portal?.trim()
      ? eq(loginAudits.portal, params.portal.trim())
      : undefined;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db
        .select()
        .from(loginAudits)
        .where(whereClause)
        .orderBy(desc(loginAudits.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
      this.drizzle.db.select({ cnt: count() }).from(loginAudits).where(whereClause),
    ]);

    const total = Number(totalRows[0]?.cnt ?? 0);
    return {
      items,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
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
