import crypto from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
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
  articles,
  asc,
  banners,
  desc,
  eq,
  storeSettings,
  supportTickets,
  testimonials,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { getIntegrationReadiness } from '../../common/env.config';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';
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
  @Min(0)
  freeShippingThresholdPaise?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  flatShippingPaise?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  defaultGstRateBps?: number;

  @IsOptional()
  @IsString()
  invoicePrefix?: string;

  @IsOptional()
  @IsString()
  orderPrefix?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  returnWindowDays?: number;

  @IsOptional()
  @IsBoolean()
  razorpayEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  codEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  codMaxOrderPaise?: number;

  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  smsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  maintenanceMode?: boolean;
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
  @IsString()
  mobileImageUrl?: string;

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
  @Min(1)
  readMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

class UpsertTestimonialDto {
  @IsString()
  authorName!: string;

  @IsString()
  authorRole!: string;

  @IsString()
  sport!: string;

  @IsString()
  quote!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class CreateSupportTicketDto {
  @IsOptional()
  @IsString()
  orderId?: string;

  @IsString()
  subject!: string;

  @IsString()
  category!: string;

  @IsOptional()
  @IsEnum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'])
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

  @IsString()
  message!: string;
}

class ReplyTicketDto {
  @IsOptional()
  @IsEnum(['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'])
  status?: 'OPEN' | 'IN_PROGRESS' | 'WAITING_CUSTOMER' | 'RESOLVED' | 'CLOSED';

  @IsOptional()
  @IsString()
  reply?: string;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly auditService: AuditService,
    private readonly emailDispatcher: EmailDispatcherService,
  ) {}

  async getPublicHomepageBundle() {
    const [activeBanners, publishedArticles, activeTestimonials, settingsRow] = await Promise.all([
      this.drizzle.db
        .select()
        .from(banners)
        .where(eq(banners.isActive, true))
        .orderBy(asc(banners.placement), asc(banners.sortOrder)),
      this.drizzle.db
        .select()
        .from(articles)
        .where(eq(articles.isPublished, true))
        .orderBy(desc(articles.publishedAt))
        .limit(6),
      this.drizzle.db
        .select()
        .from(testimonials)
        .where(eq(testimonials.isActive, true))
        .orderBy(asc(testimonials.sortOrder)),
      this.drizzle.db.query.storeSettings.findFirst({
        where: eq(storeSettings.id, 'default'),
        columns: {
          storeName: true,
          supportEmail: true,
          supportPhone: true,
          addressLine1: true,
          city: true,
          state: true,
          freeShippingThresholdPaise: true,
          flatShippingPaise: true,
          returnWindowDays: true,
          razorpayEnabled: true,
          codEnabled: true,
          codMaxOrderPaise: true,
          maintenanceMode: true,
        },
      }),
    ]);

    return {
      banners: activeBanners,
      articles: publishedArticles,
      testimonials: activeTestimonials,
      settings: settingsRow ?? null,
    };
  }

  listPublicArticles() {
    return this.drizzle.db
      .select()
      .from(articles)
      .where(eq(articles.isPublished, true))
      .orderBy(desc(articles.publishedAt));
  }

  async getArticleBySlug(slug: string) {
    const article = await this.drizzle.db.query.articles.findFirst({
      where: eq(articles.slug, slug),
    });
    if (!article || !article.isPublished) {
      throw new NotFoundException('Article not found');
    }
    return article;
  }

  async getSettingsAdmin() {
    let settings = await this.drizzle.db.query.storeSettings.findFirst({
      where: eq(storeSettings.id, 'default'),
    });
    if (!settings) {
      const [created] = await this.drizzle.db
        .insert(storeSettings)
        .values({ id: 'default' })
        .onConflictDoNothing()
        .returning();
      settings = created ?? (await this.drizzle.db.query.storeSettings.findFirst({
        where: eq(storeSettings.id, 'default'),
      }));
    }
    return {
      ...settings!,
      integrations: getIntegrationReadiness(),
    };
  }

  async updateSettingsAdmin(dto: UpdateStoreSettingsDto, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.storeSettings.findFirst({
      where: eq(storeSettings.id, 'default'),
    });

    if (!existing) {
      await this.drizzle.db
        .insert(storeSettings)
        .values({ id: 'default', ...dto })
        .onConflictDoNothing();
    } else {
      await this.drizzle.db
        .update(storeSettings)
        .set(dto)
        .where(eq(storeSettings.id, 'default'));
    }

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_STORE_SETTINGS',
      entityType: 'StoreSettings',
      entityId: 'default',
      beforeData: existing,
      afterData: dto,
    });

    return this.getSettingsAdmin();
  }

  listBannersAdmin() {
    return this.drizzle.db
      .select()
      .from(banners)
      .orderBy(asc(banners.placement), asc(banners.sortOrder));
  }

  async createBanner(dto: UpsertBannerDto, actor: AuthUserSummary) {
    const [b] = await this.drizzle.db
      .insert(banners)
      .values({
        title: dto.title.trim(),
        subtitle: dto.subtitle ?? null,
        badgeText: dto.badgeText ?? null,
        ctaText: dto.ctaText ?? null,
        ctaLink: dto.ctaLink ?? null,
        imageUrl: dto.imageUrl.trim(),
        mobileImageUrl: dto.mobileImageUrl ?? null,
        placement: dto.placement ?? 'HERO_SLIDER',
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      })
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_BANNER',
      entityType: 'Banner',
      entityId: b!.id,
      afterData: b,
    });
    return b;
  }

  async updateBanner(id: string, dto: Partial<UpsertBannerDto>, actor: AuthUserSummary) {
    const [b] = await this.drizzle.db
      .update(banners)
      .set(dto)
      .where(eq(banners.id, id))
      .returning();
    if (!b) throw new NotFoundException('Banner not found');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_BANNER',
      entityType: 'Banner',
      entityId: id,
      afterData: dto,
    });
    return b;
  }

  async deleteBanner(id: string, actor: AuthUserSummary) {
    const [deleted] = await this.drizzle.db
      .delete(banners)
      .where(eq(banners.id, id))
      .returning();
    if (!deleted) throw new NotFoundException('Banner not found');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_BANNER',
      entityType: 'Banner',
      entityId: id,
    });
    return { deleted: true };
  }

  listArticlesAdmin() {
    return this.drizzle.db.select().from(articles).orderBy(desc(articles.createdAt));
  }

  async createArticle(dto: UpsertArticleDto, actor: AuthUserSummary) {
    const existing = await this.drizzle.db.query.articles.findFirst({
      where: eq(articles.slug, dto.slug.trim()),
    });
    if (existing) throw new ConflictException(`Article slug "${dto.slug}" already exists`);

    const [a] = await this.drizzle.db
      .insert(articles)
      .values({
        title: dto.title.trim(),
        slug: dto.slug.trim(),
        excerpt: dto.excerpt.trim(),
        content: dto.content.trim(),
        coverImage: dto.coverImage.trim(),
        categoryTag: dto.categoryTag.trim(),
        authorName: dto.authorName.trim(),
        readMinutes: dto.readMinutes ?? 5,
        isPublished: dto.isPublished ?? true,
      })
      .returning();

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_ARTICLE',
      entityType: 'Article',
      entityId: a!.id,
    });
    return a;
  }

  async updateArticle(id: string, dto: Partial<UpsertArticleDto>, actor: AuthUserSummary) {
    const [a] = await this.drizzle.db
      .update(articles)
      .set(dto)
      .where(eq(articles.id, id))
      .returning();
    if (!a) throw new NotFoundException('Article not found');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_ARTICLE',
      entityType: 'Article',
      entityId: id,
      afterData: dto,
    });
    return a;
  }

  async deleteArticle(id: string, actor: AuthUserSummary) {
    const [deleted] = await this.drizzle.db
      .delete(articles)
      .where(eq(articles.id, id))
      .returning();
    if (!deleted) throw new NotFoundException('Article not found');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_ARTICLE',
      entityType: 'Article',
      entityId: id,
    });
    return { deleted: true };
  }

  listTestimonialsAdmin() {
    return this.drizzle.db.select().from(testimonials).orderBy(asc(testimonials.sortOrder));
  }

  async createTestimonial(dto: UpsertTestimonialDto, actor: AuthUserSummary) {
    const [created] = await this.drizzle.db
      .insert(testimonials)
      .values({
        authorName: dto.authorName.trim(),
        authorRole: dto.authorRole.trim(),
        sport: dto.sport.trim(),
        quote: dto.quote.trim(),
        rating: dto.rating ?? 5,
        avatarUrl: dto.avatarUrl?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      })
      .returning();
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'CREATE_TESTIMONIAL',
      entityType: 'Testimonial',
      entityId: created!.id,
    });
    return created;
  }

  async updateTestimonial(
    id: string,
    dto: Partial<UpsertTestimonialDto>,
    actor: AuthUserSummary,
  ) {
    const [updated] = await this.drizzle.db
      .update(testimonials)
      .set(dto)
      .where(eq(testimonials.id, id))
      .returning();
    if (!updated) throw new NotFoundException('Testimonial not found');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_TESTIMONIAL',
      entityType: 'Testimonial',
      entityId: id,
    });
    return updated;
  }

  async deleteTestimonial(id: string, actor: AuthUserSummary) {
    const [deleted] = await this.drizzle.db
      .delete(testimonials)
      .where(eq(testimonials.id, id))
      .returning();
    if (!deleted) throw new NotFoundException('Testimonial not found');
    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'DELETE_TESTIMONIAL',
      entityType: 'Testimonial',
      entityId: id,
    });
    return { deleted: true };
  }

  listMyTickets(userId: string) {
    return this.drizzle.db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, userId))
      .orderBy(desc(supportTickets.createdAt));
  }

  async createTicket(user: AuthUserSummary, dto: CreateSupportTicketDto) {
    const ticketNumber = `TKT-${new Date().getFullYear()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const [created] = await this.drizzle.db
      .insert(supportTickets)
      .values({
        ticketNumber,
        userId: user.id,
        orderId: dto.orderId ?? null,
        subject: dto.subject.trim(),
        category: dto.category.trim(),
        priority: dto.priority ?? 'MEDIUM',
        status: 'OPEN',
        messages: [
          {
            sender: `${user.firstName} ${user.lastName}`,
            senderRole: 'CUSTOMER',
            text: dto.message.trim(),
            at: new Date().toISOString(),
          },
        ],
      })
      .returning();
    return created;
  }

  listTicketsAdmin() {
    return this.drizzle.db.query.supportTickets.findMany({
      orderBy: (t) => [desc(t.createdAt)],
      with: {
        user: { columns: { email: true, firstName: true, lastName: true } },
      },
    });
  }

  async replyTicketAdmin(ticketId: string, body: ReplyTicketDto, actor: AuthUserSummary) {
    const ticket = await this.drizzle.db.query.supportTickets.findFirst({
      where: eq(supportTickets.id, ticketId),
      with: { user: { columns: { email: true, firstName: true } } },
    });
    if (!ticket) throw new NotFoundException('Support ticket not found');

    const msgs = Array.isArray(ticket.messages) ? [...ticket.messages] : [];
    if (body.reply?.trim()) {
      msgs.push({
        sender: `${actor.firstName} ${actor.lastName}`,
        senderRole: 'ADMIN',
        text: body.reply.trim(),
        at: new Date().toISOString(),
      });
    }

    const [updated] = await this.drizzle.db
      .update(supportTickets)
      .set({
        status: body.status ?? (body.reply?.trim() ? 'WAITING_CUSTOMER' : ticket.status),
        assignedToId: actor.id,
        messages: msgs,
      })
      .where(eq(supportTickets.id, ticketId))
      .returning();

    if (body.reply?.trim()) {
      await this.emailDispatcher.sendEmail({
        userId: ticket.userId,
        to: ticket.user.email,
        type: 'SUPPORT_TICKET_REPLY',
        subject: `Reply to Support Ticket ${ticket.ticketNumber} — ${ticket.subject}`,
        text: body.reply.trim(),
        html: `<p>Hi ${ticket.user.firstName},</p><p>${body.reply.trim()}</p><p>Ticket: <strong>${ticket.ticketNumber}</strong></p>`,
      });
    }

    await this.auditService.log({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UPDATE_SUPPORT_TICKET',
      entityType: 'SupportTicket',
      entityId: ticketId,
      afterData: { status: updated!.status },
    });

    return updated;
  }
}

@ApiTags('CMS, Settings & Support')
@Controller()
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Public()
  @Get('cms/homepage')
  getPublicHomepage() {
    return this.settingsService.getPublicHomepageBundle();
  }

  @Public()
  @Get('cms/articles')
  listPublicArticles() {
    return this.settingsService.listPublicArticles();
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
  createBanner(@Body() dto: UpsertBannerDto, @CurrentUser() actor: AuthUserSummary) {
    return this.settingsService.createBanner(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Patch('admin/cms/banners/:id')
  updateBanner(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertBannerDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.settingsService.updateBanner(id, dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Delete('admin/cms/banners/:id')
  deleteBanner(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.settingsService.deleteBanner(id, actor);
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
  createArticle(@Body() dto: UpsertArticleDto, @CurrentUser() actor: AuthUserSummary) {
    return this.settingsService.createArticle(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Patch('admin/cms/articles/:id')
  updateArticle(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertArticleDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.settingsService.updateArticle(id, dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Delete('admin/cms/articles/:id')
  deleteArticle(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.settingsService.deleteArticle(id, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Get('admin/cms/testimonials')
  listTestimonialsAdmin() {
    return this.settingsService.listTestimonialsAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Post('admin/cms/testimonials')
  createTestimonial(@Body() dto: UpsertTestimonialDto, @CurrentUser() actor: AuthUserSummary) {
    return this.settingsService.createTestimonial(dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Patch('admin/cms/testimonials/:id')
  updateTestimonial(
    @Param('id') id: string,
    @Body() dto: Partial<UpsertTestimonialDto>,
    @CurrentUser() actor: AuthUserSummary,
  ) {
    return this.settingsService.updateTestimonial(id, dto, actor);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Delete('admin/cms/testimonials/:id')
  deleteTestimonial(@Param('id') id: string, @CurrentUser() actor: AuthUserSummary) {
    return this.settingsService.deleteTestimonial(id, actor);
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
    @Body() body: ReplyTicketDto,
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
