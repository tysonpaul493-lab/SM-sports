import { Global, Injectable, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import {
  closePool,
  getDb,
  getPool,
  type DrizzleDb,
  type Pool,
} from '@sm-sports/database';

@Injectable()
export class DrizzleService implements OnModuleInit, OnModuleDestroy {
  readonly pool: Pool = getPool();
  readonly db: DrizzleDb = getDb();

  async onModuleInit(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async onModuleDestroy(): Promise<void> {
    await closePool();
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}

@Global()
@Module({
  providers: [DrizzleService],
  exports: [DrizzleService],
})
export class DrizzleModule {}
