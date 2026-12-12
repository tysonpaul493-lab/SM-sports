import {
  Body,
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
import { IsEmail, IsEnum, IsOptional, IsString } from 'class-validator';
import { PERMISSION_SLUGS } from '@sm-sports/shared';
import { CurrentUser, Public, RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';
import { QueueService } from '../../infra/queue/queue.module';

class NewsletterDto {
  @IsEmail()
  email!: string;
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
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
  ) {}

  listForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
  }

  markRead(userId: string, id: string) {
    return this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
  }

  markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  subscribeNewsletter(email: string) {
    return this.prisma.newsletterSubscriber.upsert({
      where: { email: email.trim().toLowerCase() },
      update: { isActive: true },
      create: { email: email.trim().toLowerCase() },
    });
  }

  listAdmin() {
    return this.prisma.notification.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { user: { select: { email: true, firstName: true, lastName: true } } },
    });
  }

  async sendNotificationAdmin(dto: BroadcastNotificationDto) {
    const created = await this.prisma.notification.create({
      data: {
        userId: dto.userId ?? null,
        channel: dto.channel,
        type: dto.type,
        title: dto.title,
        message: dto.message,
        status: dto.channel === 'IN_APP' ? 'SENT' : 'PENDING',
        sentAt: dto.channel === 'IN_APP' ? new Date() : null,
      },
    });

    if (dto.channel !== 'IN_APP' && dto.userId) {
      const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
      if (user) {
        await this.queueService.enqueueNotification({
          kind: dto.channel,
          to: dto.channel === 'EMAIL' ? user.email : user.phone ?? user.email,
          subject: dto.title,
          text: dto.message,
          html: `<p>${dto.message}</p>`,
          notificationId: created.id,
        });
      }
    }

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
}

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
