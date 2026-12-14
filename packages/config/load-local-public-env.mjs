import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Loads non-secret NEXT_PUBLIC_* variables from the monorepo root .env when running
 * outside Vercel so local builds and production `next start` work without duplicating .env files.
 */
export function loadLocalPublicEnv(monorepoRoot) {
  if (process.env.VERCEL === '1' || Boolean(process.env.VERCEL)) {
    return {};
  }
  const loaded = {};
  const rootEnvPath = path.join(monorepoRoot, '.env');
  if (existsSync(rootEnvPath)) {
    for (const rawLine of readFileSync(rootEnvPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      if (!key.startsWith('NEXT_PUBLIC_')) continue;
      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key] && value.length > 0) {
        process.env[key] = value;
      }
      const effective = process.env[key];
      if (effective && effective.length > 0) {
        loaded[key] = effective;
      }
    }
  }
  return loaded;
}
