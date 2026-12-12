import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { BullModule, InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job, Queue } from 'bullmq';
import { Resend } from 'resend';
import { PrismaService } from '../prisma/prisma.module';
import { SearchService } from '../search/search.module';

export const QUEUES = {
  NOTIFICATIONS: 'notifications',
  SEARCH_SYNC: 'search-sync',
} as const;

export interface EmailJobData {
  kind: 'EMAIL' | 'WHATSAPP' | 'SMS';
  to: string;
  subject: string;
  html: string;
  text: string;
  notificationId?: string;
}

@Processor(QUEUES.NOTIFICATIONS)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);
  private readonly resend: Resend | null;

  constructor(private readonly prisma: PrismaService) {
    super();
    this.resend = process.env.RESEND_API_KEY
      ? new Resend(process.env.RESEND_API_KEY)
      : null;
  }

  async process(job: Job<EmailJobData>): Promise<void> {
    const data = job.data;
    try {
      if (data.kind === 'EMAIL' && this.resend) {
        await this.resend.emails.send({
          from: process.env.EMAIL_FROM ?? 'SM Sports <orders@smsports.in>',
          to: data.to,
          subject: data.subject,
          html: data.html,
        });
      } else if (
        data.kind === 'WHATSAPP' &&
        process.env.WHATSAPP_API_TOKEN &&
        process.env.WHATSAPP_PHONE_NUMBER_ID
      ) {
        await fetch(
          `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: data.to,
              type: 'text',
              text: { body: data.text },
            }),
          },
        );
      } else {
        this.logger.log(
          `[Queued ${data.kind} dispatch] to=${data.to} subject="${data.subject}"`,
        );
      }

      if (data.notificationId) {
        await this.prisma.notification.update({
          where: { id: data.notificationId },
          data: { status: 'SENT', sentAt: new Date() },
        });
      }
    } catch (err) {
      this.logger.error(`Notification job failed: ${(err as Error).message}`);
      if (data.notificationId) {
        await this.prisma.notification.update({
          where: { id: data.notificationId },
          data: { status: 'FAILED' },
        });
      }
    }
  }
}

@Processor(QUEUES.SEARCH_SYNC)
export class SearchSyncProcessor extends WorkerHost {
  constructor(private readonly searchService: SearchService) {
    super();
  }

  async process(job: Job<{ productId?: string; fullReindex?: boolean }>): Promise<void> {
    if (job.data.fullReindex) {
      await this.searchService.reindexAllProducts();
    } else if (job.data.productId) {
      await this.searchService.syncProduct(job.data.productId);
    }
  }
}

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);

  constructor(
    @InjectQueue(QUEUES.NOTIFICATIONS) private readonly notificationsQueue: Queue,
    @InjectQueue(QUEUES.SEARCH_SYNC) private readonly searchQueue: Queue,
  ) {}

  async enqueueNotification(payload: EmailJobData): Promise<void> {
    try {
      await this.notificationsQueue.add('dispatch', payload, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 100,
      });
    } catch (err) {
      this.logger.warn(`Queue fallback for notification: ${(err as Error).message}`);
    }
  }

  async enqueueProductSync(productId: string): Promise<void> {
    try {
      await this.searchQueue.add(
        'sync-product',
        { productId },
        { removeOnComplete: 50 },
      );
    } catch (err) {
      this.logger.warn(`Queue fallback for search sync: ${(err as Error).message}`);
    }
  }
}

function parseRedisConnection() {
  const raw = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const parsed = new URL(raw);
  return {
    host: parsed.hostname || 'localhost',
    port: Number(parsed.port || 6379),
    password: parsed.password || undefined,
    maxRetriesPerRequest: null,
  };
}

@Global()
@Module({
  imports: [
    BullModule.forRoot({
      connection: parseRedisConnection(),
    }),
    BullModule.registerQueue(
      { name: QUEUES.NOTIFICATIONS },
      { name: QUEUES.SEARCH_SYNC },
    ),
  ],
  providers: [QueueService, NotificationsProcessor, SearchSyncProcessor],
  exports: [QueueService, BullModule],
})
export class QueueModule {}
