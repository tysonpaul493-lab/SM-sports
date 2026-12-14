import { resolve } from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { ROLE_SLUGS } from '@sm-sports/shared';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { and, eq } from 'drizzle-orm';
import { closePool, createDrizzleClient, createPool } from './client';
import { ensureRbacAndSettings } from './rbac-seed';
import { auditLogs, users } from './schema/index';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

function validatePasswordStrength(password: string): void {
  if (password.length < 12) {
    throw new Error('Super Admin password must be at least 12 characters long.');
  }
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  if (!hasUpper || !hasLower || !hasDigit || !hasSymbol) {
    throw new Error(
      'Password must include uppercase, lowercase, numeric, and special characters.',
    );
  }
}

async function promptIfNeeded(
  initialEmail?: string,
  initialPassword?: string,
): Promise<{ email: string; password: string; firstName: string; lastName: string }> {
  let email = initialEmail?.trim().toLowerCase() ?? '';
  let password = initialPassword?.trim() ?? '';
  let firstName =
    getArg('--first-name')?.trim() || process.env.ADMIN_BOOTSTRAP_FIRST_NAME?.trim() || 'Super';
  let lastName =
    getArg('--last-name')?.trim() || process.env.ADMIN_BOOTSTRAP_LAST_NAME?.trim() || 'Admin';

  if ((!email || !password) && process.stdin.isTTY) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!email) {
        email = (await rl.question('Super Admin Email: ')).trim().toLowerCase();
      }
      if (!password) {
        password = (await rl.question('Super Admin Password (min 12 chars, mixed): ')).trim();
      }
      const fn = (await rl.question(`First Name [${firstName}]: `)).trim();
      if (fn) firstName = fn;
      const ln = (await rl.question(`Last Name [${lastName}]: `)).trim();
      if (ln) lastName = ln;
    } finally {
      rl.close();
    }
  }

  if (!email || !email.includes('@')) {
    throw new Error('Valid ADMIN_BOOTSTRAP_EMAIL / --email is required.');
  }
  if (!password) {
    throw new Error('ADMIN_BOOTSTRAP_PASSWORD / --password is required.');
  }
  validatePasswordStrength(password);

  return { email, password, firstName, lastName };
}

async function bootstrapSuperAdmin(): Promise<void> {
  const pool = createPool();
  const db = createDrizzleClient(pool);

  try {
    const roleMap = await ensureRbacAndSettings(db);
    const superAdminRoleId = roleMap.get(ROLE_SLUGS.SUPER_ADMIN);
    if (!superAdminRoleId) {
      throw new Error('SUPER_ADMIN role was not initialized.');
    }

    const forceReset = process.argv.includes('--force-reset');
    const existingSuperAdmin = await db.query.users.findFirst({
      where: and(eq(users.roleId, superAdminRoleId), eq(users.isActive, true)),
      columns: { id: true, email: true },
    });

    if (existingSuperAdmin && !forceReset) {
      console.log(
        `[bootstrap:admin] Active SUPER_ADMIN already exists (${existingSuperAdmin.email}). Skipping creation. Pass --force-reset only for deliberate credential recovery.`,
      );
      return;
    }

    const { email, password, firstName, lastName } = await promptIfNeeded(
      getArg('--email') ?? process.env.ADMIN_BOOTSTRAP_EMAIL,
      getArg('--password') ?? process.env.ADMIN_BOOTSTRAP_PASSWORD,
    );

    const passwordHash = await bcrypt.hash(password, 12);

    const resultUser = await db.transaction(async (tx) => {
      const existingByEmail = await tx.query.users.findFirst({
        where: eq(users.email, email),
      });

      let saved;
      if (existingByEmail) {
        const [updated] = await tx
          .update(users)
          .set({
            passwordHash,
            firstName,
            lastName,
            roleId: superAdminRoleId,
            isActive: true,
            isEmailVerified: true,
            emailVerifiedAt: new Date(),
          })
          .where(eq(users.id, existingByEmail.id))
          .returning({ id: users.id, email: users.email });
        saved = updated;
      } else {
        const [created] = await tx
          .insert(users)
          .values({
            email,
            passwordHash,
            firstName,
            lastName,
            roleId: superAdminRoleId,
            isActive: true,
            isEmailVerified: true,
            emailVerifiedAt: new Date(),
          })
          .returning({ id: users.id, email: users.email });
        saved = created;
      }

      if (saved) {
        await tx.insert(auditLogs).values({
          actorId: saved.id,
          actorEmail: saved.email,
          actorRole: ROLE_SLUGS.SUPER_ADMIN,
          action: forceReset ? 'SUPER_ADMIN_RESET' : 'SUPER_ADMIN_BOOTSTRAPPED',
          entityType: 'User',
          entityId: saved.id,
          afterData: { email: saved.email, role: ROLE_SLUGS.SUPER_ADMIN },
        });
      }

      return saved;
    });

    console.log(`[bootstrap:admin] Super Admin provisioned: ${resultUser?.email}`);
  } finally {
    await pool.end();
    await closePool();
  }
}

bootstrapSuperAdmin().catch((err) => {
  console.error('[bootstrap:admin] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
