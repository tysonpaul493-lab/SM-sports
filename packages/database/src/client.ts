import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema/index';

export type DatabaseSchema = typeof schema;
export type DrizzleDb = NodePgDatabase<DatabaseSchema>;

function resolveSslConfig(connectionString: string): PoolConfig['ssl'] {
  if (process.env.DB_SSL === 'true') {
    return { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' };
  }
  if (process.env.DB_SSL === 'false') {
    return false;
  }
  const lower = connectionString.toLowerCase();
  if (lower.includes('sslmode=require') || lower.includes('neon.tech') || lower.includes('supabase.co')) {
    return { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' };
  }
  return undefined;
}

export function createPool(connectionString = process.env.DATABASE_URL): Pool {
  if (!connectionString || connectionString.trim().length === 0) {
    throw new Error('DATABASE_URL environment variable is required for PostgreSQL connections.');
  }
  const max = Number(process.env.DB_POOL_MAX ?? 15);
  return new Pool({
    connectionString,
    max: Number.isFinite(max) && max > 0 ? max : 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: resolveSslConfig(connectionString),
  });
}

export function createDrizzleClient(pool: Pool): DrizzleDb {
  return drizzle(pool, { schema });
}

declare global {
  // eslint-disable-next-line no-var
  var __smSportsPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __smSportsDb: DrizzleDb | undefined;
}

export function getPool(): Pool {
  if (!globalThis.__smSportsPool) {
    globalThis.__smSportsPool = createPool();
  }
  return globalThis.__smSportsPool;
}

export function getDb(): DrizzleDb {
  if (!globalThis.__smSportsDb) {
    globalThis.__smSportsDb = createDrizzleClient(getPool());
  }
  return globalThis.__smSportsDb;
}

export async function closePool(): Promise<void> {
  if (globalThis.__smSportsPool) {
    await globalThis.__smSportsPool.end();
    globalThis.__smSportsPool = undefined;
    globalThis.__smSportsDb = undefined;
  }
}
