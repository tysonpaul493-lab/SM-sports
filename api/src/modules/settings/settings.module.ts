import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString } from 'class-validator';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { RedisService } from '../../infra/redis/redis.module';
import { AuditService } from '../audit/audit.module';

class UpdateStoreSettingsDto {
  @IsOptional()
  @IsString()
  storeName?: string;

  @IsOptional()
  @IsString()
  legalName?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  pan?: string;

  @IsOptional()
  @IsString()
  supportEmail?: string;

  @IsOptional()
  @IsString()
  supportPhone?: string;

  @IsOptional()
  @IsString()
  addressLine1?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  stateCode?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsInt()
  freeShippingThresholdPaise?: number;

  @IsOptional()
  @IsInt()
  flatShippingPaise?: number;

  @IsOptional()
  @IsInt()
  defaultGstRateBps?: number;

  @IsOptional()
  @IsInt()
  returnWindowDays?: number;

  @IsOptional()
  @IsBoolean()
  razorpayEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  codEnabled?: boolean;

  @IsOptional()
  @IsInt()
  codMaxOrderPaise?: number;

  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  smsEnabled?: boolean;
}

class UpsertBannerDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsOptional()
  @IsString()
  badgeText?: string;

  @IsOptional()
  @IsString()
  ctaText?: string;

  @IsOptional()
  @IsString()
  ctaLink?: string;

  @IsString()
  imageUrl!: string;

  @IsOptional()
  @IsEnum(['HERO_SLIDER', 'CAMPAIGN_TOP', 'MID_PROMO', 'CATEGORY_SPOTLIGHT'])
  placement?: 'HERO_SLIDER' | 'CAMPAIGN_TOP' | 'MID_PROMO' | 'CATEGORY_SPOTLIGHT';

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class UpsertArticleDto {
  @IsString()
  title!: string;

  @IsString()
  slug!: string;

  @IsString()
  excerpt!: string;

  @IsString()
  content!: string;

  @IsString()
  coverImage!: string;

  @IsString()
  categoryTag!: string;

  @IsString()
  authorName!: string;

  @IsOptional()
  @IsInt()
  readMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

class CreateSupportTicketDto {
  @IsOptional()
  @IsString()
  orderId?: string;

  @IsString()
  subject!: string;

  @IsString()
  category!: string;

  @IsString()
  message!: string;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly auditService: AuditService,
  ) {}

  async getPublicHomepageBundle() {
    const cacheKey = 'cms:homepage:bundle';
    const cached = await this.redis.getJson(cacheKey);
    if (cached) return cached;

    const [banners, articles, testimonials, settings] = await Promise.all([
      this.prisma.banner.findMany({
        where: { isActive: true },
        orderBy: [{ placement: 'asc' }, { sortOrder: 'asc' }],
      }),
      this.prisma.article.findMany({
        where: { isPublished: true },
        orderBy: { publishedAt: 'desc' },
        take: 6,
      }),
      this.prisma.testimonial.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.storeSettings.findUnique({
        where: { id: 'default' },
        select: {
          storeName: true,
          supportEmail: true,
          supportPhone: true,
          freeShippingThresholdPaise: true,
          flatShippingPaise: true,
          returnWindowDays: true,
          razorpayEnabled: true,
          codEnabled: true,
        },
      }),
    ]);

    const bundle = { banners, articles, testimonials, settings };
    await this.redis.setJson(cacheKey, bundle, 180);
    return bundle;
  }

  getArticleBySlug(slug: string) {
    return this.prisma.article.findUnique({ where: { slug } });
  }

  getSettingsAdmin() {
    return this.prisma.storeSettings.findUnique({ where: { id: 'default' } });
  }

  async updateSettingsAdmin(dto: UpdateStoreSettingsDto, actor: AuthUserSummary) {
    const updated = await this.prisma.storeSettings.upsert({
      where: { id: 'default' },
      update: dto,
      create: { id: 'default', ...dto },
    });
    await this.redis.del('cms:homepage:bundle');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_STORE_SETTINGS',
      entityType: 'StoreSettings',
      entityId: 'default',
      afterData: dto,
    });
    return updated;
  }

  listBannersAdmin() {
    return this.prisma.banner.findMany({ orderBy: [{ placement: 'asc' }, { sortOrder: 'asc' }] });
  }

  async createBanner(dto: UpsertBannerDto) {
    const b = await this.prisma.banner.create({ data: dto });
    await this.redis.del('cms:homepage:bundle');
    return b;
  }

  async updateBanner(id: string, dto: Partial<UpsertBannerDto>) {
    const b = await this.prisma.banner.update({ where: { id }, data: dto });
    await this.redis.del('cms:homepage:bundle');
    return b;
  }

  async deleteBanner(id: string) {
    await this.prisma.banner.delete({ where: { id } });
    await this.redis.del('cms:homepage:bundle');
    return { deleted: true };
  }

  listArticlesAdmin() {
    return this.prisma.article.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async createArticle(dto: UpsertArticleDto) {
    const a = await this.prisma.article.create({ data: dto });
    await this.redis.del('cms:homepage:bundle');
    return a;
  }

  async deleteArticle(id: string) {
    await this.prisma.article.delete({ where: { id } });
    await this.redis.del('cms:homepage:bundle');
    return { deleted: true };
  }

  listMyTickets(userId: string) {
    return this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  createTicket(user: AuthUserSummary, dto: CreateSupportTicketDto) {
    const ticketNumber = `TKT-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    return this.prisma.supportTicket.create({
      data: {
        ticketNumber,
        userId: user.id,
        orderId: dto.orderId,
        subject: dto.subject,
        category: dto.category,
        messages: [
          {
            sender: `${user.firstName} ${user.lastName}`,
            role: 'CUSTOMER',
            body: dto.message,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
  }

  listTicketsAdmin() {
    return this.prisma.supportTicket.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { email: true, firstName: true, lastName: true } } },
    });
  }

  async replyTicketAdmin(
    ticketId: string,
    body: { status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'; reply?: string },
    actor: AuthUserSummary,
  ) {
    const ticket = await this.prisma.supportTicket.findUniqueOrThrow({
      where: { id: ticketId },
    });
    const msgs = Array.isArray(ticket.messages) ? [...(ticket.messages as object[])] : [];
    if (body.reply) {
      msgs.push({
        sender: `${actor.firstName} ${actor.lastName}`,
        role: actor.role,
        body: body.reply,
        createdAt: new Date().toISOString(),
      });
    }
    return this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: body.status ?? ticket.status,
        assignedToId: actor.id,
        messages: msgs,
      },
    });
  }
}

@ApiTags('CMS, Settings & Support')
@Controller()
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Public()
  @Get('cms/homepage')
  getPublicHomepageBundle() {
    return this.settingsService.getPublicHomepageBundle();
  }

  @Public()
  @Get('cms/articles/:slug')
  getArticleBySlug(@Param('slug') slug: string) {
    return this.settingsService.getArticleBySlug(slug);
  }

  @ApiBearerAuth()
  @Get('support/tickets/my')
  listMyTickets(@CurrentUser('id') userId: string) {
    return this.settingsService.listMyTickets(userId);
  }

  @ApiBearerAuth()
  @Post('support/tickets')
  createTicket(@CurrentUser() user: AuthUserSummary, @Body() dto: CreateSupportTicketDto) {
    return this.settingsService.createTicket(user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.SETTINGS_WRITE)
  @Get('admin/settings')
  getSettingsAdmin() {
    return this.settingsService.getSettingsAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.SETTINGS_WRITE)
  @Patch('admin/settings')
  updateSettingsAdmin(
    @Body() dto: UpdateStoreSettingsDto,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.settingsService.updateSettingsAdmin(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Get('admin/cms/banners')
  listBannersAdmin() {
    return this.settingsService.listBannersAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Post('admin/cms/banners')
  createBanner(@Body() dto: UpsertBannerDto) {
    return this.settingsService.createBanner(dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Patch('admin/cms/banners/:id')
  updateBanner(@Param('id') id: string, @Body() dto: Partial<UpsertBannerDto>) {
    return this.settingsService.updateBanner(id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Delete('admin/cms/banners/:id')
  deleteBanner(@Param('id') id: string) {
    return this.settingsService.deleteBanner(id);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Get('admin/cms/articles')
  listArticlesAdmin() {
    return this.settingsService.listArticlesAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Post('admin/cms/articles')
  createArticle(@Body() dto: UpsertArticleDto) {
    return this.settingsService.createArticle(dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Delete('admin/cms/articles/:id')
  deleteArticle(@Param('id') id: string) {
    return this.settingsService.deleteArticle(id);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.SUPPORT_WRITE)
  @Get('admin/support/tickets')
  listTicketsAdmin() {
    return this.settingsService.listTicketsAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.SUPPORT_WRITE)
  @Patch('admin/support/tickets/:id')
  replyTicketAdmin(
    @Param('id') id: string,
    @Body() body: { status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'; reply?: string },
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.settingsService.replyTicketAdmin(id, body, actor);
  }
}

@Module({
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
