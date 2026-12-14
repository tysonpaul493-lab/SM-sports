import { PERMISSION_SLUGS, ROLE_SLUGS } from '@sm-sports/shared';
import { eq, inArray } from 'drizzle-orm';
import type { DrizzleDb } from './client';
import { permissions, rolePermissions, roles, storeSettings } from './schema/index';

export const SYSTEM_ROLE_DEFINITIONS: Array<{
  slug: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}> = [
  {
    slug: ROLE_SLUGS.SUPER_ADMIN,
    name: 'Super Admin',
    description: 'Full unrestricted administrative access across all modules and RBAC.',
    isSystem: true,
    permissions: Object.values(PERMISSION_SLUGS),
  },
  {
    slug: ROLE_SLUGS.ADMIN,
    name: 'Admin',
    description: 'Full store operational access excluding super-admin ownership transfer.',
    isSystem: true,
    permissions: Object.values(PERMISSION_SLUGS).filter(
      (p) => p !== PERMISSION_SLUGS.ROLES_MANAGE,
    ),
  },
  {
    slug: ROLE_SLUGS.PRODUCT_MANAGER,
    name: 'Product Manager',
    description: 'Manage products, categories, brands, images, and reviews.',
    isSystem: true,
    permissions: [
      PERMISSION_SLUGS.PRODUCTS_READ,
      PERMISSION_SLUGS.PRODUCTS_WRITE,
      PERMISSION_SLUGS.PRODUCTS_DELETE,
      PERMISSION_SLUGS.CATEGORIES_WRITE,
      PERMISSION_SLUGS.BRANDS_WRITE,
      PERMISSION_SLUGS.REVIEWS_MODERATE,
    ],
  },
  {
    slug: ROLE_SLUGS.INVENTORY_MANAGER,
    name: 'Inventory Manager',
    description: 'Manage warehouse inventory, stock movements, suppliers, and purchase orders.',
    isSystem: true,
    permissions: [
      PERMISSION_SLUGS.PRODUCTS_READ,
      PERMISSION_SLUGS.INVENTORY_READ,
      PERMISSION_SLUGS.INVENTORY_WRITE,
      PERMISSION_SLUGS.SUPPLIERS_WRITE,
    ],
  },
  {
    slug: ROLE_SLUGS.ORDER_MANAGER,
    name: 'Order Manager',
    description: 'Process orders, dispatch shipments, and manage return approvals.',
    isSystem: true,
    permissions: [
      PERMISSION_SLUGS.ORDERS_READ,
      PERMISSION_SLUGS.ORDERS_WRITE,
      PERMISSION_SLUGS.ORDERS_CANCEL,
      PERMISSION_SLUGS.RETURNS_WRITE,
      PERMISSION_SLUGS.CUSTOMERS_READ,
    ],
  },
  {
    slug: ROLE_SLUGS.ACCOUNTANT,
    name: 'Accountant',
    description: 'View analytics, export GST/sales financial reports, and process refunds.',
    isSystem: true,
    permissions: [
      PERMISSION_SLUGS.ORDERS_READ,
      PERMISSION_SLUGS.REFUNDS_PROCESS,
      PERMISSION_SLUGS.ANALYTICS_READ,
      PERMISSION_SLUGS.REPORTS_EXPORT,
    ],
  },
  {
    slug: ROLE_SLUGS.CUSTOMER_SUPPORT,
    name: 'Customer Support',
    description: 'Handle support tickets, review moderation, and return requests.',
    isSystem: true,
    permissions: [
      PERMISSION_SLUGS.ORDERS_READ,
      PERMISSION_SLUGS.CUSTOMERS_READ,
      PERMISSION_SLUGS.RETURNS_WRITE,
      PERMISSION_SLUGS.SUPPORT_WRITE,
      PERMISSION_SLUGS.REVIEWS_MODERATE,
    ],
  },
  {
    slug: ROLE_SLUGS.MARKETING_MANAGER,
    name: 'Marketing Manager',
    description: 'Manage coupons, homepage banners, sports journal articles, and newsletters.',
    isSystem: true,
    permissions: [
      PERMISSION_SLUGS.PRODUCTS_READ,
      PERMISSION_SLUGS.COUPONS_WRITE,
      PERMISSION_SLUGS.MARKETING_WRITE,
      PERMISSION_SLUGS.REVIEWS_MODERATE,
    ],
  },
  {
    slug: ROLE_SLUGS.CUSTOMER,
    name: 'Customer',
    description: 'Standard storefront shopper account.',
    isSystem: true,
    permissions: [],
  },
];

export async function ensureRbacAndSettings(db: DrizzleDb): Promise<Map<string, string>> {
  const permSlugs = Object.values(PERMISSION_SLUGS);
  const permMap = new Map<string, string>();

  for (const slug of permSlugs) {
    const [resource = 'general', action = 'read'] = slug.split(':');
    const existing = await db.query.permissions.findFirst({
      where: eq(permissions.slug, slug),
    });
    if (existing) {
      permMap.set(slug, existing.id);
    } else {
      const [inserted] = await db
        .insert(permissions)
        .values({
          resource,
          action,
          slug,
          description: `${action} access for ${resource}`,
        })
        .returning({ id: permissions.id });
      if (inserted) permMap.set(slug, inserted.id);
    }
  }

  const roleMap = new Map<string, string>();
  for (const def of SYSTEM_ROLE_DEFINITIONS) {
    let roleRow = await db.query.roles.findFirst({
      where: eq(roles.slug, def.slug),
    });
    if (!roleRow) {
      const [inserted] = await db
        .insert(roles)
        .values({
          name: def.name,
          slug: def.slug,
          description: def.description,
          isSystem: def.isSystem,
        })
        .returning();
      roleRow = inserted;
    }
    if (!roleRow) continue;
    roleMap.set(def.slug, roleRow.id);

    const existingLinks = await db
      .select({ permissionId: rolePermissions.permissionId })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, roleRow.id));
    const existingPermIds = new Set(existingLinks.map((l) => l.permissionId));
    const desiredIds = def.permissions
      .map((s) => permMap.get(s))
      .filter((id): id is string => Boolean(id));

    const missing = desiredIds.filter((pid) => !existingPermIds.has(pid));
    if (missing.length > 0) {
      await db
        .insert(rolePermissions)
        .values(missing.map((permissionId) => ({ roleId: roleRow!.id, permissionId })))
        .onConflictDoNothing();
    }
  }

  const existingSettings = await db.query.storeSettings.findFirst({
    where: eq(storeSettings.id, 'default'),
  });
  if (!existingSettings) {
    await db
      .insert(storeSettings)
      .values({
        id: 'default',
        storeName: 'SM Sports',
        legalName: 'SM Sports Retail Pvt. Ltd.',
      })
      .onConflictDoNothing();
  }

  // Ensure SUPER_ADMIN always carries all permissions even after future additions
  const superAdminRoleId = roleMap.get(ROLE_SLUGS.SUPER_ADMIN);
  if (superAdminRoleId) {
    const allPermRows = await db
      .select({ id: permissions.id })
      .from(permissions)
      .where(inArray(permissions.slug, permSlugs));
    if (allPermRows.length > 0) {
      await db
        .insert(rolePermissions)
        .values(allPermRows.map((p) => ({ roleId: superAdminRoleId, permissionId: p.id })))
        .onConflictDoNothing();
    }
  }

  return roleMap;
}
