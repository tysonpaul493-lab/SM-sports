import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { notifications, type notificationChannelEnum } from '@sm-sports/database';
import { Resend } from 'resend';
import { DrizzleService } from '../drizzle/drizzle.module';

export interface SendEmailInput {
  userId?: string | null;
  to: string;
  subject: string;
  text: string;
  html: string;
  type: string;
  title?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class EmailDispatcherService {
  private readonly logger = new Logger(EmailDispatcherService.name);
  private readonly resend: Resend | null;

  constructor(private readonly drizzle: DrizzleService) {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    this.resend = apiKey ? new Resend(apiKey) : null;
  }

  isConfigured(): boolean {
    return this.resend !== null;
  }

  async sendEmail(input: SendEmailInput): Promise<{ sent: boolean; reason?: string }> {
    const from =
      (process.env.EMAIL_FROM ?? process.env.RESEND_FROM_EMAIL)?.trim() ||
      'SM Sports <orders@smsports.in>';
    let sent = false;
    let failureReason: string | undefined;

    if (!this.resend) {
      failureReason = 'RESEND_API_KEY is not configured';
      this.logger.warn(
        `Email "${input.type}" to ${input.to} recorded without delivery: ${failureReason}`,
      );
    } else {
      try {
        const result = await this.resend.emails.send({
          from,
          to: input.to,
          subject: input.subject,
          text: input.text,
          html: input.html,
        });
        if (result.error) {
          failureReason = result.error.message;
          this.logger.error(`Resend error sending "${input.type}" to ${input.to}: ${failureReason}`);
        } else {
          sent = true;
        }
      } catch (err) {
        failureReason = err instanceof Error ? err.message : 'Unknown Resend error';
        this.logger.error(`Failed sending "${input.type}" to ${input.to}: ${failureReason}`);
      }
    }

    await this.drizzle.db.insert(notifications).values({
      userId: input.userId ?? null,
      channel: 'EMAIL' as (typeof notificationChannelEnum.enumValues)[number],
      type: input.type,
      title: input.title ?? input.subject,
      message: input.text,
      metadata: {
        ...(input.metadata ?? {}),
        to: input.to,
        ...(failureReason ? { deliveryError: failureReason } : {}),
      },
      isRead: false,
      status: sent ? 'SENT' : 'FAILED',
      sentAt: sent ? new Date() : null,
    });

    return { sent, reason: failureReason };
  }

  async createInAppNotification(input: {
    userId: string;
    type: string;
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.drizzle.db.insert(notifications).values({
      userId: input.userId,
      channel: 'IN_APP',
      type: input.type,
      title: input.title,
      message: input.message,
      metadata: input.metadata ?? {},
      isRead: false,
      status: 'SENT',
      sentAt: new Date(),
    });
  }
}

@Global()
@Module({
  providers: [EmailDispatcherService],
  exports: [EmailDispatcherService],
})
export class NotificationInfraModule {}
