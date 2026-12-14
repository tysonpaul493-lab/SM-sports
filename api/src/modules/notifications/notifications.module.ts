import {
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
  desc,
  eq,
  newsletterSubscribers,
  notifications,
  users,
} from '@sm-sports/database';
import { PERMISSION_SLUGS } from '@sm-sports/shared';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString } from 'class-validator';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';
import { EmailDispatcherService } from '../../infra/notifications/notification-infra.module';

class NewsletterDto {
  @IsEmail()
  email!: string;
}

class ToggleNewsletterDto {
  @IsBoolean()
  isActive!: boolean;
}

class BroadcastNotificationDto {
  @IsOptional()
  @IsString()
  userId?: string;

  @IsEnum(['IN_APP', 'EMAIL', 'WHATSAPP', 'SMS'])
  channel!: 'IN_APP' | 'EMAIL' | 'WHATSAPP' | 'SMS';

  @IsString()
  type!: string;

  @IsString()
  title!: string;

  @IsString()
  message!: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly emailDispatcher: EmailDispatcherService,
  ) {}

  listForUser(userId: string) {
    return this.drizzle.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(40);
  }

  async markRead(userId: string, id: string) {
    await this.drizzle.db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id));
    return { updated: true };
  }

  async markAllRead(userId: string) {
    await this.drizzle.db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, userId));
    return { updated: true };
  }

  async subscribeNewsletter(email: string) {
    const normalized = email.trim().toLowerCase();
    const [saved] = await this.drizzle.db
      .insert(newsletterSubscribers)
      .values({ email: normalized, isActive: true })
      .onConflictDoUpdate({
        target: newsletterSubscribers.email,
        set: { isActive: true },
      })
      .returning();
    return saved;
  }

  listNewsletterSubscribers() {
    return this.drizzle.db
      .select()
      .from(newsletterSubscribers)
      .orderBy(desc(newsletterSubscribers.subscribedAt));
  }

  async toggleNewsletterSubscriber(id: string, isActive: boolean) {
    const [updated] = await this.drizzle.db
      .update(newsletterSubscribers)
      .set({ isActive })
      .where(eq(newsletterSubscribers.id, id))
      .returning();
    if (!updated) throw new NotFoundException('Subscriber not found');
    return updated;
  }

  listAdmin() {
    return this.drizzle.db.query.notifications.findMany({
      orderBy: (n) => [desc(n.createdAt)],
      limit: 50,
      with: {
        user: { columns: { email: true, firstName: true, lastName: true } },
      },
    });
  }

  async sendNotificationAdmin(dto: BroadcastNotificationDto) {
    if (dto.channel === 'EMAIL' && dto.userId) {
      const user = await this.drizzle.db.query.users.findFirst({
        where: eq(users.id, dto.userId),
      });
      if (user) {
        const res = await this.emailDispatcher.sendEmail({
          userId: dto.userId,
          to: user.email,
          type: dto.type,
          title: dto.title,
          subject: dto.title,
          text: dto.message,
          html: `<p>${dto.message}</p>`,
        });
        return { delivered: res.sent, reason: res.reason };
      }
    }

    const isInApp = dto.channel === 'IN_APP';
    const [created] = await this.drizzle.db
      .insert(notifications)
      .values({
        userId: dto.userId ?? null,
        channel: dto.channel,
        type: dto.type,
        title: dto.title,
        message: dto.message,
        status: isInApp ? 'SENT' : 'FAILED',
        sentAt: isInApp ? new Date() : null,
        metadata: isInApp
          ? {}
          : { deliveryError: `${dto.channel} provider is not configured` },
      })
      .returning();

    return created;
  }
}

@ApiTags('Notifications & Newsletter')
@Controller()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Public()
  @Post('notifications/newsletter')
  subscribeNewsletter(@Body() dto: NewsletterDto) {
    return this.notificationsService.subscribeNewsletter(dto.email);
  }

  @ApiBearerAuth()
  @Get('notifications/my')
  listForUser(@CurrentUser('id') userId: string) {
    return this.notificationsService.listForUser(userId);
  }

  @ApiBearerAuth()
  @Patch('notifications/my/:id/read')
  markRead(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.notificationsService.markRead(userId, id);
  }

  @ApiBearerAuth()
  @Patch('notifications/my/read-all')
  markAllRead(@CurrentUser('id') userId: string) {
    return this.notificationsService.markAllRead(userId);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Get('admin/notifications')
  listAdmin() {
    return this.notificationsService.listAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Post('admin/notifications')
  sendNotification(@Body() dto: BroadcastNotificationDto) {
    return this.notificationsService.sendNotificationAdmin(dto);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Get('admin/newsletter')
  listNewsletterSubscribers() {
    return this.notificationsService.listNewsletterSubscribers();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN_PORTAL')
  @RequirePermissions(PERMISSION_SLUGS.MARKETING_WRITE)
  @Patch('admin/newsletter/:id')
  toggleNewsletterSubscriber(
    @Param('id') id: string,
    @Body() dto: ToggleNewsletterDto,
  ) {
    return this.notificationsService.toggleNewsletterSubscriber(id, dto.isActive);
  }
}

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
