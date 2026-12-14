import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { closePool, createDrizzleClient, createPool } from './client';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

async function runMigrations(): Promise<void> {
  const pool = createPool();
  const db = createDrizzleClient(pool);
  const migrationsFolder = resolve(__dirname, '../drizzle');

  try {
    console.log(`[db:migrate] Applying SQL migrations from ${migrationsFolder}...`);
    await migrate(db, { migrationsFolder });
    console.log('[db:migrate] Migrations applied successfully.');
  } finally {
    await pool.end();
    await closePool();
  }
}

runMigrations().catch((err) => {
  console.error('[db:migrate] Migration failed:', err);
  process.exit(1);
});
