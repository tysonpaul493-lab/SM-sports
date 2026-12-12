import 'dotenv/config';
import path from 'node:path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { createPrismaClient } from '../src/index';
import { ROLE_SLUGS } from '@sm-sports/shared';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

async function run() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
  const firstName = process.env.ADMIN_BOOTSTRAP_FIRST_NAME?.trim() || 'Store';
  const lastName = process.env.ADMIN_BOOTSTRAP_LAST_NAME?.trim() || 'Admin';

  if (!email || !password || password.length < 10) {
    throw new Error(
      'Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD (min 10 chars) before bootstrapping Super Admin.',
    );
  }

  const prisma = createPrismaClient();
  try {
    const superAdminRole = await prisma.role.findUnique({
      where: { slug: ROLE_SLUGS.SUPER_ADMIN },
    });
    if (!superAdminRole) {
      throw new Error('Roles are not seeded yet. Run `pnpm --filter @sm-sports/database db:seed` first.');
    }

    const existingSuperAdmins = await prisma.user.count({
      where: { roleId: superAdminRole.id },
    });
    if (existingSuperAdmins > 0) {
      console.log('Super Admin already exists; skipping one-time bootstrap.');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName,
        lastName,
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        roleId: superAdminRole.id,
      },
    });
    console.log(`Bootstrapped initial Super Admin: ${email}`);
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('Admin bootstrap failed:', err.message ?? err);
  process.exit(1);
});
