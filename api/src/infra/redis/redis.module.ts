import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public readonly client: Redis | null = null;
  private isReady = false;
  public readonly enabled: boolean;

  constructor() {
    const rawUrl = process.env.REDIS_URL?.trim();
    const shouldEnable =
      process.env.DISABLE_REDIS !== 'true' &&
      (Boolean(rawUrl) || process.env.NODE_ENV !== 'production');

    this.enabled = shouldEnable;
    if (!shouldEnable) {
      this.logger.log('Redis caching disabled (REDIS_URL not configured); running directly against PostgreSQL.');
      return;
    }

    const url = rawUrl || 'redis://localhost:6379';
    this.client = new Redis(url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy: (times) => Math.min(times * 300, 5000),
    });

    this.client.on('ready', () => {
      this.isReady = true;
      this.logger.log('Redis connection established');
    });

    this.client.on('error', (err) => {
      this.isReady = false;
      this.logger.warn(`Redis unavailable: ${err.message}`);
    });

    this.client.connect().catch(() => {});
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.client || !this.isReady) return null;
    try {
      const val = await this.client.get(key);
      return val ? (JSON.parse(val) as T) : null;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds = 120): Promise<void> {
    if (!this.client || !this.isReady) return;
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // Cache write failure should never break request flow
    }
  }

  async del(key: string): Promise<void> {
    if (!this.client || !this.isReady) return;
    try {
      await this.client.del(key);
    } catch {}
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (!this.client || !this.isReady) return;
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await this.client.scan(
          cursor,
          'MATCH',
          `${prefix}*`,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } while (cursor !== '0');
    } catch {}
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }

  async status(): Promise<'up' | 'down' | 'disabled'> {
    if (!this.enabled || !this.client) return 'disabled';
    return (await this.ping()) ? 'up' : 'down';
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => {});
    }
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
