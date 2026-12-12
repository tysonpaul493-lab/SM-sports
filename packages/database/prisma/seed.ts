import 'dotenv/config';
import path from 'node:path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {
  createPrismaClient,
  CouponType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  GatewayPaymentStatus,
  ProductStatus,
  PurchaseOrderStatus,
  ShipmentStatus,
  StockMovementType,
  BannerPlacement,
} from '../src/index';
import { PERMISSION_SLUGS, ROLE_SLUGS } from '@sm-sports/shared';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = createPrismaClient();

async function main() {
  const isDemoSeed =
    process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO_SEED === 'true';
  console.log(`Seeding SM Sports PostgreSQL database (demo=${isDemoSeed})...`);

  // 1. Store Settings (use configured env business details or neutral values in production)
  await prisma.storeSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      storeName: process.env.STORE_NAME?.trim() || 'SM Sports',
      legalName: isDemoSeed
        ? 'SM Sports Retail Pvt. Ltd.'
        : (process.env.STORE_LEGAL_NAME?.trim() ?? 'SM Sports'),
      gstin: isDemoSeed ? '27AABCS1429B1Z5' : (process.env.STORE_GSTIN?.trim() ?? ''),
      pan: isDemoSeed ? 'AABCS1429B' : (process.env.STORE_PAN?.trim() ?? ''),
      supportEmail: isDemoSeed
        ? 'support@smsports.in'
        : (process.env.STORE_SUPPORT_EMAIL?.trim() ?? ''),
      supportPhone: isDemoSeed
        ? '+91 22 4890 2211'
        : (process.env.STORE_SUPPORT_PHONE?.trim() ?? ''),
      addressLine1: isDemoSeed
        ? 'Plot 42, Sports Complex Industrial Estate, Lower Parel'
        : (process.env.STORE_ADDRESS_LINE1?.trim() ?? ''),
      city: isDemoSeed ? 'Mumbai' : (process.env.STORE_CITY?.trim() ?? ''),
      state: isDemoSeed ? 'Maharashtra' : (process.env.STORE_STATE?.trim() ?? ''),
      stateCode: isDemoSeed ? '27' : (process.env.STORE_STATE_CODE?.trim() ?? ''),
      postalCode: isDemoSeed ? '400013' : (process.env.STORE_POSTAL_CODE?.trim() ?? ''),
      freeShippingThresholdPaise: 199900,
      flatShippingPaise: 9900,
      defaultGstRateBps: 1800,
      invoicePrefix: 'SMS-INV',
      orderPrefix: 'SMS-ORD',
      returnWindowDays: 14,
      razorpayEnabled: true,
      codEnabled: true,
      codMaxOrderPaise: 1500000,
    },
  });

  // 2. Permissions & Roles
  const allPerms = Object.values(PERMISSION_SLUGS);
  const permRecords = new Map<string, string>();
  for (const slug of allPerms) {
    const [resource, action] = slug.split(':');
    const perm = await prisma.permission.upsert({
      where: { slug },
      update: {},
      create: {
        slug,
        resource: resource ?? 'general',
        action: action ?? 'read',
        description: `Permission to ${action} ${resource}`,
      },
    });
    permRecords.set(slug, perm.id);
  }

  const roleDefinitions: Array<{
    slug: string;
    name: string;
    description: string;
    permissions: string[];
  }> = [
    {
      slug: ROLE_SLUGS.SUPER_ADMIN,
      name: 'Super Admin',
      description: 'Full unrestricted platform access including RBAC and system settings',
      permissions: allPerms,
    },
    {
      slug: ROLE_SLUGS.ADMIN,
      name: 'Admin',
      description: 'Operations administrator across catalog, orders, customers, and analytics',
      permissions: allPerms.filter((p) => p !== PERMISSION_SLUGS.ROLES_MANAGE),
    },
    {
      slug: ROLE_SLUGS.PRODUCT_MANAGER,
      name: 'Product Manager',
      description: 'Manages products, categories, brands, variants, and reviews',
      permissions: [
        PERMISSION_SLUGS.PRODUCTS_READ,
        PERMISSION_SLUGS.PRODUCTS_WRITE,
        PERMISSION_SLUGS.PRODUCTS_DELETE,
        PERMISSION_SLUGS.CATEGORIES_WRITE,
        PERMISSION_SLUGS.BRANDS_WRITE,
        PERMISSION_SLUGS.REVIEWS_MODERATE,
        PERMISSION_SLUGS.ANALYTICS_READ,
      ],
    },
    {
      slug: ROLE_SLUGS.INVENTORY_MANAGER,
      name: 'Inventory Manager',
      description: 'Manages stock movements, warehouses, suppliers, and purchase orders',
      permissions: [
        PERMISSION_SLUGS.PRODUCTS_READ,
        PERMISSION_SLUGS.INVENTORY_READ,
        PERMISSION_SLUGS.INVENTORY_WRITE,
        PERMISSION_SLUGS.SUPPLIERS_WRITE,
        PERMISSION_SLUGS.REPORTS_EXPORT,
      ],
    },
    {
      slug: ROLE_SLUGS.ORDER_MANAGER,
      name: 'Order Manager',
      description: 'Manages fulfillment, shipments, cancellations, and returns',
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
      description: 'Manages revenue analytics, GST reports, payment reconciliation, and refunds',
      permissions: [
        PERMISSION_SLUGS.ORDERS_READ,
        PERMISSION_SLUGS.REFUNDS_PROCESS,
        PERMISSION_SLUGS.ANALYTICS_READ,
        PERMISSION_SLUGS.REPORTS_EXPORT,
        PERMISSION_SLUGS.AUDIT_READ,
      ],
    },
    {
      slug: ROLE_SLUGS.CUSTOMER_SUPPORT,
      name: 'Customer Support',
      description: 'Handles customer inquiries, order lookups, and return tickets',
      permissions: [
        PERMISSION_SLUGS.ORDERS_READ,
        PERMISSION_SLUGS.CUSTOMERS_READ,
        PERMISSION_SLUGS.CUSTOMERS_WRITE,
        PERMISSION_SLUGS.RETURNS_WRITE,
        PERMISSION_SLUGS.SUPPORT_WRITE,
      ],
    },
    {
      slug: ROLE_SLUGS.MARKETING_MANAGER,
      name: 'Marketing Manager',
      description: 'Manages coupons, campaign banners, CMS articles, and customer communications',
      permissions: [
        PERMISSION_SLUGS.PRODUCTS_READ,
        PERMISSION_SLUGS.COUPONS_WRITE,
        PERMISSION_SLUGS.MARKETING_WRITE,
        PERMISSION_SLUGS.ANALYTICS_READ,
      ],
    },
    {
      slug: ROLE_SLUGS.CUSTOMER,
      name: 'Customer',
      description: 'Registered storefront shopper',
      permissions: [],
    },
  ];

  const roleMap = new Map<string, string>();
  for (const r of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { slug: r.slug },
      update: { name: r.name, description: r.description, isSystem: true },
      create: {
        slug: r.slug,
        name: r.name,
        description: r.description,
        isSystem: true,
      },
    });
    roleMap.set(r.slug, role.id);

    for (const permSlug of r.permissions) {
      const permId = permRecords.get(permSlug);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
  }

  // 3. Users (demo accounts strictly disabled in NODE_ENV=production)
  let superAdmin: { id: string } | null = null;
  let customer1: { id: string } | null = null;
  let customer2: { id: string } | null = null;
  let customer3: { id: string } | null = null;
  let c1Address: {
    id: string;
    label: string;
    recipientName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    postalCode: string;
  } | null = null;
  let c2Address: typeof c1Address = null;

  if (isDemoSeed) {
    const adminPasswordHash = await bcrypt.hash('Admin@12345', 10);
    const customerPasswordHash = await bcrypt.hash('Customer@12345', 10);

    superAdmin = await prisma.user.upsert({
      where: { email: 'superadmin@smsports.in' },
      update: {},
      create: {
        email: 'superadmin@smsports.in',
        phone: '9820112233',
        passwordHash: adminPasswordHash,
        firstName: 'Vikram',
        lastName: 'Rathore',
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        roleId: roleMap.get(ROLE_SLUGS.SUPER_ADMIN)!,
      },
    });

    await prisma.user.upsert({
      where: { email: 'inventory@smsports.in' },
      update: {},
      create: {
        email: 'inventory@smsports.in',
        phone: '9820112244',
        passwordHash: adminPasswordHash,
        firstName: 'Neha',
        lastName: 'Kulkarni',
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        roleId: roleMap.get(ROLE_SLUGS.INVENTORY_MANAGER)!,
      },
    });

    await prisma.user.upsert({
      where: { email: 'orders@smsports.in' },
      update: {},
      create: {
        email: 'orders@smsports.in',
        phone: '9820112255',
        passwordHash: adminPasswordHash,
        firstName: 'Siddharth',
        lastName: 'Nair',
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        roleId: roleMap.get(ROLE_SLUGS.ORDER_MANAGER)!,
      },
    });

    customer1 = await prisma.user.upsert({
      where: { email: 'arjun.mehta@example.com' },
      update: {},
      create: {
        email: 'arjun.mehta@example.com',
        phone: '9819001122',
        passwordHash: customerPasswordHash,
        firstName: 'Arjun',
        lastName: 'Mehta',
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        roleId: roleMap.get(ROLE_SLUGS.CUSTOMER)!,
      },
    });

    customer2 = await prisma.user.upsert({
      where: { email: 'priya.sharma@example.com' },
      update: {},
      create: {
        email: 'priya.sharma@example.com',
        phone: '9900112233',
        passwordHash: customerPasswordHash,
        firstName: 'Priya',
        lastName: 'Sharma',
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        roleId: roleMap.get(ROLE_SLUGS.CUSTOMER)!,
      },
    });

    customer3 = await prisma.user.upsert({
      where: { email: 'rohan.kapoor@example.com' },
      update: {},
      create: {
        email: 'rohan.kapoor@example.com',
        phone: '9811223344',
        passwordHash: customerPasswordHash,
        firstName: 'Rohan',
        lastName: 'Kapoor',
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        roleId: roleMap.get(ROLE_SLUGS.CUSTOMER)!,
      },
    });

    const existingAddrCount = await prisma.address.count({ where: { userId: customer1.id } });
    c1Address = await prisma.address.findFirst({ where: { userId: customer1.id } });
    if (existingAddrCount === 0) {
      c1Address = await prisma.address.create({
        data: {
          userId: customer1.id,
          label: 'Home',
          recipientName: 'Arjun Mehta',
          phone: '9819001122',
          line1: '1402 Sea Breeze Towers, Worli Sea Face',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400018',
          isDefault: true,
        },
      });
    }

    c2Address = await prisma.address.findFirst({ where: { userId: customer2.id } });
    if (!c2Address) {
      c2Address = await prisma.address.create({
        data: {
          userId: customer2.id,
          label: 'Work Studio',
          recipientName: 'Priya Sharma',
          phone: '9900112233',
          line1: '88 Indiranagar 100 Feet Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          isDefault: true,
        },
      });
    }
  } else {
    const bootstrapEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
    const bootstrapPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();
    const superAdminRoleId = roleMap.get(ROLE_SLUGS.SUPER_ADMIN)!;
    superAdmin = await prisma.user.findFirst({
      where: { roleId: superAdminRoleId },
      select: { id: true },
    });
    if (!superAdmin && bootstrapEmail && bootstrapPassword && bootstrapPassword.length >= 10) {
      const hash = await bcrypt.hash(bootstrapPassword, 12);
      superAdmin = await prisma.user.create({
        data: {
          email: bootstrapEmail,
          passwordHash: hash,
          firstName: process.env.ADMIN_BOOTSTRAP_FIRST_NAME?.trim() || 'Store',
          lastName: process.env.ADMIN_BOOTSTRAP_LAST_NAME?.trim() || 'Admin',
          isEmailVerified: true,
          emailVerifiedAt: new Date(),
          roleId: superAdminRoleId,
        },
        select: { id: true },
      });
    }
  }

  // 4. All 15 Sports Categories + Subcategories (verified Indian product imagery)
  const categoryTreeSeed = [
    {
      name: 'Cricket',
      slug: 'cricket',
      description: 'Match-grade SG & SS English willow bats, helmets, and tournament leather balls.',
      icon: 'trophy',
      isFeatured: true,
      imageUrl: '/images/sg-super-club-bat-1.webp',
      children: [
        { name: 'English Willow Bats', slug: 'english-willow-bats' },
        { name: 'Cricket Helmets & Pads', slug: 'cricket-helmets-pads' },
        { name: 'Match Leather Balls', slug: 'match-leather-balls' },
      ],
    },
    {
      name: 'Football',
      slug: 'football',
      description: 'AIFF & FIFA-certified Nivia match footballs, turf studs, and goalkeeper gloves.',
      icon: 'circle-dot',
      isFeatured: true,
      imageUrl: '/images/nivia-shining-star-1.jpg',
      children: [
        { name: 'Match Footballs', slug: 'match-footballs' },
        { name: 'Football Boots & Turf', slug: 'football-boots-turf' },
        { name: 'Goalkeeper Gloves', slug: 'goalkeeper-gloves' },
      ],
    },
    {
      name: 'Badminton',
      slug: 'badminton',
      description: 'High-modulus graphite rackets, shuttlecocks, and non-marking court shoes.',
      icon: 'wind',
      isFeatured: true,
      imageUrl: '/images/boldfit-badminton-1.jpg',
      children: [
        { name: 'Pro Carbon Rackets', slug: 'pro-carbon-rackets' },
        { name: 'Shuttlecocks & Strings', slug: 'shuttlecocks-strings' },
      ],
    },
    {
      name: 'Basketball',
      slug: 'basketball',
      description: 'FIBA-certified Nivia rubber & composite basketballs and high-ankle shoes.',
      icon: 'dribbble',
      isFeatured: true,
      imageUrl: '/images/nivia-topgrip-basketball-1.jpg',
      children: [
        { name: 'Game Basketballs', slug: 'game-basketballs' },
        { name: 'Basketball Shoes', slug: 'basketball-shoes' },
      ],
    },
    {
      name: 'Tennis',
      slug: 'tennis',
      description: 'Lightweight tour tennis rackets, pressurized felt balls, and court footwear.',
      icon: 'disc',
      isFeatured: false,
      imageUrl: '/images/boldfit-tennis-racket-1.jpg',
      children: [
        { name: 'Tour Tennis Rackets', slug: 'tour-tennis-rackets' },
        { name: 'Tennis Balls & Grips', slug: 'tennis-balls-grips' },
      ],
    },
    {
      name: 'Running',
      slug: 'running',
      description: 'Breathable mesh Campus runners, road marathon shoes, and trail conditioning footwear.',
      icon: 'footprints',
      isFeatured: true,
      imageUrl: '/images/campus-cr-guide-1.webp',
      children: [
        { name: 'Carbon Road Racers', slug: 'carbon-road-racers' },
        { name: 'Trail Running Gear', slug: 'trail-running-gear' },
      ],
    },
    {
      name: 'Gym',
      slug: 'gym',
      description: 'Adjustable steel dumbbells, cast weights, and competition lifting belts.',
      icon: 'dumbbell',
      isFeatured: true,
      imageUrl: '/images/boldfit-adjustable-dumbbells-1.jpg',
      children: [
        { name: 'Kettlebells & Dumbbells', slug: 'kettlebells-dumbbells' },
        { name: 'Lifting Belts & Wraps', slug: 'lifting-belts-wraps' },
      ],
    },
    {
      name: 'Fitness',
      slug: 'fitness',
      description: 'Deep-tissue foam rollers, resistance bands, and speed conditioning ropes.',
      icon: 'activity',
      isFeatured: false,
      imageUrl: '/images/boldfit-foam-roller-1.jpg',
      children: [
        { name: 'Resistance & Mobility', slug: 'resistance-mobility' },
        { name: 'Speed Ropes & Agility', slug: 'speed-ropes-agility' },
      ],
    },
    {
      name: 'Yoga',
      slug: 'yoga',
      description: 'Anti-skid 6mm TPE alignment mats, cotton straps, and cork recovery blocks.',
      icon: 'sparkles',
      isFeatured: true,
      imageUrl: '/images/boldfit-yoga-mat-1.jpg',
      children: [
        { name: 'Cork & Rubber Mats', slug: 'cork-rubber-mats' },
        { name: 'Blocks & Bolsters', slug: 'blocks-bolsters' },
      ],
    },
    {
      name: 'Swimming',
      slug: 'swimming',
      description: 'Anti-fog polycarbonate goggles, kickboards, and pool training gear.',
      icon: 'waves',
      isFeatured: false,
      imageUrl: '/images/nivia-swim-goggles-1.jpg',
      children: [
        { name: 'Anti-Fog Goggles', slug: 'anti-fog-goggles' },
        { name: 'Competition Swimwear', slug: 'competition-swimwear' },
      ],
    },
    {
      name: 'Cycling',
      slug: 'cycling',
      description: 'Firefox 29T mountain bikes, alloy frames, helmets, and trail accessories.',
      icon: 'bike',
      isFeatured: false,
      imageUrl: '/images/firefox-sigma-mtb-1.jpg',
      children: [
        { name: 'MIPS Helmets', slug: 'mips-helmets' },
        { name: 'Cycling Apparel', slug: 'cycling-apparel' },
      ],
    },
    {
      name: 'Outdoor',
      slug: 'outdoor',
      description: 'Weather-resistant trekking backpacks, rucksacks, and trail endurance gear.',
      icon: 'mountain',
      isFeatured: true,
      imageUrl: '/images/nivia-ashtang-backpack-1.jpg',
      children: [
        { name: 'Alpine Backpacks', slug: 'alpine-backpacks' },
        { name: 'Expedition Tents & Poles', slug: 'expedition-tents-poles' },
      ],
    },
    {
      name: 'Sportswear',
      slug: 'sportswear',
      description: 'All-weather athletic jackets, match jerseys, and breathable training apparel.',
      icon: 'shirt',
      isFeatured: true,
      imageUrl: '/images/boldfit-track-jacket-1.jpg',
      children: [
        { name: 'Compression Layers', slug: 'compression-layers' },
        { name: 'Track & Training Tops', slug: 'track-training-tops' },
      ],
    },
    {
      name: 'Sports Shoes',
      slug: 'sports-shoes',
      description: 'Engineered footwear for court tennis, badminton, basketball, and daily runs.',
      icon: 'footprints',
      isFeatured: true,
      imageUrl: '/images/nivia-ray-court-1.jpg',
      children: [
        { name: 'Court Trainers', slug: 'court-trainers' },
        { name: 'Cross-Training Shoes', slug: 'cross-training-shoes' },
      ],
    },
    {
      name: 'Accessories',
      slug: 'accessories',
      description: 'Wheelie cricket kit bags, 700ml stainless steel shakers, and hydration bottles.',
      icon: 'backpack',
      isFeatured: true,
      imageUrl: '/images/sg-smartpak-kitbag-1.webp',
      children: [
        { name: 'Kit Bags & Duffels', slug: 'kit-bags-duffels' },
        { name: 'Hydration & Recovery', slug: 'hydration-recovery' },
      ],
    },
  ];

  const categoryMap = new Map<string, string>();
  for (let i = 0; i < categoryTreeSeed.length; i++) {
    const cat = categoryTreeSeed[i]!;
    const parent = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        imageUrl: cat.imageUrl,
        isFeatured: cat.isFeatured,
        sortOrder: i + 1,
      },
      create: {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        icon: cat.icon,
        imageUrl: cat.imageUrl,
        isFeatured: cat.isFeatured,
        sortOrder: i + 1,
      },
    });
    categoryMap.set(cat.slug, parent.id);

    for (let j = 0; j < cat.children.length; j++) {
      const sub = cat.children[j]!;
      const child = await prisma.category.upsert({
        where: { slug: sub.slug },
        update: { name: sub.name, parentId: parent.id, sortOrder: j + 1 },
        create: {
          name: sub.name,
          slug: sub.slug,
          parentId: parent.id,
          sortOrder: j + 1,
        },
      });
      categoryMap.set(sub.slug, child.id);
    }
  }

  // 4b. Clean up prior placeholder/fictional catalog records idempotently before seeding Indian brands
  const legacyBrandSlugs = [
    'willowcraft',
    'aerostride',
    'veloce-court',
    'summitcore',
    'titaniron',
    'zenterra',
    'apexpitch',
    'hydropulse',
  ];
  const legacyBrands = await prisma.brand.findMany({
    where: { slug: { in: legacyBrandSlugs } },
    select: { id: true },
  });
  if (legacyBrands.length > 0) {
    const legacyBrandIds = legacyBrands.map((b) => b.id);
    const legacyProducts = await prisma.product.findMany({
      where: { brandId: { in: legacyBrandIds } },
      select: { id: true },
    });
    const legacyProductIds = legacyProducts.map((p) => p.id);
    if (legacyProductIds.length > 0) {
      const legacyOrderItems = await prisma.orderItem.findMany({
        where: { productId: { in: legacyProductIds } },
        select: { orderId: true },
      });
      const orderIdsToDelete = Array.from(new Set(legacyOrderItems.map((o) => o.orderId)));
      if (orderIdsToDelete.length > 0) {
        await prisma.order.deleteMany({ where: { id: { in: orderIdsToDelete } } });
      }
      await prisma.cartItem.deleteMany({ where: { variant: { productId: { in: legacyProductIds } } } });
      await prisma.purchaseOrder.deleteMany({
        where: { poNumber: { in: ['PO-2026-0001', 'PO-2026-0002'] } },
      });
      await prisma.purchaseOrderItem.deleteMany({
        where: { variant: { productId: { in: legacyProductIds } } },
      });
      await prisma.product.deleteMany({ where: { id: { in: legacyProductIds } } });
    }
    await prisma.brand.deleteMany({ where: { id: { in: legacyBrandIds } } });
    await prisma.testimonial.deleteMany({});
  }

  // 5. Real Indian Sports Brands
  const brandsSeed = [
    { name: 'SG (Sanspareils Greenlands)', slug: 'sg', country: 'Meerut, India', isFeatured: true, description: 'India’s iconic BCCI-approved cricket willow, leather match balls, and protective kit manufacturer since 1931.' },
    { name: 'SS (Sareen Sports)', slug: 'ss-cricket', country: 'Meerut, India', isFeatured: true, description: 'Championship TON English Willow bats, Titan helmets, and tour-grade batting hardware.' },
    { name: 'Nivia Sports', slug: 'nivia', country: 'Jalandhar, India', isFeatured: true, description: 'AIFF & FIFA-certified match footballs, FIBA basketballs, court shoes, and aquatic optics since 1934.' },
    { name: 'Campus Activewear', slug: 'campus', country: 'New Delhi, India', isFeatured: true, description: 'India’s largest homegrown athletic footwear maker engineered for high-rebound road and gym training.' },
    { name: 'Boldfit', slug: 'boldfit', country: 'Bengaluru, India', isFeatured: true, description: 'Direct-to-athlete yoga mats, adjustable gym dumbbells, badminton/tennis rackets, and winter activewear.' },
    { name: 'Firefox Bikes', slug: 'firefox', country: 'Noida, India', isFeatured: true, description: 'Performance mountain bicycles, alloy commuters, and trail hardware engineered for Indian terrain.' },
    { name: 'SF Cricket (Stanford)', slug: 'sf', country: 'Meerut, India', isFeatured: true, description: 'BCCI & IPL-trusted batting gloves, ultralight leg guards, and tournament cricket hardware.' },
  ];

  const brandMap = new Map<string, string>();
  for (const b of brandsSeed) {
    const brand = await prisma.brand.upsert({
      where: { slug: b.slug },
      update: { name: b.name, country: b.country, isFeatured: b.isFeatured, description: b.description },
      create: b,
    });
    brandMap.set(b.slug, brand.id);
  }

  // 6. Suppliers
  const supplier1 = await prisma.supplier.upsert({
    where: { code: 'SUP-MEERUT-01' },
    update: {},
    create: {
      name: 'Meerut Sporting Goods Co.',
      code: 'SUP-MEERUT-01',
      contactName: 'Rajesh Bansal',
      email: 'dispatch@meerutsports.in',
      phone: '+91 98370 11223',
      gstin: '09AABCM9821F1Z2',
      address: 'Suraj Kund Sports Market, Meerut, UP 250002',
      paymentTerms: 'Net 30',
      leadTimeDays: 5,
    },
  });

  const supplier2 = await prisma.supplier.upsert({
    where: { code: 'SUP-PUNJAB-02' },
    update: {},
    create: {
      name: 'Jalandhar Pro Athletics',
      code: 'SUP-PUNJAB-02',
      contactName: 'Harpreet Gill',
      email: 'orders@jalandharathletics.in',
      phone: '+91 98140 55443',
      gstin: '03AABCJ4432K1Z8',
      address: 'Basti Nau Industrial Area, Jalandhar, PB 144002',
      paymentTerms: 'Net 45',
      leadTimeDays: 7,
    },
  });

  // 7. Authentic Indian Sports Catalog + Multi-Angle Studio Photography + Variants + Inventory
  const productsSeed = [
    {
      name: 'SG Super Club English Willow Cricket Bat Size SH',
      slug: 'sg-super-club-english-willow-cricket-bat',
      skuPrefix: 'SG-BAT-SC',
      categorySlug: 'english-willow-bats',
      brandSlug: 'sg',
      mrpPaise: 1499900,
      pricePaise: 1199900,
      costPricePaise: 720000,
      gstRateBps: 1200,
      hsnCode: '950669',
      weightGrams: 1185,
      isFeatured: true,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: false,
      shortDescription: 'Hand-selected Grade-3 English Willow with classic SG Super Club mid-profile spine and imported Sarawak cane handle.',
      description: 'Engineered in Meerut for club and corporate league batters seeking commanding sweet-spot power with effortless pickup. Features full-length grain face, traditional rounded toe, and shock-absorbing scale grip.',
      warrantyInfo: '12-month manufacturer handle & splice warranty',
      specifications: {
        Willow: 'Finest Selected English Willow',
        SweetSpot: 'Mid-to-Low Classic Profile',
        Handle: '9-Piece Sarawak Cane',
        EdgeThickness: '39mm - 41mm',
        WeightRange: '1170g - 1210g',
      },
      sizeGuide: [
        { size: 'SH (Short Handle)', chestOrLength: '85.7 cm', waistOrWidth: '10.8 cm', fitNote: 'Players 5ft 6in - 6ft 2in' },
        { size: 'LH (Long Handle)', chestOrLength: '87.5 cm', waistOrWidth: '10.8 cm', fitNote: 'Players 6ft 2in+' },
      ],
      images: [
        '/images/sg-super-club-bat-1.webp',
        '/images/sg-super-club-bat-2.webp',
        '/images/sg-super-club-bat-3.webp',
      ],
      variants: [
        { sku: 'SG-BAT-SC-SH-BLU', title: 'Short Handle / Royal Blue Grip', size: 'SH', color: 'Royal Blue', colorHex: '#1D4ED8', weight: '1180g', mrpPaise: 1499900, pricePaise: 1199900, costPricePaise: 720000, stock: 24 },
        { sku: 'SG-BAT-SC-LH-BLU', title: 'Long Handle / Royal Blue Grip', size: 'LH', color: 'Royal Blue', colorHex: '#1D4ED8', weight: '1210g', mrpPaise: 1549900, pricePaise: 1249900, costPricePaise: 750000, stock: 9 },
      ],
    },
    {
      name: 'SS Hunter 539 Edition English Willow Cricket Bat',
      slug: 'ss-hunter-539-english-willow-bat',
      skuPrefix: 'SS-BAT-H539',
      categorySlug: 'english-willow-bats',
      brandSlug: 'ss-cricket',
      mrpPaise: 3899900,
      pricePaise: 3500000,
      costPricePaise: 2150000,
      gstRateBps: 1200,
      hsnCode: '950669',
      weightGrams: 1190,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Top-grade air-dried English willow signature SS Hunter 539 edition with massive 42mm contoured edges.',
      description: 'Built by Sareen Sports Meerut with clean 8+ straight grains, duck-bill toe taper for lightning bat speed, and laser-etched SS TON hologram verification.',
      warrantyInfo: '12-month SS Cricket handle & craft warranty',
      specifications: {
        Willow: 'Players Grade English Willow (8+ Grains)',
        Profile: 'Big Sweet Spot Concave Back',
        Handle: 'Singapore Cane Spiral Grip',
        EdgeThickness: '41mm - 43mm',
      },
      images: [
        '/images/ss-hunter-539-bat-1.jpg',
        '/images/ss-hunter-539-bat-2.jpg',
        '/images/ss-hunter-539-bat-3.jpg',
      ],
      variants: [
        { sku: 'SS-BAT-H539-SH', title: 'Short Handle / Classic Natural', size: 'SH', color: 'Natural Willow', colorHex: '#D8B98A', weight: '1190g', mrpPaise: 3899900, pricePaise: 3500000, costPricePaise: 2150000, stock: 12 },
      ],
    },
    {
      name: 'SS Titan Pro Steel Grille Cricket Helmet',
      slug: 'ss-titan-pro-cricket-helmet',
      skuPrefix: 'SS-HLM-TTN',
      categorySlug: 'cricket-helmets-pads',
      brandSlug: 'ss-cricket',
      mrpPaise: 249900,
      pricePaise: 195000,
      costPricePaise: 105000,
      gstRateBps: 1800,
      hsnCode: '650610',
      weightGrams: 740,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: true,
      shortDescription: 'Polypropylene outer shell with reinforced hardened steel visor grille and breathable mesh liner.',
      description: 'Designed by SS Cricket for competitive net and match play against leather deliveries, featuring dial-fit rear retention and sweat-wicking removable cheek pads.',
      warrantyInfo: '6-month grille & strap hardware warranty',
      specifications: {
        Shell: 'High-Impact Polypropylene ABS',
        Grille: 'Hardened Spring Steel Visor',
        Liner: 'Dual-Density EVA Shock Foam',
      },
      images: ['/images/ss-titan-helmet-1.png', '/images/ss-titan-helmet-2.jpg'],
      variants: [
        { sku: 'SS-HLM-TTN-M-NVY', title: 'Medium (57-59cm) / Navy Cloth', size: 'M', color: 'Navy Blue', colorHex: '#1E3A5F', mrpPaise: 249900, pricePaise: 195000, costPricePaise: 105000, stock: 18 },
        { sku: 'SS-HLM-TTN-L-NVY', title: 'Large (59-62cm) / Navy Cloth', size: 'L', color: 'Navy Blue', colorHex: '#1E3A5F', mrpPaise: 249900, pricePaise: 195000, costPricePaise: 105000, stock: 11 },
      ],
    },
    {
      name: 'SG Tournament Special Red Leather Cricket Ball',
      slug: 'sg-tournament-special-leather-ball',
      skuPrefix: 'SG-BALL-TS',
      categorySlug: 'match-leather-balls',
      brandSlug: 'sg',
      mrpPaise: 229900,
      pricePaise: 183900,
      costPricePaise: 98000,
      gstRateBps: 1200,
      hsnCode: '950669',
      weightGrams: 156,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: '4-piece hand-stitched alum-tanned red leather match cricket ball built for 50+ over club games.',
      description: 'Pronounced linen-thread seam offers swing bowlers crisp seam movement while retaining hardness across full club innings on Indian turf wickets.',
      warrantyInfo: 'Genuine SG holographically sealed product',
      specifications: {
        Construction: '4-Piece Hand Stitched Leather',
        Core: 'Naturally Seasoned Portuguese Cork',
        Weight: '156g Match Regulation',
      },
      images: ['/images/sg-leather-ball-1.webp', '/images/sg-leather-ball-2.webp'],
      variants: [
        { sku: 'SG-BALL-TS-RED', title: 'Standard 156g / Crimson Red', size: '5.5 oz', color: 'Crimson Red', colorHex: '#991B1B', mrpPaise: 229900, pricePaise: 183900, costPricePaise: 98000, stock: 42 },
      ],
    },
    {
      name: 'Campus CR-GUIDE White Men Running Shoes',
      slug: 'campus-cr-guide-mens-running-shoes',
      skuPrefix: 'CMP-CRG',
      categorySlug: 'carbon-road-racers',
      brandSlug: 'campus',
      mrpPaise: 349900,
      pricePaise: 299900,
      costPricePaise: 162000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 490,
      isFeatured: true,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'High-rebound EVA midsole paired with engineered breathable mesh upper for road mileage and tempo runs.',
      description: 'Built by Campus Activewear for Indian asphalt and track running, CR-GUIDE features anti-slip TPR pods and anatomical ankle collar cushioning.',
      warrantyInfo: '3-month sole bonding & manufacturing warranty',
      specifications: {
        Upper: 'Breathable Engineered Knit Mesh',
        Midsole: 'Shock-Absorbing Compression EVA',
        Outsole: 'High-Grip TPR Traction',
        Drop: '8mm Everyday Runner Drop',
      },
      sizeGuide: [
        { size: 'UK 7', chestOrLength: '25.5 cm', waistOrWidth: 'Standard D', fitNote: 'True to UK size' },
        { size: 'UK 8', chestOrLength: '26.4 cm', waistOrWidth: 'Standard D', fitNote: 'True to UK size' },
        { size: 'UK 9', chestOrLength: '27.3 cm', waistOrWidth: 'Standard D', fitNote: 'True to UK size' },
        { size: 'UK 10', chestOrLength: '28.1 cm', waistOrWidth: 'Standard D', fitNote: 'True to UK size' },
      ],
      images: [
        '/images/campus-cr-guide-1.webp',
        '/images/campus-cr-guide-2.jpg',
        '/images/campus-cr-guide-3.webp',
      ],
      variants: [
        { sku: 'CMP-CRG-UK7-WHT', title: 'UK 7 / Crisp White', size: 'UK 7', color: 'Crisp White', colorHex: '#F3F4F6', mrpPaise: 349900, pricePaise: 299900, costPricePaise: 162000, stock: 18 },
        { sku: 'CMP-CRG-UK8-WHT', title: 'UK 8 / Crisp White', size: 'UK 8', color: 'Crisp White', colorHex: '#F3F4F6', mrpPaise: 349900, pricePaise: 299900, costPricePaise: 162000, stock: 26 },
        { sku: 'CMP-CRG-UK9-WHT', title: 'UK 9 / Crisp White', size: 'UK 9', color: 'Crisp White', colorHex: '#F3F4F6', mrpPaise: 349900, pricePaise: 299900, costPricePaise: 162000, stock: 4 },
        { sku: 'CMP-CRG-UK10-WHT', title: 'UK 10 / Crisp White', size: 'UK 10', color: 'Crisp White', colorHex: '#F3F4F6', mrpPaise: 349900, pricePaise: 299900, costPricePaise: 162000, stock: 0 },
      ],
    },
    {
      name: 'Campus NEBULA Navy Men Running Shoes',
      slug: 'campus-nebula-navy-running-shoes',
      skuPrefix: 'CMP-NBL',
      categorySlug: 'trail-running-gear',
      brandSlug: 'campus',
      mrpPaise: 234900,
      pricePaise: 199900,
      costPricePaise: 108000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 510,
      isFeatured: false,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Yoga-Flex cushioned insole and deep-lugged outsole engineered for morning tracks and park trails.',
      description: 'Lightweight knitted upper keeps feet cool during humid Indian mornings while contoured arch support absorbs heel strike impact.',
      warrantyInfo: '3-month sole bonding warranty',
      specifications: {
        Upper: 'Breathable Jacquard Mesh',
        Footbed: 'Memory Tech Yoga-Flex',
        Colorway: 'Navy / Midnight Black',
      },
      images: ['/images/campus-nebula-1.webp', '/images/campus-nebula-2.jpg'],
      variants: [
        { sku: 'CMP-NBL-UK8-NVY', title: 'UK 8 / Navy & Black', size: 'UK 8', color: 'Navy Black', colorHex: '#1E293B', mrpPaise: 234900, pricePaise: 199900, costPricePaise: 108000, stock: 22 },
        { sku: 'CMP-NBL-UK9-NVY', title: 'UK 9 / Navy & Black', size: 'UK 9', color: 'Navy Black', colorHex: '#1E293B', mrpPaise: 234900, pricePaise: 199900, costPricePaise: 108000, stock: 16 },
      ],
    },
    {
      name: 'Nivia Shining Star Hand-Stitched Football Size 5',
      slug: 'nivia-shining-star-football',
      skuPrefix: 'NIV-FB-SS',
      categorySlug: 'match-footballs',
      brandSlug: 'nivia',
      mrpPaise: 161900,
      pricePaise: 144900,
      costPricePaise: 78000,
      gstRateBps: 1200,
      hsnCode: '950662',
      weightGrams: 435,
      isFeatured: true,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'India’s iconic 32-panel hand-stitched waterproof rubberized synthetic football built for hard ground and turf.',
      description: 'Trusted across Indian school grounds, academies, and club leagues. Engineered with 4 polyester-viscose linings and heavy-duty butyl bladder for minimal pressure loss.',
      warrantyInfo: '6-month bladder & valve retention warranty',
      specifications: {
        Panels: '32 Hand-Stitched Panels',
        Material: 'Rubberized Textured PU Composite',
        Bladder: 'High-Air Retention Butyl',
        Condition: 'All-Weather Waterproof',
        Size: 'Size 5 (68-70cm)',
      },
      images: [
        '/images/nivia-shining-star-1.jpg',
        '/images/nivia-shining-star-2.jpg',
        '/images/nivia-shining-star-3.jpg',
      ],
      variants: [
        { sku: 'NIV-FB-SS-S5-WHT', title: 'Size 5 / Classic White & Slate', size: 'Size 5', color: 'Classic White', colorHex: '#E5E7EB', mrpPaise: 161900, pricePaise: 144900, costPricePaise: 78000, stock: 45 },
        { sku: 'NIV-FB-SS-S4-WHT', title: 'Size 4 / Classic White & Slate', size: 'Size 4', color: 'Classic White', colorHex: '#E5E7EB', mrpPaise: 149900, pricePaise: 129900, costPricePaise: 69000, stock: 22 },
      ],
    },
    {
      name: 'Nivia Dominator 3.0 FIFA Basic Match Football',
      slug: 'nivia-dominator-3-fifa-football',
      skuPrefix: 'NIV-FB-DM',
      categorySlug: 'match-footballs',
      brandSlug: 'nivia',
      mrpPaise: 183900,
      pricePaise: 164900,
      costPricePaise: 89000,
      gstRateBps: 1200,
      hsnCode: '950662',
      weightGrams: 430,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: true,
      shortDescription: 'Match-tested micro-textured Korean PU football with thermo-molded flight stability.',
      description: 'Built by Nivia Sports Jalandhar for competitive 11-a-side matches on natural grass and artificial turf.',
      warrantyInfo: '6-month bladder integrity warranty',
      specifications: {
        Certification: 'Match Approved Spec',
        Casing: '1.4mm Korean Textured PU',
        Size: 'Size 5 Official',
      },
      images: ['/images/nivia-dominator-football-1.jpg', '/images/nivia-dominator-football-2.jpg'],
      variants: [
        { sku: 'NIV-FB-DM-S5-BLU', title: 'Size 5 / Royal Slate', size: 'Size 5', color: 'Royal Slate', colorHex: '#2563EB', mrpPaise: 183900, pricePaise: 164900, costPricePaise: 89000, stock: 29 },
      ],
    },
    {
      name: 'Nivia TopGrip 3.0 FIBA Level 2 Basketball Size 7',
      slug: 'nivia-topgrip-3-basketball',
      skuPrefix: 'NIV-BB-TG3',
      categorySlug: 'game-basketballs',
      brandSlug: 'nivia',
      mrpPaise: 119900,
      pricePaise: 94900,
      costPricePaise: 49000,
      gstRateBps: 1200,
      hsnCode: '950662',
      weightGrams: 600,
      isFeatured: true,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'FIBA Level 2 tournament-approved deep channel pebbled rubber basketball for indoor wooden & outdoor courts.',
      description: 'Wide channel grooves give point guards sharp dribble control, balanced bounce, and superior wet-hand grip.',
      warrantyInfo: '6-month valve & shape warranty',
      specifications: {
        Certification: 'FIBA Level 2 Approved',
        Channels: 'Deep-Pebble Grip Seams',
        Size: 'Size 7 Mens Regulation',
      },
      images: ['/images/nivia-topgrip-basketball-1.jpg', '/images/nivia-topgrip-basketball-2.jpg'],
      variants: [
        { sku: 'NIV-BB-TG3-S7-ORG', title: 'Size 7 / Classic Orange', size: 'Size 7', color: 'Court Orange', colorHex: '#E85D2A', mrpPaise: 119900, pricePaise: 94900, costPricePaise: 49000, stock: 34 },
      ],
    },
    {
      name: 'Boldfit Carbon Graphite Badminton Racket Set',
      slug: 'boldfit-carbon-graphite-badminton-racket',
      skuPrefix: 'BF-BAD-PRO',
      categorySlug: 'pro-carbon-rackets',
      brandSlug: 'boldfit',
      mrpPaise: 149900,
      pricePaise: 79900,
      costPricePaise: 41000,
      gstRateBps: 1200,
      hsnCode: '950659',
      weightGrams: 85,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Lightweight isometric graphite shaft pre-strung at high tension for snappy net drops and baseline clears.',
      description: 'Engineered for Indian club doubles and evening court rallies with cushioned anti-slip PU grip and full zippered protective cover.',
      warrantyInfo: '6-month frame manufacturing warranty',
      specifications: {
        WeightClass: '4U (82-86g)',
        Balance: 'Even-Balanced All-Rounder',
        StringTension: 'Up to 26 lbs',
        Frame: 'High-Modulus Graphite Blend',
      },
      images: [
        '/images/boldfit-badminton-1.jpg',
        '/images/boldfit-badminton-2.jpg',
        '/images/boldfit-badminton-3.jpg',
      ],
      variants: [
        { sku: 'BF-BAD-PRO-4U-BLK', title: '4U G5 / Matte Graphite & Crimson', size: '4U-G5', color: 'Graphite Crimson', colorHex: '#1B1F1D', mrpPaise: 149900, pricePaise: 79900, costPricePaise: 41000, stock: 24 },
      ],
    },
    {
      name: 'Boldfit Future 27 Pre-Strung Lawn Tennis Racket',
      slug: 'boldfit-future-27-tennis-racket',
      skuPrefix: 'BF-TEN-F27',
      categorySlug: 'tour-tennis-rackets',
      brandSlug: 'boldfit',
      mrpPaise: 269900,
      pricePaise: 169900,
      costPricePaise: 89000,
      gstRateBps: 1200,
      hsnCode: '950651',
      weightGrams: 275,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: true,
      shortDescription: '27-inch oversized 100 sq.in sweet-spot aluminum composite tennis racket with damped vibration bridge.',
      description: 'Ideal for club players and academy sessions with factory polyester strings and contoured overgrip.',
      warrantyInfo: '6-month frame integrity warranty',
      specifications: {
        Length: '27 inches Standard',
        HeadSize: '100 sq. in.',
        StringPattern: '16x19 Open Spin',
      },
      images: ['/images/boldfit-tennis-racket-1.jpg', '/images/boldfit-tennis-racket-2.jpg'],
      variants: [
        { sku: 'BF-TEN-F27-L3-BLU', title: 'Grip L3 (4 3/8) / Cobalt Blue', size: 'L3', color: 'Cobalt Blue', colorHex: '#2563EB', mrpPaise: 269900, pricePaise: 169900, costPricePaise: 89000, stock: 19 },
      ],
    },
    {
      name: 'Nivia Ashtang Outdoor Trekking & Sports Backpack',
      slug: 'nivia-ashtang-outdoor-backpack',
      skuPrefix: 'NIV-BP-ASH',
      categorySlug: 'alpine-backpacks',
      brandSlug: 'nivia',
      mrpPaise: 263000,
      pricePaise: 219900,
      costPricePaise: 112000,
      gstRateBps: 1800,
      hsnCode: '420292',
      weightGrams: 920,
      isFeatured: true,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: false,
      shortDescription: 'Weather-resistant polyester ripstop 35L multi-compartment sports backpack with ventilated shoe garage.',
      description: 'Designed by Nivia to haul match footwear, spare jerseys, water bottles, and a padded laptop cleanly from locker room to weekend treks.',
      warrantyInfo: '1-year zipper & stitch warranty',
      specifications: {
        Volume: '35 Liters Multi-Pocket',
        Fabric: 'Water-Repellent Ballistic Polyester',
        ShoePocket: 'Separate Ventilated Zip Tunnel',
      },
      images: ['/images/nivia-ashtang-backpack-1.jpg', '/images/nivia-ashtang-backpack-2.jpg'],
      variants: [
        { sku: 'NIV-BP-ASH-35-BLK', title: '35L / Graphite Grey & Orange', size: '35L', color: 'Graphite Orange', colorHex: '#E85D2A', mrpPaise: 263000, pricePaise: 219900, costPricePaise: 112000, stock: 31 },
      ],
    },
    {
      name: 'Boldfit Pro Align 6mm TPE Yoga Mat with Carrying Strap',
      slug: 'boldfit-pro-align-6mm-yoga-mat',
      skuPrefix: 'BF-YOGA-PA6',
      categorySlug: 'cork-rubber-mats',
      brandSlug: 'boldfit',
      mrpPaise: 169900,
      pricePaise: 89900,
      costPricePaise: 42000,
      gstRateBps: 1200,
      hsnCode: '950691',
      weightGrams: 1150,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: '6mm dual-layer eco-friendly TPE non-slip alignment yoga mat with carry strap included.',
      description: 'Printed laser body-alignment lines guide accurate posture transitions for Ashtanga, Hatha, and core conditioning sessions without sliding on tile or wood.',
      warrantyInfo: '6-month mat peel warranty',
      specifications: {
        Dimensions: '183cm x 61cm x 6mm',
        Material: 'Closed-Cell Dual TPE',
        Included: 'Elastic Mesh Bag + Strap',
      },
      images: ['/images/boldfit-yoga-mat-1.jpg', '/images/boldfit-yoga-mat-2.jpg'],
      variants: [
        { sku: 'BF-YOGA-PA6-BLU', title: '6mm / Ocean Blue', size: '183x61cm', color: 'Ocean Blue', colorHex: '#1D4ED8', mrpPaise: 169900, pricePaise: 89900, costPricePaise: 42000, stock: 36 },
      ],
    },
    {
      name: 'Boldfit Heavy Adjustable Home Gym Dumbbells Set',
      slug: 'boldfit-heavy-adjustable-gym-dumbbells',
      skuPrefix: 'BF-GYM-AD',
      categorySlug: 'kettlebells-dumbbells',
      brandSlug: 'boldfit',
      mrpPaise: 1999900,
      pricePaise: 1699900,
      costPricePaise: 960000,
      gstRateBps: 1800,
      hsnCode: '950691',
      weightGrams: 24000,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Quick-dial 24 kg adjustable weight stack dumbbell rack system with knurled steel anti-slip handle.',
      description: 'Replaces 15 pairs of traditional gym dumbbells in a compact dock. Twist the safety lock dial for 1-second progressive overload dropsets at home.',
      warrantyInfo: '2-year selector mechanism warranty',
      specifications: {
        WeightRange: '2.5 kg to 24 kg (12 Increments)',
        LockSystem: '8-Groove Steel Interlock Cradle',
        Grip: 'Thermoplastic Non-Slip Knurled Handle',
      },
      images: ['/images/boldfit-adjustable-dumbbells-1.jpg', '/images/boldfit-adjustable-dumbbells-2.jpg'],
      variants: [
        { sku: 'BF-GYM-AD-24KG', title: '24 kg Dial System / Yellow Black', size: '24 kg', color: 'Yellow Black', colorHex: '#1A1C1B', mrpPaise: 1999900, pricePaise: 1699900, costPricePaise: 960000, stock: 12 },
      ],
    },
    {
      name: 'Boldfit Elite Deep-Tissue Foam Roller',
      slug: 'boldfit-elite-foam-roller',
      skuPrefix: 'BF-FIT-FR',
      categorySlug: 'resistance-mobility',
      brandSlug: 'boldfit',
      mrpPaise: 99900,
      pricePaise: 69900,
      costPricePaise: 32000,
      gstRateBps: 1200,
      hsnCode: '950691',
      weightGrams: 750,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Dual-grid EVA over ABS core myofascial trigger-point roller for runners and strength athletes.',
      description: 'Supports up to 200 kg body weight without deforming, flushing lactic acid soreness across IT bands, calves, and thoracic spine.',
      warrantyInfo: '6-month core crack warranty',
      specifications: {
        Length: '33 cm × 14 cm Diameter',
        Core: 'Hollow High-Load PVC',
        Surface: 'Triple-Zone EVA Grid',
      },
      images: ['/images/boldfit-foam-roller-1.jpg', '/images/boldfit-foam-roller-2.jpg'],
      variants: [
        { sku: 'BF-FIT-FR-33-BLK', title: '33cm Standard / Matte Black', size: '33 cm', color: 'Matte Black', colorHex: '#151817', mrpPaise: 99900, pricePaise: 69900, costPricePaise: 32000, stock: 27 },
      ],
    },
    {
      name: 'Nivia Storm Anti-Fog UV Swimming Goggles',
      slug: 'nivia-storm-swimming-goggles',
      skuPrefix: 'NIV-SWM-STM',
      categorySlug: 'anti-fog-goggles',
      brandSlug: 'nivia',
      mrpPaise: 49900,
      pricePaise: 38000,
      costPricePaise: 18000,
      gstRateBps: 1800,
      hsnCode: '900490',
      weightGrams: 110,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Wide-angle anti-fog coated polycarbonate swim goggles with liquid silicone leak-proof seal.',
      description: 'UV-shielded optics and split-yoke silicone headstrap provide panoramic lap visibility without raccoon-eye pressure.',
      warrantyInfo: '3-month strap & gasket warranty',
      specifications: {
        Lens: 'Shatterproof Anti-Fog Polycarbonate',
        Seal: 'Hypoallergenic Soft Silicone',
      },
      images: ['/images/nivia-swim-goggles-1.jpg', '/images/nivia-swim-goggles-2.jpg'],
      variants: [
        { sku: 'NIV-SWM-STM-BLU', title: 'Adult Free Size / Ocean Blue', size: 'Adult', color: 'Ocean Blue', colorHex: '#0284C7', mrpPaise: 49900, pricePaise: 38000, costPricePaise: 18000, stock: 33 },
      ],
    },
    {
      name: 'Firefox Sigma Pro 29T Steel Mountain Bicycle',
      slug: 'firefox-sigma-pro-29t-mtb',
      skuPrefix: 'FFX-CYC-SGP',
      categorySlug: 'mips-helmets',
      brandSlug: 'firefox',
      mrpPaise: 2499000,
      pricePaise: 2199900,
      costPricePaise: 1380000,
      gstRateBps: 1200,
      hsnCode: '871200',
      weightGrams: 14500,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: '21-Speed Shimano Tourney drivetrain, dual mechanical disc brakes, and front zoom lock-out fork.',
      description: 'Built by Firefox Bikes India for mixed highway commutes and gravel climbs with 29x2.10 high-traction Kenda tires.',
      warrantyInfo: 'Lifetime frame warranty by Firefox Bikes India',
      specifications: {
        WheelSize: '29 inches Alloy Double Wall',
        Drivetrain: 'Shimano 21-Speed',
        Brakes: 'Dual Disc Brakes (160mm Rotors)',
      },
      images: ['/images/firefox-sigma-mtb-1.jpg', '/images/firefox-sigma-mtb-2.jpg'],
      variants: [
        { sku: 'FFX-CYC-SGP-29T', title: '29T Frame 18" / Matte Teal Black', size: '29T', color: 'Matte Teal', colorHex: '#142E24', mrpPaise: 2499000, pricePaise: 2199900, costPricePaise: 1380000, stock: 8 },
      ],
    },
    {
      name: 'Boldfit Colour Block Insulated Athletic Track Jacket',
      slug: 'boldfit-colour-block-track-jacket',
      skuPrefix: 'BF-APP-CBJ',
      categorySlug: 'track-training-tops',
      brandSlug: 'boldfit',
      mrpPaise: 539900,
      pricePaise: 269900,
      costPricePaise: 132000,
      gstRateBps: 1200,
      hsnCode: '620193',
      weightGrams: 460,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Windproof quilted ripstop outer layer with fleece-lined stand collar and zippered pockets.',
      description: 'Designed for chilly North Indian winter warmups and outdoor conditioning runs without restricting shoulder swing.',
      warrantyInfo: '6-month zipper & stitch warranty',
      specifications: {
        OuterShell: '100% Wind-Resistant Polyester',
        Insulation: 'Lightweight Thermal Polyfill',
        Fit: 'Regular Athletic Layering',
      },
      sizeGuide: [
        { size: 'M', chestOrLength: '100 cm', waistOrWidth: '84 cm', fitNote: 'Regular athletic' },
        { size: 'L', chestOrLength: '106 cm', waistOrWidth: '90 cm', fitNote: 'Regular athletic' },
        { size: 'XL', chestOrLength: '112 cm', waistOrWidth: '96 cm', fitNote: 'Relaxed fit' },
      ],
      images: ['/images/boldfit-track-jacket-1.jpg', '/images/boldfit-track-jacket-2.jpg'],
      variants: [
        { sku: 'BF-APP-CBJ-M-RST', title: 'M / Black & Rust', size: 'M', color: 'Black Rust', colorHex: '#E85D2A', mrpPaise: 539900, pricePaise: 269900, costPricePaise: 132000, stock: 22 },
        { sku: 'BF-APP-CBJ-L-RST', title: 'L / Black & Rust', size: 'L', color: 'Black Rust', colorHex: '#E85D2A', mrpPaise: 539900, pricePaise: 269900, costPricePaise: 132000, stock: 17 },
      ],
    },
    {
      name: 'Nivia Ray 2.0 Non-Marking Court Tennis & Badminton Shoes',
      slug: 'nivia-ray-2-court-shoes',
      skuPrefix: 'NIV-SHU-RAY',
      categorySlug: 'court-trainers',
      brandSlug: 'nivia',
      mrpPaise: 219900,
      pricePaise: 179900,
      costPricePaise: 94000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 540,
      isFeatured: true,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: true,
      shortDescription: 'Herringbone non-marking gum rubber sole with lateral midfoot shank for explosive court pivots.',
      description: 'Built for wooden badminton courts and synthetic hard tennis surfaces with abrasion-resistant toe drag guard.',
      warrantyInfo: '3-month sole warranty',
      specifications: {
        Outsole: 'Non-Marking Natural Rubber',
        Cushioning: 'Duofoam Midsole Absorption',
      },
      images: ['/images/nivia-ray-court-1.jpg', '/images/nivia-hy-court-1.jpg'],
      variants: [
        { sku: 'NIV-SHU-RAY-UK8', title: 'UK 8 / Turquoise Slate', size: 'UK 8', color: 'Turquoise Slate', colorHex: '#0F766E', mrpPaise: 219900, pricePaise: 179900, costPricePaise: 94000, stock: 16 },
        { sku: 'NIV-SHU-RAY-UK9', title: 'UK 9 / Obsidian Black', size: 'UK 9', color: 'Obsidian Black', colorHex: '#151817', mrpPaise: 219900, pricePaise: 179900, costPricePaise: 94000, stock: 12 },
      ],
    },
    {
      name: 'SG Smartpak 3.0 Wheelie Cricket Kit Bag',
      slug: 'sg-smartpak-3-wheelie-cricket-kitbag',
      skuPrefix: 'SG-BAG-SP3',
      categorySlug: 'kit-bags-duffels',
      brandSlug: 'sg',
      mrpPaise: 319900,
      pricePaise: 255900,
      costPricePaise: 140000,
      gstRateBps: 1800,
      hsnCode: '420292',
      weightGrams: 2400,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Heavy-duty coated Tetron duffle kit bag with padded external 3-bat sleeve and tractor wheels.',
      description: 'Full tournament-capacity bag built by SG Cricket with separate shoe tunnel, helmet compartment, and heavy-gauge rustproof zippers.',
      warrantyInfo: '1-year zipper & wheel warranty',
      specifications: {
        Capacity: 'Full Kit + 3 Bats Outside Sleeve',
        Wheels: 'Dual Heavy Tractor Wheels',
        Fabric: 'Water-Resistant Coated Tetron',
      },
      images: ['/images/sg-smartpak-kitbag-1.webp', '/images/sg-smartpak-kitbag-2.webp'],
      variants: [
        { sku: 'SG-BAG-SP3-BLK', title: 'Senior Full Size / Obsidian Neon', size: 'Full Kit', color: 'Obsidian Neon', colorHex: '#18181B', mrpPaise: 319900, pricePaise: 255900, costPricePaise: 140000, stock: 21 },
      ],
    },
    {
      name: 'Boldfit 700ml Stainless Steel Gym Shaker Bottle',
      slug: 'boldfit-700ml-steel-shaker-bottle',
      skuPrefix: 'BF-SHK-700',
      categorySlug: 'hydration-recovery',
      brandSlug: 'boldfit',
      mrpPaise: 99900,
      pricePaise: 89900,
      costPricePaise: 41000,
      gstRateBps: 1800,
      hsnCode: '961700',
      weightGrams: 290,
      isFeatured: false,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: false,
      shortDescription: 'BPA-free 304 food-grade stainless steel leakproof shaker with noiseless snap-on mixing grid.',
      description: 'Blends whey protein, BCAAs, and creatine smoothly with odor-free brushed steel interior and internal engraved ounce/ml markings.',
      warrantyInfo: '1-year lid & gasket seal warranty',
      specifications: {
        Capacity: '700 ml',
        Material: '18/8 Food-Grade Stainless Steel',
        Leakproof: 'Silicone Gasket Screw Lid',
      },
      images: ['/images/boldfit-steel-shaker-1.jpg', '/images/boldfit-steel-shaker-2.jpg'],
      variants: [
        { sku: 'BF-SHK-700-BLK', title: '700ml / Matte Obsidian', size: '700ml', color: 'Matte Obsidian', colorHex: '#151817', mrpPaise: 99900, pricePaise: 89900, costPricePaise: 41000, stock: 64 },
      ],
    },
    {
      name: 'SF Rapa Edition Leather Cricket Batting Gloves',
      slug: 'sf-rapa-edition-cricket-batting-gloves',
      skuPrefix: 'SF-GLV-RP',
      categorySlug: 'cricket-helmets-pads',
      brandSlug: 'sf',
      mrpPaise: 372500,
      pricePaise: 298000,
      costPricePaise: 158000,
      gstRateBps: 1200,
      hsnCode: '950669',
      weightGrams: 420,
      isFeatured: false,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Premium Pittards leather palm cricket batting gloves with reinforced thermoplastic finger shields.',
      description: 'Split-finger articulation with airflow gussets and dual-sided sweatbands keeps batters cool through long red-ball sessions.',
      warrantyInfo: '6-month stitching warranty',
      specifications: { Palm: 'Sheep Leather', Protection: 'High-Density Foam + Fiber Shields' },
      images: ['/images/sf-gloves-1.jpg', '/images/sf-gloves-2.jpg'],
      variants: [
        { sku: 'SF-GLV-RP-RH', title: 'Adult Right Hand', size: 'Adult RH', color: 'White Gold', colorHex: '#E5E7EB', mrpPaise: 372500, pricePaise: 298000, costPricePaise: 158000, stock: 20 },
      ],
    },
    {
      name: 'SF Rapa Elite Ambi Cricket Batting Leg Guard Pads',
      slug: 'sf-rapa-elite-batting-pads',
      skuPrefix: 'SF-PAD-RP',
      categorySlug: 'cricket-helmets-pads',
      brandSlug: 'sf',
      mrpPaise: 304000,
      pricePaise: 243200,
      costPricePaise: 132000,
      gstRateBps: 1200,
      hsnCode: '950669',
      weightGrams: 1350,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Ambidextrous molded EVA batting pads with cane-rod bolsters and padded knee socket.',
      description: 'Ultra-light PU facing with breathable mesh calf straps designed for quick running between wickets.',
      warrantyInfo: '6-month buckle & strap warranty',
      specifications: { Hand: 'Ambidextrous RH/LH', Straps: 'Wide Velcro Comfort Mesh' },
      images: ['/images/sf-pads-1.jpg', '/images/sf-pads-2.jpg'],
      variants: [
        { sku: 'SF-PAD-RP-AD', title: 'Adult Men Standard', size: 'Adult', color: 'White Silver', colorHex: '#F3F4F6', mrpPaise: 304000, pricePaise: 243200, costPricePaise: 132000, stock: 16 },
      ],
    },
    {
      name: 'Nivia Force Latex Football Goalkeeper Gloves',
      slug: 'nivia-force-goalkeeper-gloves',
      skuPrefix: 'NIV-GK-FRC',
      categorySlug: 'goalkeeper-gloves',
      brandSlug: 'nivia',
      mrpPaise: 179900,
      pricePaise: 149900,
      costPricePaise: 78000,
      gstRateBps: 1200,
      hsnCode: '420321',
      weightGrams: 340,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: true,
      shortDescription: '4mm supersoft German grip latex palm with elastic wraparound wrist support.',
      description: 'Maximum wet-weather catch control and shock absorption for penalty saves and diving punches.',
      warrantyInfo: '3-month stitch warranty',
      specifications: { Palm: '4mm Supersoft Latex', Cut: 'Flat Ergonomic Fit' },
      images: ['/images/nivia-gk-gloves-1.jpg', '/images/nivia-gk-gloves-2.jpg'],
      variants: [
        { sku: 'NIV-GK-FRC-9', title: 'Size 9 / Neon Green & Black', size: 'Size 9', color: 'Black Green', colorHex: '#151817', mrpPaise: 179900, pricePaise: 149900, costPricePaise: 78000, stock: 18 },
      ],
    },
    {
      name: 'Nivia Ashtang 2.0 Turf Futsal Shoes',
      slug: 'nivia-ashtang-2-futsal-shoes',
      skuPrefix: 'NIV-FB-ASH',
      categorySlug: 'football-boots-turf',
      brandSlug: 'nivia',
      mrpPaise: 249900,
      pricePaise: 199900,
      costPricePaise: 105000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 520,
      isFeatured: false,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Multi-stud high-traction rubber outsole built for artificial astroturf 5-a-side arenas.',
      description: 'Micro-textured PU upper enhances first-touch ball control under lights.',
      warrantyInfo: '3-month sole bonding warranty',
      specifications: { Surface: 'Artificial Turf / Hard Ground', Upper: 'Embossed PU' },
      images: ['/images/nivia-futsal-shoe-1.jpg', '/images/nivia-futsal-shoe-2.jpg'],
      variants: [
        { sku: 'NIV-FB-ASH-UK8', title: 'UK 8 / Obsidian Orange', size: 'UK 8', color: 'Obsidian Orange', colorHex: '#D95D39', mrpPaise: 249900, pricePaise: 199900, costPricePaise: 105000, stock: 14 },
      ],
    },
    {
      name: 'Nivia Flynex HY-Court Outdoor Shuttlecock (Pack of 6)',
      slug: 'nivia-flynex-outdoor-shuttlecock',
      skuPrefix: 'NIV-BAD-FLY',
      categorySlug: 'shuttlecocks-strings',
      brandSlug: 'nivia',
      mrpPaise: 54900,
      pricePaise: 42900,
      costPricePaise: 21000,
      gstRateBps: 1200,
      hsnCode: '950659',
      weightGrams: 110,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Wind-stabilized aerodynamic nylon skirt shuttlecocks in high-visibility tube of 6.',
      description: 'Engineered for crisp flight stability across both indoor wooden halls and breezy outdoor concrete courts.',
      warrantyInfo: 'Quality inspected tube seal',
      specifications: { Speed: '77 Medium Fast', Quantity: 'Pack of 6 Shuttles' },
      images: ['/images/nivia-shuttle-1.jpg', '/images/nivia-shuttle-2.jpg'],
      variants: [
        { sku: 'NIV-BAD-FLY-6PK', title: 'Tube of 6 / Neon Yellow', size: 'Pack of 6', color: 'Neon Yellow', colorHex: '#CA8A04', mrpPaise: 54900, pricePaise: 42900, costPricePaise: 21000, stock: 48 },
      ],
    },
    {
      name: 'Nivia HY-Court 3.0 Badminton Court Shoes',
      slug: 'nivia-hy-court-3-badminton-shoes',
      skuPrefix: 'NIV-BAD-HY3',
      categorySlug: 'shuttlecocks-strings',
      brandSlug: 'nivia',
      mrpPaise: 219900,
      pricePaise: 179900,
      costPricePaise: 94000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 560,
      isFeatured: false,
      isBestSeller: true,
      isTrending: true,
      isNewArrival: false,
      shortDescription: 'High-shear non-marking natural rubber outsole designed for rapid badminton footwork.',
      description: 'Breathable TPU-welded mesh forefoot resists toe drag on synthetic mats.',
      warrantyInfo: '3-month sole warranty',
      specifications: { Sole: 'Non-Marking Gum Rubber', Midsole: 'Soft EVA' },
      images: ['/images/nivia-hycourt-1.jpg', '/images/nivia-hycourt-2.jpg'],
      variants: [
        { sku: 'NIV-BAD-HY3-UK8', title: 'UK 8 / Matte Black', size: 'UK 8', color: 'Matte Black', colorHex: '#151817', mrpPaise: 219900, pricePaise: 179900, costPricePaise: 94000, stock: 22 },
      ],
    },
    {
      name: 'Nivia Warrior 12-Panel BFI Match Basketball Size 7',
      slug: 'nivia-warrior-12-panel-basketball',
      skuPrefix: 'NIV-BB-WR12',
      categorySlug: 'game-basketballs',
      brandSlug: 'nivia',
      mrpPaise: 149900,
      pricePaise: 124900,
      costPricePaise: 62000,
      gstRateBps: 1200,
      hsnCode: '950662',
      weightGrams: 600,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'BFI-certified composite leather 12-panel tournament basketball with nylon wound core.',
      description: 'High tactile tackiness gives shooters clean fingertip release on indoor hardwood and asphalt courts.',
      warrantyInfo: '6-month shape warranty',
      specifications: { Certification: 'BFI Match Approved', Panels: '12 Panel Composite' },
      images: ['/images/nivia-warrior-bball-1.jpg', '/images/nivia-warrior-bball-2.jpg'],
      variants: [
        { sku: 'NIV-BB-WR12-S7', title: 'Size 7 / Classic Tan', size: 'Size 7', color: 'Court Tan', colorHex: '#B45309', mrpPaise: 149900, pricePaise: 124900, costPricePaise: 62000, stock: 26 },
      ],
    },
    {
      name: 'Nivia Legacy FIBA Level 1 Match Basketball',
      slug: 'nivia-legacy-fiba-match-basketball',
      skuPrefix: 'NIV-BB-LEG',
      categorySlug: 'game-basketballs',
      brandSlug: 'nivia',
      mrpPaise: 249900,
      pricePaise: 214900,
      costPricePaise: 112000,
      gstRateBps: 1200,
      hsnCode: '950662',
      weightGrams: 610,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'FIBA Level 1 top-tier microfiber tournament basketball with ultra-deep pebble channels.',
      description: 'Moisture-absorbing composite surface performs consistently in high-tempo league championships.',
      warrantyInfo: '1-year bladder & seam warranty',
      specifications: { Certification: 'FIBA Level 1 Official', Cover: 'Japanese Microfiber' },
      images: ['/images/nivia-legacy-bball-1.jpg', '/images/nivia-legacy-bball-2.jpg'],
      variants: [
        { sku: 'NIV-BB-LEG-S7', title: 'Size 7 / Pro Championship', size: 'Size 7', color: 'Mahogany Orange', colorHex: '#C2410C', mrpPaise: 249900, pricePaise: 214900, costPricePaise: 112000, stock: 15 },
      ],
    },
    {
      name: 'Nivia Court & Cricket Tennis Ball Light (Pack of 12)',
      slug: 'nivia-tennis-ball-light-pack-12',
      skuPrefix: 'NIV-TEN-L12',
      categorySlug: 'tennis-balls-grips',
      brandSlug: 'nivia',
      mrpPaise: 119900,
      pricePaise: 96900,
      costPricePaise: 49000,
      gstRateBps: 1200,
      hsnCode: '950661',
      weightGrams: 920,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Box of 12 high-bounce pressureless wool-felt tennis balls built for long court rallies.',
      description: 'Consistent rebound across concrete, clay, and recreational turf surfaces without losing air pressure.',
      warrantyInfo: 'Sealed factory dozen box',
      specifications: { Quantity: '12 Balls', Spec: 'Standard Light Weight' },
      images: ['/images/nivia-tennis-pack-1.jpg', '/images/nivia-tennis-pack-2.jpg'],
      variants: [
        { sku: 'NIV-TEN-L12-YLW', title: 'Pack of 12 / Optic Yellow', size: 'Pack of 12', color: 'Optic Yellow', colorHex: '#EAB308', mrpPaise: 119900, pricePaise: 96900, costPricePaise: 49000, stock: 34 },
      ],
    },
    {
      name: 'Nivia Heavy Hard-Court Tennis Ball (Pack of 12)',
      slug: 'nivia-tennis-ball-heavy-pack-12',
      skuPrefix: 'NIV-TEN-H12',
      categorySlug: 'tennis-balls-grips',
      brandSlug: 'nivia',
      mrpPaise: 129900,
      pricePaise: 106900,
      costPricePaise: 54000,
      gstRateBps: 1200,
      hsnCode: '950661',
      weightGrams: 1020,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'High-density core heavy felt balls (box of 12) designed for hard court practice & practice machines.',
      description: 'Abrasion-resistant woven wool felt survives rough cement surfaces twice as long as standard balls.',
      warrantyInfo: 'Sealed dozen pack',
      specifications: { Quantity: '12 Balls', WeightType: 'Heavy Duty Hard Court' },
      images: ['/images/nivia-tennis-heavy-1.jpg', '/images/nivia-tennis-heavy-2.jpg'],
      variants: [
        { sku: 'NIV-TEN-H12-YLW', title: 'Pack of 12 / Heavy Duty Yellow', size: 'Pack of 12', color: 'Optic Yellow', colorHex: '#CA8A04', mrpPaise: 129900, pricePaise: 106900, costPricePaise: 54000, stock: 28 },
      ],
    },
    {
      name: 'Campus MASON Womens Breathable Running Shoes',
      slug: 'campus-mason-womens-running-shoes',
      skuPrefix: 'CMP-MSN',
      categorySlug: 'carbon-road-racers',
      brandSlug: 'campus',
      mrpPaise: 149900,
      pricePaise: 79900,
      costPricePaise: 42000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 420,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Featherlight knitted mesh womens daily trainer with flexible EVA phylon sole.',
      description: 'Soft heel collar and airflow upper engineered for brisk walking, treadmill jogs, and gym cardio.',
      warrantyInfo: '3-month manufacturing warranty',
      specifications: { Upper: 'Air-Knit Mesh', Cushion: 'Memory Foam Insole' },
      images: ['/images/campus-mason-1.webp', '/images/campus-mason-2.jpg'],
      variants: [
        { sku: 'CMP-MSN-UK6-BLK', title: 'UK 6 / Black & Peach', size: 'UK 6', color: 'Black Peach', colorHex: '#18181B', mrpPaise: 149900, pricePaise: 79900, costPricePaise: 42000, stock: 24 },
      ],
    },
    {
      name: 'Nivia Hawks 2.0 Endurance Running Shoes',
      slug: 'nivia-hawks-2-running-shoes',
      skuPrefix: 'NIV-RUN-HWK',
      categorySlug: 'trail-running-gear',
      brandSlug: 'nivia',
      mrpPaise: 199900,
      pricePaise: 169900,
      costPricePaise: 88000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 490,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: true,
      shortDescription: 'Dual-density phylon midsole runner built for daily 5K/10K road and park mileage.',
      description: 'Reinforced heel counter stabilizes ankle pronation across long road conditioning blocks.',
      warrantyInfo: '3-month sole warranty',
      specifications: { Midsole: 'Phylon Impact Absorber', Outsole: 'Carbon Rubber Grip' },
      images: ['/images/nivia-hawks-run-1.jpg', '/images/nivia-hawks-run-2.jpg'],
      variants: [
        { sku: 'NIV-RUN-HWK-UK8', title: 'UK 8 / Carbon Black', size: 'UK 8', color: 'Carbon Black', colorHex: '#151817', mrpPaise: 199900, pricePaise: 169900, costPricePaise: 88000, stock: 19 },
      ],
    },
    {
      name: 'Nivia 4KG Cast Iron Rubberized Gym Dumbbell (Single/Pair)',
      slug: 'nivia-4kg-fitness-gym-dumbbell',
      skuPrefix: 'NIV-GYM-DB4',
      categorySlug: 'kettlebells-dumbbells',
      brandSlug: 'nivia',
      mrpPaise: 349900,
      pricePaise: 314900,
      costPricePaise: 165000,
      gstRateBps: 1800,
      hsnCode: '950691',
      weightGrams: 4000,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Anti-roll hexagonal rubber-encased cast iron 4 kg gym dumbbell with chrome steel grip.',
      description: 'Protects home wooden floors and studio rubber tiles while providing balanced biceps & shoulder resistance.',
      warrantyInfo: '2-year structural warranty',
      specifications: { Weight: '4 kg', Coating: 'Virgin Odor-Free Rubber' },
      images: ['/images/nivia-dumbbell-4kg-1.jpg', '/images/nivia-dumbbell-4kg-2.jpg'],
      variants: [
        { sku: 'NIV-GYM-DB4-4KG', title: '4 kg / Matte Black', size: '4 kg', color: 'Matte Black', colorHex: '#151817', mrpPaise: 349900, pricePaise: 314900, costPricePaise: 165000, stock: 22 },
      ],
    },
    {
      name: 'Nivia 5KG Neoprene Anti-Slip Strength Dumbbell',
      slug: 'nivia-5kg-neoprene-gym-dumbbell',
      skuPrefix: 'NIV-GYM-DB5',
      categorySlug: 'kettlebells-dumbbells',
      brandSlug: 'nivia',
      mrpPaise: 429900,
      pricePaise: 394900,
      costPricePaise: 205000,
      gstRateBps: 1800,
      hsnCode: '950691',
      weightGrams: 5000,
      isFeatured: false,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: false,
      shortDescription: 'Sweat-proof neoprene coated 5 kg iron core weight for HIIT circuits and strength sculpting.',
      description: 'Contoured palm feel prevents callus irritation during high-rep lateral raises, lunges, and floor presses.',
      warrantyInfo: '2-year structural warranty',
      specifications: { Weight: '5 kg', Exterior: 'Soft-Touch Neoprene' },
      images: ['/images/nivia-dumbbell-5kg-1.jpg', '/images/nivia-dumbbell-5kg-2.jpg'],
      variants: [
        { sku: 'NIV-GYM-DB5-5KG', title: '5 kg / Pine Slate', size: '5 kg', color: 'Pine Slate', colorHex: '#142E24', mrpPaise: 429900, pricePaise: 394900, costPricePaise: 205000, stock: 18 },
      ],
    },
    {
      name: 'Boldfit Heavy Pull-Up & Strength Resistance Bands (Set of 3)',
      slug: 'boldfit-heavy-resistance-bands-set-3',
      skuPrefix: 'BF-FIT-RB3',
      categorySlug: 'resistance-mobility',
      brandSlug: 'boldfit',
      mrpPaise: 189900,
      pricePaise: 129900,
      costPricePaise: 59000,
      gstRateBps: 1200,
      hsnCode: '950691',
      weightGrams: 620,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: '100% natural Malaysian latex progressive loop resistance bands for pull-ups and mobility warmups.',
      description: 'Zero-snap layered latex delivers progressive tension from 15 kg up to 55 kg for assisted calisthenics.',
      warrantyInfo: '6-month tear replacement warranty',
      specifications: { Material: '100% Natural Latex', Included: 'Light / Medium / Heavy Bands' },
      images: ['/images/boldfit-bands-1.jpg', '/images/boldfit-bands-2.jpg'],
      variants: [
        { sku: 'BF-FIT-RB3-SET', title: 'Set of 3 Bands / Tri-Level', size: 'Set of 3', color: 'Tri-Color', colorHex: '#D95D39', mrpPaise: 189900, pricePaise: 129900, costPricePaise: 59000, stock: 41 },
      ],
    },
    {
      name: 'Nivia Pro Weighted Speed Skipping Rope',
      slug: 'nivia-pro-weighted-skipping-rope',
      skuPrefix: 'NIV-FIT-ROPE',
      categorySlug: 'speed-ropes-agility',
      brandSlug: 'nivia',
      mrpPaise: 79900,
      pricePaise: 64000,
      costPricePaise: 29000,
      gstRateBps: 1200,
      hsnCode: '950691',
      weightGrams: 310,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: '360-degree dual ball-bearing high-speed cardio rope with adjustable coated steel cable.',
      description: 'Effortless rotation for double-unders, boxing footwork drills, and HIIT conditioning circuits.',
      warrantyInfo: '6-month handle bearing warranty',
      specifications: { Length: '3 Meters Adjustable', Handles: 'Ergonomic Anti-Slip Foam' },
      images: ['/images/nivia-skip-rope-1.jpg', '/images/nivia-skip-rope-2.png'],
      variants: [
        { sku: 'NIV-FIT-ROPE-BLK', title: 'Standard 3m / Matte Black', size: '3m Adjustable', color: 'Matte Black', colorHex: '#151817', mrpPaise: 79900, pricePaise: 64000, costPricePaise: 29000, stock: 37 },
      ],
    },
    {
      name: 'Boldfit Butterfly 5mm TPE Yoga Mat - Obsidian Black',
      slug: 'boldfit-butterfly-5mm-yoga-mat',
      skuPrefix: 'BF-YOG-BT5',
      categorySlug: 'cork-rubber-mats',
      brandSlug: 'boldfit',
      mrpPaise: 399900,
      pricePaise: 249900,
      costPricePaise: 118000,
      gstRateBps: 1200,
      hsnCode: '950691',
      weightGrams: 1100,
      isFeatured: false,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Wide 5mm butterfly grip alignment yoga mat with tear-resistant internal scrim.',
      description: 'Provides superior wrist and knee damping on hardwood studio floors without bunched sliding.',
      warrantyInfo: '6-month warranty',
      specifications: { Thickness: '5mm', Surface: 'Anti-Skid Matte Texture' },
      images: ['/images/boldfit-butterfly-mat-1.webp', '/images/boldfit-butterfly-mat-2.jpg'],
      variants: [
        { sku: 'BF-YOG-BT5-BLK', title: '5mm / Obsidian Black', size: '183x68cm', color: 'Obsidian Black', colorHex: '#151817', mrpPaise: 399900, pricePaise: 249900, costPricePaise: 118000, stock: 24 },
      ],
    },
    {
      name: 'Boldfit Thick 10mm NBR Cushioned Yoga & Exercise Mat',
      slug: 'boldfit-nbr-yoga-mat-strap',
      skuPrefix: 'BF-YOG-NBR',
      categorySlug: 'cork-rubber-mats',
      brandSlug: 'boldfit',
      mrpPaise: 83100,
      pricePaise: 49900,
      costPricePaise: 23000,
      gstRateBps: 1200,
      hsnCode: '950691',
      weightGrams: 950,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Extra-plush closed-cell NBR floor mat with complimentary quick-cinch carry strap.',
      description: 'Washable sweat-resistant finish built for floor core workouts, stretches, and restorative flows.',
      warrantyInfo: '3-month warranty',
      specifications: { Material: 'High-Density NBR Foam', StrapIncluded: 'Yes' },
      images: ['/images/boldfit-nbr-mat-1.jpg', '/images/boldfit-nbr-mat-2.jpg'],
      variants: [
        { sku: 'BF-YOG-NBR-BLK', title: '10mm / Midnight Slate', size: '183x61cm', color: 'Midnight Slate', colorHex: '#1E293B', mrpPaise: 83100, pricePaise: 49900, costPricePaise: 23000, stock: 45 },
      ],
    },
    {
      name: 'Nivia Splash UV-Shield Anti-Fog Swimming Goggles',
      slug: 'nivia-splash-swimming-goggles',
      skuPrefix: 'NIV-SWM-SPL',
      categorySlug: 'anti-fog-goggles',
      brandSlug: 'nivia',
      mrpPaise: 64900,
      pricePaise: 52000,
      costPricePaise: 24000,
      gstRateBps: 1800,
      hsnCode: '900490',
      weightGrams: 95,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Dual-tone optical clarity swim goggles with quick-adjust side buckles and nose bridge.',
      description: 'Anti-fog interior film keeps laps crystal clear under indoor pool lights and outdoor sunshine.',
      warrantyInfo: '3-month strap warranty',
      specifications: { Protection: 'UV400 + Anti-Fog', Material: 'Silicone Gasket' },
      images: ['/images/nivia-splash-goggles-1.jpg', '/images/nivia-splash-goggles-2.jpg'],
      variants: [
        { sku: 'NIV-SWM-SPL-BLU', title: 'Standard / Aqua Blue', size: 'Free Size', color: 'Aqua Blue', colorHex: '#0284C7', mrpPaise: 64900, pricePaise: 52000, costPricePaise: 24000, stock: 29 },
      ],
    },
    {
      name: 'Nivia Hydro Pool Swim Pullbuoy Training Float',
      slug: 'nivia-swimming-pullbuoy-float',
      skuPrefix: 'NIV-SWM-PB',
      categorySlug: 'competition-swimwear',
      brandSlug: 'nivia',
      mrpPaise: 89900,
      pricePaise: 77900,
      costPricePaise: 36000,
      gstRateBps: 1200,
      hsnCode: '950629',
      weightGrams: 220,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Ergonomic contoured 4-layer EVA leg float to isolate upper-body pull strokes.',
      description: 'Builds lats, shoulders, and breathing cadence during freestyle and butterfly pool drills.',
      warrantyInfo: '6-month foam integrity warranty',
      specifications: { Material: 'Chlorine-Resistant Closed EVA', Buoyancy: 'High Lift' },
      images: ['/images/nivia-pullbuoy-1.jpg', '/images/nivia-pullbuoy-2.jpg'],
      variants: [
        { sku: 'NIV-SWM-PB-YLW', title: 'Standard / Yellow & Black', size: 'Standard', color: 'Yellow Black', colorHex: '#CA8A04', mrpPaise: 89900, pricePaise: 77900, costPricePaise: 36000, stock: 21 },
      ],
    },
    {
      name: 'Firefox Dominator + Pro 27.5T Alloy Mountain Bike',
      slug: 'firefox-dominator-pro-mtb',
      skuPrefix: 'FFX-CYC-DOM',
      categorySlug: 'mips-helmets',
      brandSlug: 'firefox',
      mrpPaise: 2599000,
      pricePaise: 2299000,
      costPricePaise: 1450000,
      gstRateBps: 1200,
      hsnCode: '871200',
      weightGrams: 13900,
      isFeatured: false,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: '27.5T alloy-frame hardtail mountain bicycle with front suspension and Shimano gears.',
      description: 'Quick-release hubs and knobby all-terrain treads engineered for gravel trails and city rides.',
      warrantyInfo: 'Lifetime frame warranty',
      specifications: { Frame: '6061 Heat-Treated Alloy', Gears: '21-Speed Shimano' },
      images: ['/images/firefox-dominator-1.jpg', '/images/firefox-dominator-2.png'],
      variants: [
        { sku: 'FFX-CYC-DOM-27', title: '27.5T Frame / Matte Gunmetal', size: '27.5T', color: 'Matte Gunmetal', colorHex: '#334155', mrpPaise: 2599000, pricePaise: 2299000, costPricePaise: 1450000, stock: 7 },
      ],
    },
    {
      name: 'Firefox Drift Pro Hybrid Urban Road Cycle',
      slug: 'firefox-drift-pro-city-bike',
      skuPrefix: 'FFX-CYC-DRF',
      categorySlug: 'cycling-apparel',
      brandSlug: 'firefox',
      mrpPaise: 2399000,
      pricePaise: 2099000,
      costPricePaise: 1320000,
      gstRateBps: 1200,
      hsnCode: '871200',
      weightGrams: 12800,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Sleek 700C fast-rolling city hybrid engineered for urban endurance & morning tempo rides.',
      description: 'Upright commuter geometry paired with responsive dual disc brakes for city traffic.',
      warrantyInfo: 'Lifetime frame warranty',
      specifications: { WheelSize: '700C Alloy', Brakes: 'Dual Mechanical Disc' },
      images: ['/images/firefox-drift-1.jpg', '/images/firefox-drift-2.jpg'],
      variants: [
        { sku: 'FFX-CYC-DRF-700', title: '700C / Alpine Charcoal', size: '700C', color: 'Alpine Charcoal', colorHex: '#1F2937', mrpPaise: 2399000, pricePaise: 2099000, costPricePaise: 1320000, stock: 9 },
      ],
    },
    {
      name: 'Nivia In-Fold Ultralight Travel & Trekking Backpack',
      slug: 'nivia-infold-ultralight-backpack',
      skuPrefix: 'NIV-OUT-IFD',
      categorySlug: 'alpine-backpacks',
      brandSlug: 'nivia',
      mrpPaise: 69900,
      pricePaise: 49900,
      costPricePaise: 24000,
      gstRateBps: 1800,
      hsnCode: '420292',
      weightGrams: 260,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Packable 20L water-resistant trail daypack that folds into its own pocket.',
      description: 'Always ready for summit pushes, stadium day trips, and cabin carry-on packing.',
      warrantyInfo: '6-month zipper warranty',
      specifications: { Volume: '20 Liters Packable', Fabric: 'Ripstop Water-Repellent Nylon' },
      images: ['/images/nivia-infold-pack-1.jpg', '/images/nivia-infold-pack-2.jpg'],
      variants: [
        { sku: 'NIV-OUT-IFD-BLK', title: '20L / Charcoal Black', size: '20L', color: 'Charcoal Black', colorHex: '#18181B', mrpPaise: 69900, pricePaise: 49900, costPricePaise: 24000, stock: 38 },
      ],
    },
    {
      name: 'Boldfit Storm Breaker Mens Waterproof Trail Rainwear Set',
      slug: 'boldfit-storm-breaker-rainwear-set',
      skuPrefix: 'BF-OUT-RWR',
      categorySlug: 'expedition-tents-poles',
      brandSlug: 'boldfit',
      mrpPaise: 289900,
      pricePaise: 129900,
      costPricePaise: 64000,
      gstRateBps: 1200,
      hsnCode: '620193',
      weightGrams: 540,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: true,
      shortDescription: 'Seam-sealed hooded waterproof jacket & pant combo built for monsoon trails & rides.',
      description: 'Packable carrying pouch included with reflective piping for safe wet-weather visibility.',
      warrantyInfo: '6-month seam warranty',
      specifications: { Protection: 'Waterproof Seam-Taped Shell', Included: 'Jacket + Pant + Pouch' },
      images: ['/images/boldfit-rainwear-1.jpg', '/images/boldfit-rainwear-2.jpg'],
      variants: [
        { sku: 'BF-OUT-RWR-L', title: 'L / Matte Black & Blue', size: 'L', color: 'Black Blue', colorHex: '#1E3A8A', mrpPaise: 289900, pricePaise: 129900, costPricePaise: 64000, stock: 22 },
      ],
    },
    {
      name: 'Nivia Lords Tournament Breathable Cricket Jersey',
      slug: 'nivia-lords-cricket-jersey',
      skuPrefix: 'NIV-APP-LRD',
      categorySlug: 'compression-layers',
      brandSlug: 'nivia',
      mrpPaise: 99900,
      pricePaise: 75000,
      costPricePaise: 37000,
      gstRateBps: 1200,
      hsnCode: '610990',
      weightGrams: 190,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Quick-dry polyester jacquard test cricket polo with underarm ventilation panels.',
      description: 'Keeps batters and fielders cool across full-day sunny pitch sessions with zero cling.',
      warrantyInfo: '3-month stitch warranty',
      specifications: { Fabric: '100% Moisture-Wicking Polyester', Fit: 'Athletic Match Cut' },
      images: ['/images/nivia-jersey-1.jpg', '/images/nivia-jersey-2.jpg'],
      variants: [
        { sku: 'NIV-APP-LRD-L', title: 'L / Off-White Cream', size: 'L', color: 'Off-White', colorHex: '#F3F4F6', mrpPaise: 99900, pricePaise: 75000, costPricePaise: 37000, stock: 31 },
      ],
    },
    {
      name: 'Boldfit Womens High Neck Athletic Training Jacket',
      slug: 'boldfit-womens-high-neck-training-jacket',
      skuPrefix: 'BF-APP-WNJ',
      categorySlug: 'track-training-tops',
      brandSlug: 'boldfit',
      mrpPaise: 179900,
      pricePaise: 149900,
      costPricePaise: 72000,
      gstRateBps: 1200,
      hsnCode: '620293',
      weightGrams: 310,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: true,
      shortDescription: 'Four-way stretch sculpted athletic zip jacket with thumbholes and full zip collar.',
      description: 'Soft brushed breathable nylon blend engineered for morning track laps, yoga commutes, and studio warmth.',
      warrantyInfo: '6-month zipper warranty',
      specifications: { Fabric: '4-Way Stretch Poly-Elastane', Fit: 'Contoured Athletic' },
      images: ['/images/boldfit-training-jacket-1.jpg', '/images/boldfit-training-jacket-2.jpg'],
      variants: [
        { sku: 'BF-APP-WNJ-M', title: 'M / Obsidian Black', size: 'M', color: 'Obsidian Black', colorHex: '#151817', mrpPaise: 179900, pricePaise: 149900, costPricePaise: 72000, stock: 26 },
      ],
    },
    {
      name: 'Nivia Engraver High-Ankle Basketball Court Shoes',
      slug: 'nivia-engraver-basketball-shoes',
      skuPrefix: 'NIV-SHU-ENG',
      categorySlug: 'cross-training-shoes',
      brandSlug: 'nivia',
      mrpPaise: 264000,
      pricePaise: 210900,
      costPricePaise: 110000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 640,
      isFeatured: true,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Multi-directional traction outsole with cushioned ankle collar for explosive paint jumps.',
      description: 'TPU torsion shank prevents ankle roll on hard court landings while breathable fused mesh cools feet.',
      warrantyInfo: '3-month sole warranty',
      specifications: { AnkleCut: 'High Support Mid/Hi', Sole: 'Herringbone Court Grip' },
      images: ['/images/nivia-engraver-shoe-1.jpg', '/images/nivia-engraver-shoe-2.jpg'],
      variants: [
        { sku: 'NIV-SHU-ENG-UK9', title: 'UK 9 / White & Steel', size: 'UK 9', color: 'White Steel', colorHex: '#E5E7EB', mrpPaise: 264000, pricePaise: 210900, costPricePaise: 110000, stock: 19 },
      ],
    },
    {
      name: 'Nivia Dagger Mens Firm Ground Football Studs',
      slug: 'nivia-dagger-football-studs',
      skuPrefix: 'NIV-SHU-DGR',
      categorySlug: 'cross-training-shoes',
      brandSlug: 'nivia',
      mrpPaise: 192900,
      pricePaise: 159900,
      costPricePaise: 83000,
      gstRateBps: 1800,
      hsnCode: '640411',
      weightGrams: 540,
      isFeatured: false,
      isBestSeller: false,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Molded TPU conical & bladed cleats for crisp pitch acceleration on firm natural grass.',
      description: '3D-embossed synthetic upper provides accurate shooting spin and wet ball friction.',
      warrantyInfo: '3-month cleat sole warranty',
      specifications: { Outsole: 'TPU Dual-Density Studs', Collar: 'Dynamic Elastic Knit' },
      images: ['/images/nivia-dagger-studs-1.jpg', '/images/nivia-dagger-studs-2.jpg'],
      variants: [
        { sku: 'NIV-SHU-DGR-UK8', title: 'UK 8 / Matte Onyx', size: 'UK 8', color: 'Matte Onyx', colorHex: '#151817', mrpPaise: 192900, pricePaise: 159900, costPricePaise: 83000, stock: 23 },
      ],
    },
    {
      name: 'Nivia Radar 750ml Sports Squeeze Sipper Bottle',
      slug: 'nivia-radar-sipper-bottle',
      skuPrefix: 'NIV-ACC-RDR',
      categorySlug: 'hydration-recovery',
      brandSlug: 'nivia',
      mrpPaise: 39900,
      pricePaise: 34900,
      costPricePaise: 16000,
      gstRateBps: 1800,
      hsnCode: '392490',
      weightGrams: 130,
      isFeatured: false,
      isBestSeller: true,
      isTrending: false,
      isNewArrival: false,
      shortDescription: 'Squeezable BPA-free LDPE 750ml sideline bottle with one-hand push/pull hydration valve.',
      description: 'Built for instant halftime hydration during football, cricket nets, and cycling sessions.',
      warrantyInfo: 'Food-grade BPA free certified',
      specifications: { Capacity: '750 ml', Material: 'Food-Grade BPA-Free Polymer' },
      images: ['/images/nivia-radar-sipper-1.jpg', '/images/nivia-radar-sipper-2.jpg'],
      variants: [
        { sku: 'NIV-ACC-RDR-RED', title: '750ml / Crimson Red', size: '750ml', color: 'Crimson Red', colorHex: '#DC2626', mrpPaise: 39900, pricePaise: 34900, costPricePaise: 16000, stock: 75 },
      ],
    },
    {
      name: 'SS Mass Duffle Wheelie Full-Size Cricket Kitbag',
      slug: 'ss-mass-duffle-wheelie-kitbag',
      skuPrefix: 'SS-BAG-MDW',
      categorySlug: 'kit-bags-duffels',
      brandSlug: 'ss-cricket',
      mrpPaise: 269900,
      pricePaise: 224000,
      costPricePaise: 118000,
      gstRateBps: 1800,
      hsnCode: '420292',
      weightGrams: 2250,
      isFeatured: false,
      isBestSeller: false,
      isTrending: true,
      isNewArrival: true,
      shortDescription: 'Ergonomic padded duffle-wheelie hybrid with twin heavy wheels and dual external bat pockets.',
      description: 'Spacious main compartment houses pads, thigh guards, helmet, and clothes with front zippered shoe pocket.',
      warrantyInfo: '1-year wheel & handle warranty',
      specifications: { BatStorage: '2 External Padded Sleeves', Carrying: 'Backstraps + Tractor Wheels' },
      images: ['/images/ss-wheelie-kitbag-1.jpg', '/images/ss-wheelie-kitbag-2.jpg'],
      variants: [
        { sku: 'SS-BAG-MDW-STD', title: 'Senior Standard / Charcoal Red', size: 'Full Kit', color: 'Charcoal Red', colorHex: '#1F2937', mrpPaise: 269900, pricePaise: 224000, costPricePaise: 118000, stock: 17 },
      ],
    },
  ];

  const variantIdBySku = new Map<string, { id: string; sku: string; productId: string; pricePaise: number; mrpPaise: number; costPricePaise: number; gstRateBps: number; hsnCode: string; title: string; productName: string; imageUrl: string }>();

  const fortyFiveDaysAgo = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);

  for (const p of productsSeed) {
    const categoryId = categoryMap.get(p.categorySlug)!;
    const brandId = brandMap.get(p.brandSlug)!;

    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      update: {
        name: p.name,
        shortDescription: p.shortDescription,
        description: p.description,
        mrpPaise: p.mrpPaise,
        pricePaise: p.pricePaise,
        costPricePaise: p.costPricePaise,
        gstRateBps: p.gstRateBps,
        hsnCode: p.hsnCode,
        isFeatured: p.isFeatured,
        isBestSeller: p.isBestSeller,
        isTrending: p.isTrending,
        isNewArrival: p.isNewArrival,
        status: ProductStatus.PUBLISHED,
        specifications: p.specifications,
        sizeGuide: p.sizeGuide ?? undefined,
        warrantyInfo: p.warrantyInfo,
      },
      create: {
        name: p.name,
        slug: p.slug,
        skuPrefix: p.skuPrefix,
        shortDescription: p.shortDescription,
        description: p.description,
        specifications: p.specifications,
        sizeGuide: p.sizeGuide ?? undefined,
        warrantyInfo: p.warrantyInfo,
        categoryId,
        brandId,
        mrpPaise: p.mrpPaise,
        pricePaise: p.pricePaise,
        costPricePaise: p.costPricePaise,
        gstRateBps: p.gstRateBps,
        hsnCode: p.hsnCode,
        weightGrams: p.weightGrams,
        isFeatured: p.isFeatured,
        isBestSeller: p.isBestSeller,
        isTrending: p.isTrending,
        isNewArrival: p.isNewArrival,
        status: ProductStatus.PUBLISHED,
        ratingAvg: 4.8,
        reviewCount: 2,
      },
    });

    // Images (ensure refreshed cleanly)
    await prisma.productImage.deleteMany({ where: { productId: product.id } });
    await prisma.productImage.createMany({
      data: p.images.map((url, idx) => ({
        productId: product.id,
        url,
        altText: `${p.name} view ${idx + 1}`,
        sortOrder: idx,
        isPrimary: idx === 0,
      })),
    });

    for (const v of p.variants) {
      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          title: v.title,
          pricePaise: v.pricePaise,
          mrpPaise: v.mrpPaise,
          costPricePaise: v.costPricePaise,
          imageUrl: p.images[0],
        },
        create: {
          productId: product.id,
          sku: v.sku,
          title: v.title,
          size: v.size,
          color: v.color,
          colorHex: v.colorHex,
          weight: 'weight' in v ? v.weight : undefined,
          mrpPaise: v.mrpPaise,
          pricePaise: v.pricePaise,
          costPricePaise: v.costPricePaise,
          imageUrl: p.images[0],
        },
      });

      const inv = await prisma.inventory.upsert({
        where: { variantId: variant.id },
        update: {},
        create: {
          variantId: variant.id,
          quantityOnHand: v.stock,
          quantityReserved: 0,
          lowStockThreshold: 5,
          reorderPoint: 10,
          warehouseLocation: 'WH-MUM-01',
        },
      });

      const mvCount = await prisma.stockMovement.count({ where: { variantId: variant.id } });
      if (mvCount === 0 && v.stock > 0) {
        await prisma.stockMovement.create({
          data: {
            variantId: variant.id,
            inventoryId: inv.id,
            type: StockMovementType.STOCK_IN,
            quantityDelta: v.stock,
            balanceAfter: v.stock,
            referenceType: 'OPENING_BALANCE',
            reason: 'Initial warehouse opening inventory',
            performedById: superAdmin?.id ?? null,
            createdAt: fortyFiveDaysAgo,
          },
        });
      }

      variantIdBySku.set(v.sku, {
        id: variant.id,
        sku: v.sku,
        productId: product.id,
        pricePaise: variant.pricePaise,
        mrpPaise: variant.mrpPaise,
        costPricePaise: variant.costPricePaise,
        gstRateBps: product.gstRateBps,
        hsnCode: product.hsnCode,
        title: variant.title,
        productName: product.name,
        imageUrl: p.images[0]!,
      });
    }
  }

  // 8. Purchase Orders (demo baseline only outside production)
  const batVariant = variantIdBySku.get('SG-BAT-SC-SH-BLU')!;
  const shoeVariant = variantIdBySku.get('CMP-CRG-UK8-WHT')!;
  if (isDemoSeed && superAdmin) {
    const existingPo = await prisma.purchaseOrder.findUnique({ where: { poNumber: 'PO-2026-0001' } });
    if (!existingPo) {
      await prisma.purchaseOrder.create({
        data: {
          poNumber: 'PO-2026-0001',
          supplierId: supplier1.id,
          status: PurchaseOrderStatus.RECEIVED,
          expectedDate: fortyFiveDaysAgo,
          receivedDate: fortyFiveDaysAgo,
          subtotalPaise: 7200000,
          taxPaise: 864000,
          totalPaise: 8064000,
          notes: 'Q4 SG Super Club Meerut Batch',
          createdById: superAdmin.id,
          items: {
            create: [
              {
                variantId: batVariant.id,
                quantityOrdered: 10,
                quantityReceived: 10,
                unitCostPaise: 720000,
                totalPaise: 7200000,
              },
            ],
          },
        },
      });
    }

    const existingPo2 = await prisma.purchaseOrder.findUnique({ where: { poNumber: 'PO-2026-0002' } });
    if (!existingPo2) {
      await prisma.purchaseOrder.create({
        data: {
          poNumber: 'PO-2026-0002',
          supplierId: supplier2.id,
          status: PurchaseOrderStatus.ORDERED,
          expectedDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          subtotalPaise: 1620000,
          taxPaise: 291600,
          totalPaise: 1911600,
          notes: 'Restock Campus CR-GUIDE UK8/UK9/UK10',
          createdById: superAdmin.id,
          items: {
            create: [
              {
                variantId: shoeVariant.id,
                quantityOrdered: 10,
                quantityReceived: 0,
                unitCostPaise: 162000,
                totalPaise: 1620000,
              },
            ],
          },
        },
      });
    }
  }

  // 9. Coupons
  const now = new Date();
  const nextYear = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
  const couponsSeed = [
    {
      code: 'PLAY15',
      title: '15% Off Match & Trail Gear',
      description: 'Save 15% up to ₹1,500 on orders ₹2,499 and above.',
      type: CouponType.PERCENTAGE,
      value: 15,
      maxDiscountPaise: 150000,
      minOrderPaise: 249900,
      usageLimit: 500,
      perUserLimit: 3,
      startsAt: fortyFiveDaysAgo,
      expiresAt: nextYear,
    },
    {
      code: 'WELCOME500',
      title: '₹500 Off First Gear Kit',
      description: 'Flat ₹500 instant savings on orders above ₹2,999.',
      type: CouponType.FIXED_PAISE,
      value: 50000,
      maxDiscountPaise: 50000,
      minOrderPaise: 299900,
      usageLimit: 1000,
      perUserLimit: 1,
      startsAt: fortyFiveDaysAgo,
      expiresAt: nextYear,
    },
    {
      code: 'FREESHIP',
      title: 'Free Express Shipping',
      description: 'Zero delivery fees on orders ₹999+.',
      type: CouponType.FREE_SHIPPING,
      value: 0,
      minOrderPaise: 99900,
      usageLimit: 2000,
      perUserLimit: 5,
      startsAt: fortyFiveDaysAgo,
      expiresAt: nextYear,
    },
  ];

  for (const c of couponsSeed) {
    await prisma.coupon.upsert({
      where: { code: c.code },
      update: { title: c.title, description: c.description, isActive: true },
      create: c,
    });
  }

  // 10. Banners (verified high-resolution Pinterest editorial photography), Articles & Testimonials
  await prisma.banner.deleteMany({});
  await prisma.banner.createMany({
    data: [
      {
        title: 'Engineered For Every Indian Pitch & Trail',
        subtitle: 'Pro-grade SG & SS English willow cricket gear, AIFF Nivia footballs, and high-rebound Campus distance trainers.',
        badgeText: 'INDIA PRO DROP 2026',
        ctaText: 'Explore Pro Gear',
        ctaLink: '/shop',
        imageUrl: '/images/hero-alpine-run.jpg',
        placement: BannerPlacement.HERO_SLIDER,
        sortOrder: 1,
      },
      {
        title: 'Hand-Pressed English Willow. Match Ready.',
        subtitle: 'Authentic Meerut craft — 8+ straight grain clefts balanced for explosive sweet-spot rebound and tour pickup.',
        badgeText: 'CRICKET HERITAGE',
        ctaText: 'Shop Cricket',
        ctaLink: '/category/cricket',
        imageUrl: '/images/hero-cricket-pro.jpg',
        placement: BannerPlacement.HERO_SLIDER,
        sortOrder: 2,
      },
      {
        title: 'Train Without Compromise',
        subtitle: 'Boldfit adjustable dumbbells, non-marking court trainers, and indoor arena essentials for daily conditioning.',
        badgeText: 'COURT & GYM LAB',
        ctaText: 'Shop Training',
        ctaLink: '/category/gym',
        imageUrl: '/images/hero-training-studio.jpg',
        placement: BannerPlacement.HERO_SLIDER,
        sortOrder: 3,
      },
      {
        title: 'Use Code PLAY15 — Save 15% On Pro Kits',
        subtitle: 'Complimentary express shipping across India on orders over ₹1,999 with instant GST tax invoice.',
        badgeText: 'LIMITED SEASON OFFER',
        ctaText: 'Claim Offer',
        ctaLink: '/shop?sort=best_seller',
        imageUrl: '/images/campaign-spotlight.jpg',
        placement: BannerPlacement.CAMPAIGN_TOP,
        sortOrder: 1,
      },
    ],
  });

  const articlesSeed = [
    {
      title: 'How to Knock-In and Oil Your SG English Willow Cricket Bat',
      slug: 'how-to-knock-in-english-willow-bat',
      excerpt: 'Protect your sweet spot and prevent edge cracking with our workshop-tested 5-step knocking ritual.',
      content: 'Properly seasoning an SG or SS English willow blade compresses the surface fibers before facing leather deliveries. Start with two thin coats of raw linseed oil on the face and edges, allow 24 hours to cure horizontally, and spend 3-4 hours gently malleting around the edges before net sessions with an old leather ball.',
      coverImage: '/images/sg-super-club-bat-1.webp',
      categoryTag: 'Cricket Lab',
      authorName: 'Coach Vikram Rathore',
      readMinutes: 6,
    },
    {
      title: 'Choosing Road Running vs Court Trainers for Indian Surfaces',
      slug: 'carbon-plate-biomechanics-marathon-shoe',
      excerpt: 'Understand midsole EVA cushioning, drop height, and non-marking herringbone traction.',
      content: 'Indian road asphalt demands responsive heel-to-toe EVA damping like Campus CR-GUIDE for base mileage, whereas indoor wooden badminton and concrete tennis courts require Nivia Ray non-marking gum outsoles with reinforced lateral stability.',
      coverImage: '/images/campus-cr-guide-1.webp',
      categoryTag: 'Run Science',
      authorName: 'Dr. Meera Iyer',
      readMinutes: 5,
    },
    {
      title: 'Packing Your Nivia Ashtang Kit Bag for Match Day Travel',
      slug: 'packing-35l-pack-altitude-trail',
      excerpt: 'Separate wet boots, hydration bottles, and spare jerseys cleanly in one tournament carry.',
      content: 'Keep turf studs inside the ventilated shoe pocket and stash protein shakers in insulated side mesh sleeves so tournament travel stays light and organized.',
      coverImage: '/images/nivia-ashtang-backpack-1.jpg',
      categoryTag: 'Field Dispatch',
      authorName: 'Kabir Verma',
      readMinutes: 4,
    },
  ];

  for (const a of articlesSeed) {
    await prisma.article.upsert({
      where: { slug: a.slug },
      update: { title: a.title, excerpt: a.excerpt, content: a.content, coverImage: a.coverImage },
      create: a,
    });
  }

  const testimonialCount = await prisma.testimonial.count();
  if (testimonialCount === 0) {
    await prisma.testimonial.createMany({
      data: [
        {
          authorName: 'Aarav Deshmukh',
          authorRole: 'Ranji Club Batter, Pune',
          sport: 'Cricket',
          quote: 'My SG Super Club arrived balanced right at 1180g with clean straight grains. Effortless pickup from net session one.',
          rating: 5,
          sortOrder: 1,
        },
        {
          authorName: 'Priya Sharma',
          authorRole: '10K Pacer, Bengaluru',
          sport: 'Running',
          quote: 'Training daily in Campus CR-GUIDE across Cubbon Park and concrete loops. Super breathable mesh and cushioned heel transition.',
          rating: 5,
          sortOrder: 2,
        },
        {
          authorName: 'Rohan Kapoor',
          authorRole: 'State Academy Coach, Delhi',
          sport: 'Football',
          quote: 'Nivia Shining Star match balls handle wet turf and dusty university pitches without losing shape all season.',
          rating: 5,
          sortOrder: 3,
        },
      ],
    });
  }

  // 11. Realistic Demo Orders + Razorpay Payments + Shipments + Reviews (dev/test only)
  const existingOrders = await prisma.order.count();
  if (
    isDemoSeed &&
    existingOrders === 0 &&
    customer1 &&
    customer2 &&
    customer3 &&
    c1Address &&
    c2Address
  ) {
    const footballVar = variantIdBySku.get('NIV-FB-SS-S5-WHT')!;
    const racketVar = variantIdBySku.get('BF-BAD-PRO-4U-BLK')!;
    const packVar = variantIdBySku.get('NIV-BP-ASH-35-BLK')!;
    const flaskVar = variantIdBySku.get('BF-SHK-700-BLK')!;

    const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);

    const sampleOrders = [
      {
        orderNumber: 'SMS-ORD-2026-1001',
        invoiceNumber: 'SMS-INV-2026-1001',
        userId: customer1.id,
        address: c1Address,
        status: OrderStatus.DELIVERED,
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.RAZORPAY_UPI,
        createdAt: daysAgo(18),
        deliveredAt: daysAgo(14),
        isInterState: false,
        items: [{ v: batVariant, qty: 1 }, { v: flaskVar, qty: 2 }],
      },
      {
        orderNumber: 'SMS-ORD-2026-1002',
        invoiceNumber: 'SMS-INV-2026-1002',
        userId: customer2.id,
        address: c2Address,
        status: OrderStatus.DELIVERED,
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.RAZORPAY_CARD,
        createdAt: daysAgo(9),
        deliveredAt: daysAgo(5),
        isInterState: true,
        items: [{ v: shoeVariant, qty: 1 }, { v: packVar, qty: 1 }],
      },
      {
        orderNumber: 'SMS-ORD-2026-1003',
        invoiceNumber: 'SMS-INV-2026-1003',
        userId: customer3.id,
        address: c2Address,
        status: OrderStatus.SHIPPED,
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.RAZORPAY_NETBANKING,
        createdAt: daysAgo(2),
        isInterState: true,
        items: [{ v: racketVar, qty: 1 }, { v: footballVar, qty: 2 }],
      },
      {
        orderNumber: 'SMS-ORD-2026-1004',
        invoiceNumber: 'SMS-INV-2026-1004',
        userId: customer1.id,
        address: c1Address,
        status: OrderStatus.CONFIRMED,
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.RAZORPAY_UPI,
        createdAt: new Date(),
        isInterState: false,
        items: [{ v: packVar, qty: 1 }],
      },
    ];

    for (const o of sampleOrders) {
      let subtotalPaise = 0;
      let totalTaxPaise = 0;
      const itemInputs = o.items.map(({ v, qty }) => {
        const lineTotal = v.pricePaise * qty;
        const lineTax = Math.round((lineTotal * v.gstRateBps) / (10000 + v.gstRateBps));
        subtotalPaise += lineTotal;
        totalTaxPaise += lineTax;
        return {
          productId: v.productId,
          variantId: v.id,
          productName: v.productName,
          variantTitle: v.title,
          sku: v.sku,
          hsnCode: v.hsnCode,
          imageUrl: v.imageUrl,
          quantity: qty,
          unitMrpPaise: v.mrpPaise,
          unitPricePaise: v.pricePaise,
          unitCostPaise: v.costPricePaise,
          discountPaise: 0,
          gstRateBps: v.gstRateBps,
          taxPaise: lineTax,
          totalPaise: lineTotal,
        };
      });

      const cgstPaise = o.isInterState ? 0 : Math.floor(totalTaxPaise / 2);
      const sgstPaise = o.isInterState ? 0 : totalTaxPaise - cgstPaise;
      const igstPaise = o.isInterState ? totalTaxPaise : 0;

      const createdOrder = await prisma.order.create({
        data: {
          orderNumber: o.orderNumber,
          invoiceNumber: o.invoiceNumber,
          userId: o.userId,
          addressSnapshot: o.address as unknown as object,
          billingSnapshot: o.address as unknown as object,
          status: o.status,
          paymentStatus: o.paymentStatus,
          paymentMethod: o.paymentMethod,
          subtotalPaise,
          discountPaise: 0,
          shippingPaise: 0,
          cgstPaise,
          sgstPaise,
          igstPaise,
          taxPaise: totalTaxPaise,
          totalPaise: subtotalPaise,
          deliveredAt: o.deliveredAt,
          createdAt: o.createdAt,
          items: { create: itemInputs },
          statusHistory: {
            create: [
              { toStatus: OrderStatus.PENDING, note: 'Order created at checkout', createdAt: o.createdAt },
              { fromStatus: OrderStatus.PENDING, toStatus: o.status, note: `Updated to ${o.status}`, createdAt: o.createdAt },
            ],
          },
          payments: {
            create: {
              gateway: 'RAZORPAY',
              razorpayOrderId: `order_seed_${o.orderNumber}`,
              razorpayPaymentId: `pay_seed_${o.orderNumber}`,
              method: o.paymentMethod.replace('RAZORPAY_', '').toLowerCase(),
              amountPaise: subtotalPaise,
              status: GatewayPaymentStatus.CAPTURED,
              capturedAt: o.createdAt,
              createdAt: o.createdAt,
            },
          },
          shipment: {
            create: {
              provider: 'SHIPROCKET',
              awbCode: `SR${o.orderNumber.slice(-6)}IN`,
              courierName: 'BlueDart Surface Express',
              trackingUrl: `https://shiprocket.co/tracking/SR${o.orderNumber.slice(-6)}IN`,
              status:
                o.status === OrderStatus.DELIVERED
                  ? ShipmentStatus.DELIVERED
                  : o.status === OrderStatus.SHIPPED
                    ? ShipmentStatus.IN_TRANSIT
                    : ShipmentStatus.AWB_ASSIGNED,
              shippedAt: o.createdAt,
              deliveredAt: o.deliveredAt,
            },
          },
        },
      });

      // Record stock-out movement for sold quantities
      for (const { v, qty } of o.items) {
        const inv = await prisma.inventory.findUnique({ where: { variantId: v.id } });
        if (inv) {
          await prisma.stockMovement.create({
            data: {
              variantId: v.id,
              inventoryId: inv.id,
              type: StockMovementType.STOCK_OUT,
              quantityDelta: -qty,
              balanceAfter: inv.quantityOnHand,
              referenceType: 'ORDER',
              referenceId: createdOrder.id,
              reason: `Order ${o.orderNumber}`,
              createdAt: o.createdAt,
            },
          });
        }
      }
    }

    // Verified Reviews
    await prisma.review.createMany({
      data: [
        {
          productId: batVariant.productId,
          userId: customer1.id,
          rating: 5,
          title: 'Classic SG ping and clean straight grains',
          comment: 'Used this in two 40-over league matches. Sweet spot rebound is phenomenal and pickup feels lighter than scale weight.',
          isVerifiedPurchase: true,
          isApproved: true,
        },
        {
          productId: shoeVariant.productId,
          userId: customer2.id,
          rating: 5,
          title: 'Comfortable daily mileage runner',
          comment: 'Snappy forefoot transition and super breathable mesh upper in humid mornings.',
          isVerifiedPurchase: true,
          isApproved: true,
        },
      ],
    });
  }

  console.log('SM Sports seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
