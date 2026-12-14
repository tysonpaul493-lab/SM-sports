import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { closePool, createPool } from './client';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

async function verifySchema(): Promise<void> {
  const pool = createPool();
  try {
    const tablesRes = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
    );
    const domainTables = tablesRes.rows
      .map((r) => r.table_name)
      .filter((name) => !name.startsWith('__drizzle_migrations'));

    const enumsRes = await pool.query<{ enum_name: string }>(
      `SELECT DISTINCT t.typname AS enum_name
       FROM pg_type t
       JOIN pg_enum e ON t.oid = e.enumtypid
       JOIN pg_namespace n ON n.oid = t.typnamespace
       WHERE n.nspname = 'public'
       ORDER BY enum_name`,
    );

    const fkRes = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM information_schema.table_constraints
       WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY'`,
    );

    const idxRes = await pool.query<{ indexname: string }>(
      `SELECT indexname
       FROM pg_indexes
       WHERE schemaname = 'public'
       ORDER BY indexname`,
    );

    const ftsIndexes = idxRes.rows
      .map((r) => r.indexname)
      .filter((n) => n.toLowerCase().includes('fts'));

    console.log(`[db:verify] Tables found: ${domainTables.length}`);
    console.log(`[db:verify] Enums found: ${enumsRes.rows.length}`);
    console.log(`[db:verify] Foreign keys found: ${fkRes.rows[0]?.cnt ?? '0'}`);
    console.log(`[db:verify] Total indexes found: ${idxRes.rows.length} (FTS: ${ftsIndexes.join(', ') || 'none'})`);

    if (domainTables.length !== 42) {
      throw new Error(`Expected 42 domain tables, found ${domainTables.length}: ${domainTables.join(', ')}`);
    }
    if (enumsRes.rows.length !== 17) {
      throw new Error(`Expected 17 enums, found ${enumsRes.rows.length}`);
    }
    if (ftsIndexes.length === 0) {
      throw new Error('Expected PostgreSQL FTS GIN index on catalog tables, found none.');
    }

    const sampleCounts = await pool.query<{ tbl: string; rows: string }>(
      `SELECT 'Role' AS tbl, COUNT(*)::text AS rows FROM "Role"
       UNION ALL SELECT 'Permission', COUNT(*)::text FROM "Permission"
       UNION ALL SELECT 'Category', COUNT(*)::text FROM "Category"
       UNION ALL SELECT 'Brand', COUNT(*)::text FROM "Brand"
       UNION ALL SELECT 'Product', COUNT(*)::text FROM "Product"
       UNION ALL SELECT 'ProductVariant', COUNT(*)::text FROM "ProductVariant"
       UNION ALL SELECT 'Inventory', COUNT(*)::text FROM "Inventory"
       UNION ALL SELECT 'Banner', COUNT(*)::text FROM "Banner"
       UNION ALL SELECT 'StoreSettings', COUNT(*)::text FROM "StoreSettings"`,
    );
    console.table(sampleCounts.rows);
    console.log('[db:verify] Schema & integrity check passed.');
  } finally {
    await pool.end();
    await closePool();
  }
}

verifySchema().catch((err) => {
  console.error('[db:verify] Verification failed:', err);
  process.exit(1);
});
