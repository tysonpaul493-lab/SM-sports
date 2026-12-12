import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../generated/prisma';

export * from '../generated/prisma';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: pg.Pool;
};

export function createPrismaClient(connectionString?: string): PrismaClient {
  const configured = connectionString?.trim() || process.env.DATABASE_URL?.trim();
  if (!configured && process.env.NODE_ENV === 'production') {
    throw new Error('[SM Sports DB] Missing required DATABASE_URL environment variable');
  }
  const url =
    configured ??
    'postgresql://smsports:smsports_dev_pass@localhost:5432/sm_sports?schema=public';

  const pool =
    globalForPrisma.pgPool ??
    new pg.Pool({
      connectionString: url,
      max: 20,
      idleTimeoutMillis: 30000,
    });

  if (process.env.NODE_ENV !== 'production') {
    globalForPrisma.pgPool = pool;
  }

  const adapter = new PrismaPg(pool);
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
