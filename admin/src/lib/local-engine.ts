/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  SEED_ARTICLES,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORY_TREE,
  SEED_COUPONS,
  SEED_PRODUCTS,
} from './seed-catalog';

const ADMIN_STORAGE_KEY = 'sm_sports_standalone_admin_v1';

export class LocalAdminApiError extends Error {
  response: { status: number; data: { message: string } };
  constructor(status: number, message: string) {
    super(message);
    this.response = { status, data: { message } };
  }
}

interface AdminStaffAccount {
  id: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  role: { name: string; slug: string };
}

interface AdminState {
  currentAdminId: string | null;
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    parentId: string | null;
    parent: { name: string } | null;
  }>;
  brands: Array<{
    id: string;
    name: string;
    slug: string;
    country: string | null;
  }>;
  products: Array<{
    id: string;
    name: string;
    slug: string;
    skuPrefix: string;
    shortDescription: string;
    description: string;
    mrpPaise: number;
    pricePaise: number;
    costPricePaise: number;
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    categoryId: string;
    brandId: string;
    images: Array<{ id: string; url: string; sortOrder: number }>;
    variants: Array<{
      id: string;
      sku: string;
      title: string;
      pricePaise: number;
      costPricePaise: number;
      quantityOnHand: number;
      quantityReserved: number;
      quantityDamaged: number;
      lowStockThreshold: number;
      warehouseLocation: string;
    }>;
  }>;
  movements: Array<{
    id: string;
    variantId: string;
    sku: string;
    productName: string;
    type: string;
    quantityDelta: number;
    balanceAfter: number;
    reason: string;
    createdAt: string;
  }>;
  suppliers: Array<{
    id: string;
    name: string;
    code: string;
    contactName: string;
    phone: string;
    email: string;
  }>;
  purchaseOrders: Array<{
    id: string;
    poNumber: string;
    status: string;
    totalPaise: number;
    supplier: { name: string };
    items: Array<{ id: string; variantId: string; quantityOrdered: number; variant: { sku: string } }>;
  }>;
  customers: Array<{
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string;
    isActive: boolean;
    createdAt: string;
    addresses: Array<{ id: string; label: string; line1: string; city: string; postalCode: string }>;
  }>;
  orders: Array<{
    id: string;
    userId: string;
    orderNumber: string;
    invoiceNumber: string | null;
    status: string;
    paymentStatus: string;
    paymentMethod: string;
    subtotalPaise: number;
    discountPaise: number;
    shippingPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    totalPaise: number;
    createdAt: string;
    user: { email: string; firstName: string; lastName: string };
    shipment: { awbCode?: string | null; courierName?: string | null } | null;
    payments: Array<{ id: string; razorpayPaymentId?: string | null; status: string }>;
    items: Array<{
      productId: string;
      productName: string;
      sku: string;
      categoryName: string;
      quantity: number;
      unitPricePaise: number;
      costPricePaise: number;
      totalPaise: number;
    }>;
  }>;
  returns: Array<{
    id: string;
    returnNumber: string;
    reason: string;
    status: string;
    refundAmountPaise: number;
    order: { id: string; orderNumber: string };
    user: { email: string; firstName: string; lastName: string };
  }>;
  refunds: Array<{
    id: string;
    razorpayRefundId?: string | null;
    amountPaise: number;
    reason: string;
    status: string;
    order: { orderNumber: string };
  }>;
  coupons: Array<{
    id: string;
    code: string;
    title: string;
    type: 'PERCENTAGE' | 'FIXED_PAISE' | 'FREE_SHIPPING';
    value: number;
    minOrderPaise: number;
    usedCount: number;
    isActive: boolean;
  }>;
  banners: Array<{
    id: string;
    title: string;
    subtitle: string;
    placement: string;
    imageUrl: string;
  }>;
  articles: Array<{
    id: string;
    title: string;
    slug: string;
    excerpt: string;
    content: string;
    coverImage: string;
    categoryTag: string;
  }>;
  reviews: Array<{
    id: string;
    rating: number;
    title: string;
    comment: string;
    isApproved: boolean;
    product: { name: string };
    user: { email: string };
  }>;
  tickets: Array<{
    id: string;
    ticketNumber: string;
    subject: string;
    status: string;
    reply?: string;
    user: { email: string };
  }>;
  staff: AdminStaffAccount[];
  settings: {
    storeName: string;
    gstin: string;
    freeShippingThresholdPaise: number;
    flatShippingPaise: number;
    codEnabled: boolean;
  };
  auditLogs: Array<{
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    entityType: string;
    createdAt: string;
  }>;
  loginAudits: Array<{
    id: string;
    email: string;
    portal: string;
    success: boolean;
    reason?: string;
    createdAt: string;
  }>;
}

function createInitialAdminState(): AdminState {
  const categories: AdminState['categories'] = [];
  const catSlugToId = new Map<string, string>();
  const catSlugToName = new Map<string, string>();

  SEED_CATEGORY_TREE.forEach((c) => {
    const id = `cat_${c.slug}`;
    catSlugToId.set(c.slug, id);
    catSlugToName.set(c.slug, c.name);
    categories.push({ id, name: c.name, slug: c.slug, parentId: null, parent: null });
    c.children.forEach((ch) => {
      const chId = `cat_${ch.slug}`;
      catSlugToId.set(ch.slug, chId);
      catSlugToName.set(ch.slug, ch.name);
      categories.push({
        id: chId,
        name: ch.name,
        slug: ch.slug,
        parentId: id,
        parent: { name: c.name },
      });
    });
  });

  const brands: AdminState['brands'] = SEED_BRANDS.map((b) => ({
    id: `brd_${b.slug}`,
    name: b.name,
    slug: b.slug,
    country: b.country,
  }));

  const products: AdminState['products'] = SEED_PRODUCTS.map((p, idx) => ({
    id: `prd_${p.slug}`,
    name: p.name,
    slug: p.slug,
    skuPrefix: p.skuPrefix,
    shortDescription: p.shortDescription,
    description: p.description,
    mrpPaise: p.mrpPaise,
    pricePaise: p.pricePaise,
    costPricePaise: p.costPricePaise,
    status: 'PUBLISHED',
    categoryId: catSlugToId.get(p.categorySlug) ?? categories[0]!.id,
    brandId: `brd_${p.brandSlug}`,
    images: p.images.map((url, imgIdx) => ({
      id: `img_${p.slug}_${imgIdx}`,
      url,
      sortOrder: imgIdx,
    })),
    variants: p.variants.map((v) => ({
      id: `var_${v.sku.toLowerCase()}`,
      sku: v.sku,
      title: v.title,
      pricePaise: v.pricePaise,
      costPricePaise: v.costPricePaise,
      quantityOnHand: v.stock,
      quantityReserved: idx % 3 === 0 ? 2 : 0,
      quantityDamaged: idx % 9 === 0 ? 1 : 0,
      lowStockThreshold: 6,
      warehouseLocation: idx % 2 === 0 ? 'Pune Hub A1' : 'Mumbai Hub B2',
    })),
  }));

  const customers: AdminState['customers'] = [
    {
      id: 'usr_customer_arjun',
      email: 'arjun.mehta@example.com',
      firstName: 'Arjun',
      lastName: 'Mehta',
      phone: '9820456789',
      isActive: true,
      createdAt: new Date(Date.now() - 45 * 86400000).toISOString(),
      addresses: [
        {
          id: 'addr_1',
          label: 'Home',
          line1: 'Flat 402, Emerald Residency, Baner Road',
          city: 'Pune',
          postalCode: '411045',
        },
      ],
    },
    {
      id: 'usr_customer_priya',
      email: 'priya.sharma@example.com',
      firstName: 'Priya',
      lastName: 'Sharma',
      phone: '9880112233',
      isActive: true,
      createdAt: new Date(Date.now() - 18 * 86400000).toISOString(),
      addresses: [
        {
          id: 'addr_2',
          label: 'Studio',
          line1: '18 Indiranagar 100ft Road',
          city: 'Bengaluru',
          postalCode: '560038',
        },
      ],
    },
    {
      id: 'usr_customer_rohan',
      email: 'rohan.kapoor@example.com',
      firstName: 'Rohan',
      lastName: 'Kapoor',
      phone: '9811445566',
      isActive: true,
      createdAt: new Date(Date.now() - 7 * 86400000).toISOString(),
      addresses: [
        {
          id: 'addr_3',
          label: 'Academy',
          line1: 'D-12 Vasant Kunj Sports Complex',
          city: 'New Delhi',
          postalCode: '110070',
        },
      ],
    },
  ];

  const buildOrderFromProduct = (
    idx: number,
    cust: AdminState['customers'][number],
    daysAgo: number,
    status: string,
    paymentMethod: string,
    qty: number,
    isIgst: boolean,
  ): AdminState['orders'][number] => {
    const prod = SEED_PRODUCTS[idx % SEED_PRODUCTS.length]!;
    const variant = prod.variants[0]!;
    const lineTotal = variant.pricePaise * qty;
    const tax = Math.round((lineTotal * prod.gstRateBps) / (10000 + prod.gstRateBps));
    const ordNum = `SM-2026-${String(1001 + idx)}`;
    return {
      id: `ord_seed_${1001 + idx}`,
      userId: cust.id,
      orderNumber: ordNum,
      invoiceNumber: `INV-${ordNum}`,
      status,
      paymentStatus: status === 'CANCELLED' ? 'REFUNDED' : status === 'PENDING' ? 'PENDING' : 'CAPTURED',
      paymentMethod,
      subtotalPaise: lineTotal,
      discountPaise: 0,
      shippingPaise: 0,
      cgstPaise: isIgst ? 0 : Math.floor(tax / 2),
      sgstPaise: isIgst ? 0 : tax - Math.floor(tax / 2),
      igstPaise: isIgst ? tax : 0,
      totalPaise: lineTotal,
      createdAt: new Date(Date.now() - daysAgo * 86400000).toISOString(),
      user: { email: cust.email, firstName: cust.firstName, lastName: cust.lastName },
      shipment: status === 'PENDING' ? null : { awbCode: `BD7845${10 + idx}IN`, courierName: 'BlueDart Air' },
      payments: [{ id: `pay_${idx}`, razorpayPaymentId: `pay_rzp_${1001 + idx}`, status: status === 'CANCELLED' ? 'REFUNDED' : 'CAPTURED' }],
      items: [
        {
          productId: `prd_${prod.slug}`,
          productName: prod.name,
          sku: variant.sku,
          categoryName: catSlugToName.get(prod.categorySlug) ?? prod.categorySlug,
          quantity: qty,
          unitPricePaise: variant.pricePaise,
          costPricePaise: variant.costPricePaise,
          totalPaise: lineTotal,
        },
      ],
    };
  };

  const orders: AdminState['orders'] = [
    buildOrderFromProduct(0, customers[0]!, 1, 'DELIVERED', 'RAZORPAY_UPI', 1, false),
    buildOrderFromProduct(2, customers[1]!, 3, 'SHIPPED', 'RAZORPAY_CARD', 2, true),
    buildOrderFromProduct(4, customers[2]!, 5, 'DELIVERED', 'RAZORPAY_UPI', 1, true),
    buildOrderFromProduct(6, customers[0]!, 8, 'DELIVERED', 'RAZORPAY_NETBANKING', 1, false),
    buildOrderFromProduct(9, customers[1]!, 12, 'CONFIRMED', 'COD', 2, true),
    buildOrderFromProduct(12, customers[2]!, 19, 'DELIVERED', 'RAZORPAY_UPI', 1, true),
    buildOrderFromProduct(15, customers[0]!, 0, 'PENDING', 'RAZORPAY_WALLET', 1, false),
  ];

  const suppliers: AdminState['suppliers'] = [
    {
      id: 'sup_sg',
      name: 'Sanspareils Greenlands (SG Meerut)',
      code: 'SUP-SG-01',
      contactName: 'Rajeev Anand',
      phone: '9837011223',
      email: 'dispatch@sgcricket-partner.in',
    },
    {
      id: 'sup_nivia',
      name: 'Freewill Sports Pvt Ltd (Nivia Jalandhar)',
      code: 'SUP-NIV-02',
      contactName: 'Harpreet Gill',
      phone: '9814055667',
      email: 'supply@nivia-partner.in',
    },
    {
      id: 'sup_boldfit',
      name: 'Boldfit Fitness India Pvt Ltd',
      code: 'SUP-BLD-03',
      contactName: 'Karan Shah',
      phone: '9900233445',
      email: 'b2b@boldfit-partner.in',
    },
  ];

  const firstVar = products[0]!.variants[0]!;
  const secondVar = products[2]!.variants[0]!;

  const staff: AdminStaffAccount[] = [
    {
      id: 'usr_admin_super',
      email: 'superadmin@smsports.in',
      password: 'Admin@12345',
      firstName: 'Vikram',
      lastName: 'Desai',
      twoFactorEnabled: false,
      role: { name: 'Super Admin', slug: 'SUPER_ADMIN' },
    },
    {
      id: 'usr_admin_mgr',
      email: 'manager@smsports.in',
      password: 'Admin@12345',
      firstName: 'Neha',
      lastName: 'Kulkarni',
      twoFactorEnabled: false,
      role: { name: 'Inventory & Order Manager', slug: 'PRODUCT_MANAGER' },
    },
  ];

  return {
    currentAdminId: null,
    categories,
    brands,
    products,
    movements: [
      {
        id: 'mov_1',
        variantId: firstVar.id,
        sku: firstVar.sku,
        productName: products[0]!.name,
        type: 'STOCK_IN',
        quantityDelta: 12,
        balanceAfter: firstVar.quantityOnHand,
        reason: 'Opening Pune Hub inventory intake',
        createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
      {
        id: 'mov_2',
        variantId: secondVar.id,
        sku: secondVar.sku,
        productName: products[2]!.name,
        type: 'STOCK_OUT',
        quantityDelta: -2,
        balanceAfter: secondVar.quantityOnHand,
        reason: 'Fulfilled Order SM-2026-1003',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
    suppliers,
    purchaseOrders: [
      {
        id: 'po_101',
        poNumber: 'PO-2026-041',
        status: 'ORDERED',
        totalPaise: 12500000,
        supplier: { name: suppliers[0]!.name },
        items: [{ id: 'poi_1', variantId: firstVar.id, quantityOrdered: 10, variant: { sku: firstVar.sku } }],
      },
    ],
    customers,
    orders,
    returns: [
      {
        id: 'ret_seed_1',
        returnNumber: 'RET-104',
        reason: 'Size / Fit Exchange (UK 8 -> UK 9)',
        status: 'REQUESTED',
        refundAmountPaise: orders[1]!.totalPaise,
        order: { id: orders[1]!.id, orderNumber: orders[1]!.orderNumber },
        user: orders[1]!.user,
      },
    ],
    refunds: [
      {
        id: 'rf_seed_1',
        razorpayRefundId: 'rfnd_seed_9021',
        amountPaise: 189900,
        reason: 'Partial grip accessory adjustment',
        status: 'PROCESSED',
        order: { orderNumber: orders[0]!.orderNumber },
      },
    ],
    coupons: SEED_COUPONS.map((c) => ({
      id: c.id,
      code: c.code,
      title: c.title,
      type: c.type,
      value: c.value,
      minOrderPaise: c.minOrderPaise,
      usedCount: c.usedCount,
      isActive: c.isActive,
    })),
    banners: SEED_BANNERS.map((b) => ({
      id: b.id,
      title: b.title,
      subtitle: b.subtitle,
      placement: b.placement,
      imageUrl: b.imageUrl,
    })),
    articles: SEED_ARTICLES.map((a) => ({
      id: a.id,
      title: a.title,
      slug: a.slug,
      excerpt: a.excerpt,
      content: a.content,
      coverImage: a.coverImage,
      categoryTag: a.categoryTag,
    })),
    reviews: [
      {
        id: 'rev_adm_1',
        rating: 5,
        title: 'Clean 9-grain willow balance',
        comment: 'Feels super balanced in hand and ping right out of knocking.',
        isApproved: true,
        product: { name: products[0]!.name },
        user: { email: customers[0]!.email },
      },
      {
        id: 'rev_adm_2',
        rating: 4,
        title: 'Great grip on artificial grass turf',
        comment: 'Zero air leak after 3 weeks of rainy training.',
        isApproved: false,
        product: { name: products[4]!.name },
        user: { email: customers[2]!.email },
      },
    ],
    tickets: [
      {
        id: 'tkt_adm_1',
        ticketNumber: 'SM-TKT-209',
        subject: 'Requesting GSTIN update on Order SM-2026-1003',
        status: 'OPEN',
        user: { email: customers[1]!.email },
      },
    ],
    staff,
    settings: {
      storeName: 'SM Sports India',
      gstin: '27AADCS1234F1Z5',
      freeShippingThresholdPaise: 199900,
      flatShippingPaise: 9900,
      codEnabled: true,
    },
    auditLogs: [
      {
        id: 'aud_1',
        actorEmail: 'superadmin@smsports.in',
        actorRole: 'SUPER_ADMIN',
        action: 'CATALOG_INITIALIZED',
        entityType: 'SYSTEM',
        createdAt: new Date(Date.now() - 3600000).toISOString(),
      },
    ],
    loginAudits: [
      {
        id: 'la_1',
        email: 'superadmin@smsports.in',
        portal: 'ADMIN',
        success: true,
        createdAt: new Date(Date.now() - 3600000).toISOString(),
      },
    ],
  };
}

function loadAdminState(): AdminState {
  if (typeof window === 'undefined') return createInitialAdminState();
  try {
    const raw = window.localStorage.getItem(ADMIN_STORAGE_KEY);
    if (!raw) {
      const init = createInitialAdminState();
      window.localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(init));
      return init;
    }
    const parsed = JSON.parse(raw) as Partial<AdminState>;
    const base = createInitialAdminState();
    return {
      ...base,
      ...parsed,
      staff: parsed.staff?.length ? parsed.staff : base.staff,
    };
  } catch {
    return createInitialAdminState();
  }
}

function saveAdminState(state: AdminState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota overflow
  }
}

function resolveAdminActor(state: AdminState): AdminStaffAccount | null {
  if (state.currentAdminId) {
    return state.staff.find((s) => s.id === state.currentAdminId) ?? null;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('sm-sports-admin-auth');
      if (raw) {
        const parsed = JSON.parse(raw) as { state?: { user?: { id?: string } } };
        const id = parsed?.state?.user?.id;
        if (id) {
          return state.staff.find((s) => s.id === id) ?? state.staff[0]!;
        }
      }
    } catch {
      // Ignore parse error
    }
  }
  return null;
}

function logAudit(state: AdminState, action: string, entityType: string) {
  const actor = resolveAdminActor(state) ?? state.staff[0]!;
  state.auditLogs.unshift({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    actorEmail: actor.email,
    actorRole: actor.role.slug,
    action,
    entityType,
    createdAt: new Date().toISOString(),
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || '/images/sg-super-club-bat-1.webp'));
    reader.onerror = () => resolve('/images/sg-super-club-bat-1.webp');
    reader.readAsDataURL(file);
  });
}

function computeRevenueAnalytics(state: AdminState, granularity: string, fromStr?: string, toStr?: string) {
  const fromTs = fromStr ? new Date(fromStr).getTime() : 0;
  const toTs = toStr ? new Date(toStr).getTime() + 86400000 : Infinity;

  const filteredOrders = state.orders.filter((o) => {
    if (o.status === 'CANCELLED') return false;
    const t = new Date(o.createdAt).getTime();
    return t >= fromTs && t <= toTs;
  });

  const bucketCount = granularity === 'daily' ? 7 : granularity === 'weekly' ? 6 : granularity === 'quarterly' ? 4 : granularity === 'yearly' ? 3 : 6;
  const periodLabels =
    granularity === 'daily'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : granularity === 'weekly'
        ? ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6']
        : granularity === 'quarterly'
          ? ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026']
          : granularity === 'yearly'
            ? ['2024', '2025', '2026']
            : ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const totalOrderRev = filteredOrders.reduce((s, o) => s + o.totalPaise, 0) || 450000;
  const weights = [0.62, 0.74, 0.69, 0.85, 0.94, 1.0, 1.08];
  const series = Array.from({ length: bucketCount }).map((_, idx) => {
    const label = periodLabels[idx % periodLabels.length]!;
    const rev =
      idx === bucketCount - 1
        ? totalOrderRev
        : Math.round((totalOrderRev / Math.max(1, bucketCount - 1)) * (weights[idx % weights.length]!));
    return {
      period: label,
      revenuePaise: rev,
      profitPaise: Math.round(rev * 0.34),
      ordersCount: idx === bucketCount - 1 ? filteredOrders.length : Math.max(2, Math.round(filteredOrders.length * weights[idx % weights.length]!)),
    };
  });

  const prodMap = new Map<string, { productId: string; productName: string; unitsSold: number; revenuePaise: number }>();
  const catMap = new Map<string, { categoryName: string; revenuePaise: number; unitsSold: number }>();
  const brandMap = new Map<string, { brandName: string; revenuePaise: number; unitsSold: number }>();
  const payMap = new Map<string, { method: string; revenuePaise: number; count: number }>();

  for (const o of filteredOrders) {
    const payEntry = payMap.get(o.paymentMethod) ?? { method: o.paymentMethod, revenuePaise: 0, count: 0 };
    payEntry.revenuePaise += o.totalPaise;
    payEntry.count += 1;
    payMap.set(o.paymentMethod, payEntry);

    for (const item of o.items) {
      const pEntry = prodMap.get(item.productId) ?? {
        productId: item.productId,
        productName: item.productName,
        unitsSold: 0,
        revenuePaise: 0,
      };
      pEntry.unitsSold += item.quantity;
      pEntry.revenuePaise += item.totalPaise;
      prodMap.set(item.productId, pEntry);

      const cEntry = catMap.get(item.categoryName) ?? { categoryName: item.categoryName, revenuePaise: 0, unitsSold: 0 };
      cEntry.unitsSold += item.quantity;
      cEntry.revenuePaise += item.totalPaise;
      catMap.set(item.categoryName, cEntry);

      const prod = state.products.find((pr) => pr.id === item.productId);
      const bName = state.brands.find((br) => br.id === prod?.brandId)?.name ?? 'SM Partner';
      const bEntry = brandMap.get(bName) ?? { brandName: bName, revenuePaise: 0, unitsSold: 0 };
      bEntry.unitsSold += item.quantity;
      bEntry.revenuePaise += item.totalPaise;
      brandMap.set(bName, bEntry);
    }
  }

  const custSpend = state.customers
    .map((c) => {
      const cOrders = filteredOrders.filter((o) => o.userId === c.id);
      return {
        userId: c.id,
        name: `${c.firstName} ${c.lastName}`,
        email: c.email,
        ordersCount: cOrders.length,
        totalSpentPaise: cOrders.reduce((s, o) => s + o.totalPaise, 0),
      };
    })
    .sort((a, b) => b.totalSpentPaise - a.totalSpentPaise);

  return {
    granularity,
    series,
    productRevenue: Array.from(prodMap.values()).sort((a, b) => b.revenuePaise - a.revenuePaise),
    categoryRevenue: Array.from(catMap.values()).sort((a, b) => b.revenuePaise - a.revenuePaise),
    brandRevenue: Array.from(brandMap.values()).sort((a, b) => b.revenuePaise - a.revenuePaise),
    paymentMethods: Array.from(payMap.values()),
    customerAnalysis: {
      repeatCustomersCount: custSpend.filter((c) => c.ordersCount > 1).length,
      topCustomers: custSpend,
    },
  };
}

function buildCsvBlob(headers: string[], rows: Array<Array<string | number>>, format: string): Blob {
  const sep = format === 'xlsx' ? '\t' : ',';
  const esc = (val: string | number) => {
    const s = String(val ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(sep), ...rows.map((r) => r.map(esc).join(sep))].join('\r\n');
  return new Blob([csv], {
    type: format === 'xlsx' ? 'application/vnd.ms-excel;charset=utf-8' : 'text/csv;charset=utf-8',
  });
}

function buildMinimalPdfBlob(lines: string[]): Blob {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const streamLines = ['BT', '/F1 11 Tf', '48 770 Td', '15 TL'];
  lines.forEach((line, idx) => {
    const clean = line.replace(/[^\x20-\x7E]/g, ' ');
    if (idx === 0) streamLines.push(`(${esc(clean)}) Tj`);
    else streamLines.push(`T* (${esc(clean)}) Tj`);
  });
  streamLines.push('ET');
  const stream = streamLines.join('\n');

  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj\n',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const o of objs) {
    offsets.push(body.length);
    body += o;
  }
  const xrefPos = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    body += `${String(offsets[i]!).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new Blob([body], { type: 'application/pdf' });
}

export async function localAdminRequest<T = any>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  body?: any,
): Promise<{ data: T }> {
  const [pathname = '', qs = ''] = url.split('?');
  const params = new URLSearchParams(qs || '');
  const state = loadAdminState();

  // Admin Authentication
  if (method === 'POST' && pathname === '/auth/admin/login') {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    if (email === 'arjun.mehta@example.com' || email.includes('@example.com')) {
      state.loginAudits.unshift({
        id: `la_${Date.now()}`,
        email,
        portal: 'ADMIN',
        success: false,
        reason: 'Customer role forbidden on admin portal',
        createdAt: new Date().toISOString(),
      });
      saveAdminState(state);
      throw new LocalAdminApiError(403, 'Customers cannot access the admin portal.');
    }
    const staff = state.staff.find((s) => s.email.toLowerCase() === email);
    if (!staff || staff.password !== password) {
      state.loginAudits.unshift({
        id: `la_${Date.now()}`,
        email,
        portal: 'ADMIN',
        success: false,
        reason: 'Invalid credentials',
        createdAt: new Date().toISOString(),
      });
      saveAdminState(state);
      throw new LocalAdminApiError(401, 'Invalid admin email or password.');
    }
    if (staff.twoFactorEnabled && !body?.totpCode) {
      throw new LocalAdminApiError(401, '2FA verification code required');
    }
    state.currentAdminId = staff.id;
    state.loginAudits.unshift({
      id: `la_${Date.now()}`,
      email: staff.email,
      portal: 'ADMIN',
      success: true,
      createdAt: new Date().toISOString(),
    });
    saveAdminState(state);
    return {
      data: {
        user: {
          id: staff.id,
          email: staff.email,
          firstName: staff.firstName,
          lastName: staff.lastName,
          roleSlug: staff.role.slug,
        },
        accessToken: `admin_jwt_${staff.id}_${Date.now()}`,
        refreshToken: `admin_ref_${staff.id}`,
      } as unknown as T,
    };
  }

  if (method === 'POST' && pathname === '/auth/logout') {
    state.currentAdminId = null;
    saveAdminState(state);
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'POST' && pathname === '/auth/refresh') {
    return {
      data: {
        accessToken: `admin_jwt_${Date.now()}`,
        refreshToken: `admin_ref_${Date.now()}`,
      } as unknown as T,
    };
  }

  if (method === 'POST' && pathname === '/auth/2fa/setup') {
    const actor = resolveAdminActor(state) ?? state.staff[0]!;
    const secret = 'JBSWY3DPEHPK3PXP';
    actor.twoFactorSecret = secret;
    saveAdminState(state);
    return {
      data: {
        secret,
        otpauthUrl: `otpauth://totp/SM%20Sports:${encodeURIComponent(actor.email)}?secret=${secret}`,
      } as unknown as T,
    };
  }

  if (method === 'POST' && pathname === '/auth/2fa/enable') {
    const code = String(body?.code ?? '').trim();
    if (!/^\d{6}$/.test(code)) {
      throw new LocalAdminApiError(400, 'Enter a valid 6-digit TOTP code.');
    }
    const actor = resolveAdminActor(state) ?? state.staff[0]!;
    actor.twoFactorEnabled = true;
    logAudit(state, 'ADMIN_2FA_ENABLED', 'USER');
    saveAdminState(state);
    return { data: { enabled: true } as unknown as T };
  }

  // Executive Analytics Overview & Revenue
  if (method === 'GET' && pathname === '/admin/analytics/overview') {
    const activeOrders = state.orders.filter((o) => o.status !== 'CANCELLED');
    const totalRev = activeOrders.reduce((s, o) => s + o.totalPaise, 0);
    const totalCost = activeOrders.reduce(
      (s, o) => s + o.items.reduce((is, it) => is + it.costPricePaise * it.quantity, 0),
      0,
    );
    const now = Date.now();
    const dailyRev = activeOrders
      .filter((o) => now - new Date(o.createdAt).getTime() <= 2 * 86400000)
      .reduce((s, o) => s + o.totalPaise, 0);
    const monthlyRev = activeOrders
      .filter((o) => now - new Date(o.createdAt).getTime() <= 30 * 86400000)
      .reduce((s, o) => s + o.totalPaise, 0);

    const allVariants = state.products.flatMap((p) => p.variants);
    const lowStockCount = allVariants.filter(
      (v) => v.quantityOnHand - v.quantityReserved > 0 && v.quantityOnHand - v.quantityReserved <= v.lowStockThreshold,
    ).length;
    const outOfStockCount = allVariants.filter((v) => v.quantityOnHand - v.quantityReserved <= 0).length;

    return {
      data: {
        totalRevenuePaise: totalRev,
        dailyRevenuePaise: dailyRev,
        monthlyRevenuePaise: monthlyRev,
        yearlyRevenuePaise: totalRev,
        totalOrders: state.orders.length,
        completedOrders: state.orders.filter((o) => o.status === 'DELIVERED').length,
        pendingOrders: state.orders.filter((o) => ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(o.status)).length,
        cancelledOrders: state.orders.filter((o) => o.status === 'CANCELLED').length,
        totalCustomers: state.customers.length,
        newCustomersThisMonth: state.customers.filter((c) => now - new Date(c.createdAt).getTime() <= 30 * 86400000).length,
        totalProducts: state.products.length,
        totalUnitsSold: activeOrders.reduce((s, o) => s + o.items.reduce((is, it) => is + it.quantity, 0), 0),
        lowStockCount,
        outOfStockCount,
        refundAmountPaise: state.refunds.reduce((s, r) => s + r.amountPaise, 0),
        averageOrderValuePaise: activeOrders.length ? Math.round(totalRev / activeOrders.length) : 0,
        estimatedProfitPaise: Math.max(0, totalRev - totalCost),
      } as unknown as T,
    };
  }

  if (method === 'GET' && pathname === '/admin/analytics/revenue') {
    const granularity = params.get('granularity') || 'monthly';
    return {
      data: computeRevenueAnalytics(state, granularity, params.get('from') || undefined, params.get('to') || undefined) as unknown as T,
    };
  }

  if (method === 'GET' && pathname === '/admin/analytics/export') {
    const granularity = params.get('granularity') || 'monthly';
    const format = params.get('format') || 'csv';
    const rev = computeRevenueAnalytics(state, granularity, params.get('from') || undefined, params.get('to') || undefined);
    const blob = buildCsvBlob(
      ['Period', 'Revenue (INR)', 'Est. Profit (INR)', 'Orders'],
      rev.series.map((s) => [s.period, (s.revenuePaise / 100).toFixed(2), (s.profitPaise / 100).toFixed(2), s.ordersCount]),
      format,
    );
    return { data: blob as unknown as T };
  }

  // Monthly Product & GST Reports
  if (method === 'GET' && pathname === '/admin/reports/monthly-products') {
    const month = params.get('month') || new Date().toISOString().slice(0, 7);
    const rows = state.products.map((p) => {
      const cat = state.categories.find((c) => c.id === p.categoryId);
      const closing = p.variants.reduce((s, v) => s + v.quantityOnHand, 0);
      const unitsSold = state.orders
        .filter((o) => o.status !== 'CANCELLED')
        .flatMap((o) => o.items)
        .filter((i) => i.productId === p.id)
        .reduce((s, i) => s + i.quantity, 0);
      const returnedUnits = state.returns
        .filter((r) => state.orders.find((o) => o.id === r.order.id)?.items.some((i) => i.productId === p.id))
        .length;
      const grossSalesPaise = unitsSold * p.pricePaise;
      const discountsPaise = Math.round(grossSalesPaise * 0.05);
      const netSalesPaise = Math.max(0, grossSalesPaise - discountsPaise);
      const costOfGoodsPaise = unitsSold * p.costPricePaise;
      return {
        productId: p.id,
        productName: p.name,
        sku: p.variants[0]?.sku ?? p.skuPrefix,
        categoryName: cat?.name ?? 'Sports Gear',
        openingStock: closing + unitsSold,
        unitsSold,
        returnedUnits,
        closingStock: closing,
        grossSalesPaise,
        discountsPaise,
        netSalesPaise,
        costOfGoodsPaise,
        estimatedProfitPaise: Math.max(0, netSalesPaise - costOfGoodsPaise),
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        unitsSold: acc.unitsSold + r.unitsSold,
        returnedUnits: acc.returnedUnits + r.returnedUnits,
        grossSalesPaise: acc.grossSalesPaise + r.grossSalesPaise,
        discountsPaise: acc.discountsPaise + r.discountsPaise,
        netSalesPaise: acc.netSalesPaise + r.netSalesPaise,
        costOfGoodsPaise: acc.costOfGoodsPaise + r.costOfGoodsPaise,
        estimatedProfitPaise: acc.estimatedProfitPaise + r.estimatedProfitPaise,
      }),
      {
        unitsSold: 0,
        returnedUnits: 0,
        grossSalesPaise: 0,
        discountsPaise: 0,
        netSalesPaise: 0,
        costOfGoodsPaise: 0,
        estimatedProfitPaise: 0,
      },
    );

    return { data: { month, rows, totals } as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/reports/monthly-products/export') {
    const month = params.get('month') || new Date().toISOString().slice(0, 7);
    const format = params.get('format') || 'csv';
    const report = (await localAdminRequest<any>('GET', `/admin/reports/monthly-products?month=${month}`)).data;
    const blob = buildCsvBlob(
      ['Product', 'SKU', 'Category', 'Opening', 'Sold', 'Returned', 'Closing', 'Net Sales (INR)', 'Profit (INR)'],
      report.rows.map((r: any) => [
        r.productName,
        r.sku,
        r.categoryName,
        r.openingStock,
        r.unitsSold,
        r.returnedUnits,
        r.closingStock,
        (r.netSalesPaise / 100).toFixed(2),
        (r.estimatedProfitPaise / 100).toFixed(2),
      ]),
      format,
    );
    return { data: blob as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/reports/gst') {
    const month = params.get('month') || new Date().toISOString().slice(0, 7);
    const invOrders = state.orders.filter((o) => o.status !== 'CANCELLED');
    const summary = invOrders.reduce(
      (acc, o) => {
        const tax = o.cgstPaise + o.sgstPaise + o.igstPaise;
        return {
          invoiceCount: acc.invoiceCount + 1,
          taxablePaise: acc.taxablePaise + (o.totalPaise - tax),
          cgstPaise: acc.cgstPaise + o.cgstPaise,
          sgstPaise: acc.sgstPaise + o.sgstPaise,
          igstPaise: acc.igstPaise + o.igstPaise,
          totalTaxPaise: acc.totalTaxPaise + tax,
          totalGrossPaise: acc.totalGrossPaise + o.totalPaise,
        };
      },
      { invoiceCount: 0, taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, totalTaxPaise: 0, totalGrossPaise: 0 },
    );
    return {
      data: {
        month,
        summary,
        invoices: invOrders.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          invoiceNumber: o.invoiceNumber,
          createdAt: o.createdAt,
          cgstPaise: o.cgstPaise,
          sgstPaise: o.sgstPaise,
          igstPaise: o.igstPaise,
          totalPaise: o.totalPaise,
        })),
      } as unknown as T,
    };
  }

  // Categories & Brands
  if (method === 'GET' && pathname === '/admin/categories') {
    const rows = state.categories.map((c) => ({
      ...c,
      _count: {
        products: state.products.filter((p) => p.categoryId === c.id).length,
        children: state.categories.filter((ch) => ch.parentId === c.id).length,
      },
    }));
    return { data: rows as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/categories') {
    const pCat = body?.parentId ? state.categories.find((c) => c.id === body.parentId) : null;
    const created = {
      id: `cat_${Date.now()}`,
      name: String(body?.name ?? 'Category'),
      slug: String(body?.slug ?? `cat-${Date.now()}`),
      parentId: pCat?.id ?? null,
      parent: pCat ? { name: pCat.name } : null,
    };
    state.categories.unshift(created);
    logAudit(state, 'CREATE_CATEGORY', 'CATEGORY');
    saveAdminState(state);
    return { data: created as unknown as T };
  }

  if (method === 'DELETE' && pathname.startsWith('/admin/categories/')) {
    const id = pathname.replace('/admin/categories/', '');
    state.categories = state.categories.filter((c) => c.id !== id);
    logAudit(state, 'DELETE_CATEGORY', 'CATEGORY');
    saveAdminState(state);
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/brands') {
    const rows = state.brands.map((b) => ({
      ...b,
      _count: { products: state.products.filter((p) => p.brandId === b.id).length },
    }));
    return { data: rows as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/brands') {
    const created = {
      id: `brd_${Date.now()}`,
      name: String(body?.name ?? 'Brand'),
      slug: String(body?.slug ?? `brand-${Date.now()}`),
      country: body?.country ? String(body.country) : 'India',
    };
    state.brands.unshift(created);
    logAudit(state, 'CREATE_BRAND', 'BRAND');
    saveAdminState(state);
    return { data: created as unknown as T };
  }

  if (method === 'DELETE' && pathname.startsWith('/admin/brands/')) {
    const id = pathname.replace('/admin/brands/', '');
    state.brands = state.brands.filter((b) => b.id !== id);
    logAudit(state, 'DELETE_BRAND', 'BRAND');
    saveAdminState(state);
    return { data: { ok: true } as unknown as T };
  }

  // Products CRUD + Image Management
  if (method === 'GET' && pathname === '/admin/products') {
    const search = params.get('search')?.trim().toLowerCase() ?? '';
    const statusFilter = params.get('status') ?? '';
    const items = state.products
      .filter((p) => {
        if (statusFilter && p.status !== statusFilter) return false;
        if (search && !p.name.toLowerCase().includes(search) && !p.skuPrefix.toLowerCase().includes(search)) return false;
        return true;
      })
      .map((p) => ({
        ...p,
        category: {
          id: p.categoryId,
          name: state.categories.find((c) => c.id === p.categoryId)?.name ?? 'Sports Gear',
        },
        brand: {
          id: p.brandId,
          name: state.brands.find((b) => b.id === p.brandId)?.name ?? 'SM Sports',
        },
        variants: p.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          title: v.title,
          pricePaise: v.pricePaise,
          inventory: { quantityOnHand: v.quantityOnHand, quantityReserved: v.quantityReserved },
        })),
      }));
    return { data: { items } as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/products') {
    const pId = `prd_${Date.now()}`;
    const vList = (body?.variants ?? [
      { sku: `${body?.skuPrefix || 'SM'}-STD`, title: 'Standard', pricePaise: body?.pricePaise ?? 199900, costPricePaise: body?.costPricePaise ?? 99900, initialStock: 20 },
    ]).map((v: any, idx: number) => ({
      id: `var_${Date.now()}_${idx}`,
      sku: String(v.sku),
      title: String(v.title || 'Standard'),
      pricePaise: Number(v.pricePaise ?? body?.pricePaise ?? 199900),
      costPricePaise: Number(v.costPricePaise ?? body?.costPricePaise ?? 99900),
      quantityOnHand: Number(v.initialStock ?? 20),
      quantityReserved: 0,
      quantityDamaged: 0,
      lowStockThreshold: 5,
      warehouseLocation: 'Pune Hub A1',
    }));

    const created = {
      id: pId,
      name: String(body?.name ?? 'New Sports Gear'),
      slug: String(body?.slug ?? `product-${Date.now()}`),
      skuPrefix: String(body?.skuPrefix ?? 'SM-PRO'),
      shortDescription: String(body?.shortDescription ?? ''),
      description: String(body?.description ?? ''),
      mrpPaise: Number(body?.mrpPaise ?? 249900),
      pricePaise: Number(body?.pricePaise ?? 199900),
      costPricePaise: Number(body?.costPricePaise ?? 99900),
      status: 'PUBLISHED' as const,
      categoryId: String(body?.categoryId ?? state.categories[0]?.id ?? ''),
      brandId: String(body?.brandId ?? state.brands[0]?.id ?? ''),
      images: (body?.imageUrls ?? ['/images/sg-super-club-bat-1.webp']).map((url: string, idx: number) => ({
        id: `img_${Date.now()}_${idx}`,
        url,
        sortOrder: idx,
      })),
      variants: vList,
    };
    state.products.unshift(created);
    logAudit(state, 'CREATE_PRODUCT', 'PRODUCT');
    saveAdminState(state);
    return { data: created as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/products/') && pathname.endsWith('/status')) {
    const id = pathname.replace('/admin/products/', '').replace('/status', '');
    const prod = state.products.find((p) => p.id === id);
    if (!prod) throw new LocalAdminApiError(404, 'Product not found');
    prod.status = body?.status ?? 'PUBLISHED';
    logAudit(state, `PRODUCT_STATUS_${prod.status}`, 'PRODUCT');
    saveAdminState(state);
    return { data: prod as unknown as T };
  }

  if (method === 'POST' && pathname.startsWith('/admin/products/') && pathname.endsWith('/images')) {
    const id = pathname.replace('/admin/products/', '').replace('/images', '');
    const prod = state.products.find((p) => p.id === id);
    if (!prod) throw new LocalAdminApiError(404, 'Product not found');
    const urls: string[] = [];
    if (body instanceof FormData) {
      for (const [, val] of body.entries()) {
        if (val instanceof File) {
          urls.push(await fileToDataUrl(val));
        }
      }
    }
    if (urls.length === 0) urls.push('/images/sg-super-club-bat-1.webp');
    urls.forEach((url) => {
      prod.images.push({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        url,
        sortOrder: prod.images.length,
      });
    });
    logAudit(state, 'UPLOAD_PRODUCT_IMAGES', 'PRODUCT');
    saveAdminState(state);
    return { data: prod.images as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/products/') && pathname.endsWith('/images/reorder')) {
    const id = pathname.replace('/admin/products/', '').replace('/images/reorder', '');
    const prod = state.products.find((p) => p.id === id);
    if (!prod) throw new LocalAdminApiError(404, 'Product not found');
    const ids: string[] = body?.imageIds ?? [];
    const reordered = ids
      .map((imgId) => prod.images.find((i) => i.id === imgId))
      .filter(Boolean) as typeof prod.images;
    if (reordered.length > 0) {
      prod.images = reordered.map((img, i) => ({ ...img, sortOrder: i }));
    }
    saveAdminState(state);
    return { data: prod.images as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/products/')) {
    const id = pathname.replace('/admin/products/', '');
    const prod = state.products.find((p) => p.id === id);
    if (!prod) throw new LocalAdminApiError(404, 'Product not found');
    Object.assign(prod, {
      ...(body?.name ? { name: body.name } : {}),
      ...(body?.slug ? { slug: body.slug } : {}),
      ...(body?.skuPrefix ? { skuPrefix: body.skuPrefix } : {}),
      ...(body?.shortDescription !== undefined ? { shortDescription: body.shortDescription } : {}),
      ...(body?.description !== undefined ? { description: body.description } : {}),
      ...(body?.categoryId ? { categoryId: body.categoryId } : {}),
      ...(body?.brandId ? { brandId: body.brandId } : {}),
      ...(body?.mrpPaise ? { mrpPaise: Number(body.mrpPaise) } : {}),
      ...(body?.pricePaise ? { pricePaise: Number(body.pricePaise) } : {}),
      ...(body?.costPricePaise ? { costPricePaise: Number(body.costPricePaise) } : {}),
    });
    logAudit(state, 'UPDATE_PRODUCT', 'PRODUCT');
    saveAdminState(state);
    return { data: prod as unknown as T };
  }

  // Inventory, Movements, Suppliers, POs
  if (method === 'GET' && pathname === '/admin/inventory') {
    const alert = params.get('alert') ?? '';
    const rows = state.products.flatMap((p) => {
      const cat = state.categories.find((c) => c.id === p.categoryId);
      return p.variants.map((v) => {
        const available = Math.max(0, v.quantityOnHand - v.quantityReserved);
        return {
          id: `inv_${v.id}`,
          variantId: v.id,
          quantityOnHand: v.quantityOnHand,
          quantityReserved: v.quantityReserved,
          quantityDamaged: v.quantityDamaged,
          availableQuantity: available,
          lowStockThreshold: v.lowStockThreshold,
          warehouseLocation: v.warehouseLocation,
          variant: {
            sku: v.sku,
            title: v.title,
            product: { name: p.name, category: { name: cat?.name ?? 'Sports Gear' } },
          },
        };
      });
    });

    const filtered = rows.filter((r) => {
      if (alert === 'out') return r.availableQuantity <= 0;
      if (alert === 'low') return r.availableQuantity > 0 && r.availableQuantity <= r.lowStockThreshold;
      return true;
    });
    return { data: { items: filtered } as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/inventory/adjust') {
    const { variantId, type, quantity, reason } = body ?? {};
    let targetProd: AdminState['products'][number] | undefined;
    let targetVar: AdminState['products'][number]['variants'][number] | undefined;
    for (const p of state.products) {
      const found = p.variants.find((v) => v.id === variantId);
      if (found) {
        targetProd = p;
        targetVar = found;
        break;
      }
    }
    if (!targetVar || !targetProd) throw new LocalAdminApiError(404, 'Variant not found');
    const qty = Math.abs(Number(quantity ?? 0));
    let delta = qty;
    if (type === 'STOCK_OUT' || type === 'DAMAGED') delta = -qty;
    if (type === 'DAMAGED') targetVar.quantityDamaged += qty;
    targetVar.quantityOnHand = Math.max(0, targetVar.quantityOnHand + delta);
    state.movements.unshift({
      id: `mov_${Date.now()}`,
      variantId: targetVar.id,
      sku: targetVar.sku,
      productName: targetProd.name,
      type: String(type),
      quantityDelta: delta,
      balanceAfter: targetVar.quantityOnHand,
      reason: String(reason ?? 'Admin adjustment'),
      createdAt: new Date().toISOString(),
    });
    logAudit(state, `INVENTORY_${type}`, 'INVENTORY');
    saveAdminState(state);
    return { data: targetVar as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/inventory/movements') {
    return {
      data: {
        items: state.movements.map((m) => ({
          id: m.id,
          type: m.type,
          quantityDelta: m.quantityDelta,
          balanceAfter: m.balanceAfter,
          reason: m.reason,
          createdAt: m.createdAt,
          variant: { sku: m.sku, product: { name: m.productName } },
        })),
      } as unknown as T,
    };
  }

  if (method === 'GET' && pathname === '/admin/suppliers') {
    return { data: state.suppliers as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/suppliers/purchase-orders') {
    return { data: state.purchaseOrders as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/suppliers/purchase-orders') {
    const sup = state.suppliers.find((s) => s.id === body?.supplierId) ?? state.suppliers[0]!;
    const reqItem = body?.items?.[0];
    const allVars = state.products.flatMap((p) => p.variants);
    const vr = allVars.find((v) => v.id === reqItem?.variantId) ?? allVars[0]!;
    const qty = Number(reqItem?.quantityOrdered ?? 10);
    const unitCost = Number(reqItem?.unitCostPaise ?? vr.costPricePaise);
    const po = {
      id: `po_${Date.now()}`,
      poNumber: `PO-2026-${String(100 + state.purchaseOrders.length)}`,
      status: 'ORDERED',
      totalPaise: qty * unitCost,
      supplier: { name: sup.name },
      items: [{ id: `poi_${Date.now()}`, variantId: vr.id, quantityOrdered: qty, variant: { sku: vr.sku } }],
    };
    state.purchaseOrders.unshift(po);
    logAudit(state, 'CREATE_PURCHASE_ORDER', 'SUPPLIER');
    saveAdminState(state);
    return { data: po as unknown as T };
  }

  if (method === 'POST' && pathname.startsWith('/admin/suppliers/purchase-orders/') && pathname.endsWith('/receive')) {
    const id = pathname.replace('/admin/suppliers/purchase-orders/', '').replace('/receive', '');
    const po = state.purchaseOrders.find((p) => p.id === id);
    if (!po) throw new LocalAdminApiError(404, 'PO not found');
    po.status = 'RECEIVED';
    for (const item of po.items) {
      for (const p of state.products) {
        const v = p.variants.find((vr) => vr.id === item.variantId);
        if (v) {
          v.quantityOnHand += item.quantityOrdered;
          state.movements.unshift({
            id: `mov_${Date.now()}`,
            variantId: v.id,
            sku: v.sku,
            productName: p.name,
            type: 'STOCK_IN',
            quantityDelta: item.quantityOrdered,
            balanceAfter: v.quantityOnHand,
            reason: `Received ${po.poNumber}`,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }
    logAudit(state, 'RECEIVE_PURCHASE_ORDER', 'INVENTORY');
    saveAdminState(state);
    return { data: po as unknown as T };
  }

  // Orders, Invoices, Returns, Refunds
  if (method === 'GET' && pathname === '/admin/orders') {
    const search = params.get('search')?.trim().toLowerCase() ?? '';
    const status = params.get('status') ?? '';
    const items = state.orders.filter((o) => {
      if (status && o.status !== status) return false;
      if (
        search &&
        !o.orderNumber.toLowerCase().includes(search) &&
        !o.user.email.toLowerCase().includes(search) &&
        !o.user.firstName.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });
    return { data: { items } as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/orders/') && pathname.endsWith('/status')) {
    const id = pathname.replace('/admin/orders/', '').replace('/status', '');
    const ord = state.orders.find((o) => o.id === id);
    if (!ord) throw new LocalAdminApiError(404, 'Order not found');
    ord.status = body?.status ?? ord.status;
    if (ord.status === 'CONFIRMED' && ord.paymentStatus === 'PENDING') {
      ord.paymentStatus = 'CAPTURED';
    }
    logAudit(state, `ORDER_STATUS_${ord.status}`, 'ORDER');
    saveAdminState(state);
    return { data: ord as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/orders/') && pathname.endsWith('/tracking')) {
    const id = pathname.replace('/admin/orders/', '').replace('/tracking', '');
    const ord = state.orders.find((o) => o.id === id);
    if (!ord) throw new LocalAdminApiError(404, 'Order not found');
    ord.shipment = {
      awbCode: String(body?.awbCode ?? ''),
      courierName: String(body?.courierName ?? 'BlueDart Express'),
    };
    if (ord.status === 'CONFIRMED' || ord.status === 'PROCESSING') {
      ord.status = 'SHIPPED';
    }
    logAudit(state, 'ASSIGN_ORDER_TRACKING', 'ORDER');
    saveAdminState(state);
    return { data: ord as unknown as T };
  }

  if (method === 'GET' && pathname.startsWith('/orders/') && pathname.endsWith('/invoice')) {
    const orderNumber = pathname.replace('/orders/', '').replace('/invoice', '');
    const o = state.orders.find((ord) => ord.orderNumber === orderNumber);
    if (!o) throw new LocalAdminApiError(404, 'Order not found');
    const lines = [
      'SM SPORTS INDIA PVT LTD - GST TAX INVOICE',
      `GSTIN: ${state.settings.gstin}`,
      '--------------------------------------------------',
      `Invoice No  : ${o.invoiceNumber ?? `INV-${o.orderNumber}`}`,
      `Order No    : ${o.orderNumber}`,
      `Customer    : ${o.user.firstName} ${o.user.lastName} (${o.user.email})`,
      `Payment     : ${o.paymentMethod} (${o.paymentStatus})`,
      '--------------------------------------------------',
      ...o.items.map(
        (it, idx) =>
          `${idx + 1}. ${it.productName.slice(0, 30)} (${it.sku}) x${it.quantity} = INR ${(it.totalPaise / 100).toFixed(2)}`,
      ),
      '--------------------------------------------------',
      `CGST        : INR ${(o.cgstPaise / 100).toFixed(2)}`,
      `SGST        : INR ${(o.sgstPaise / 100).toFixed(2)}`,
      `IGST        : INR ${(o.igstPaise / 100).toFixed(2)}`,
      `TOTAL       : INR ${(o.totalPaise / 100).toFixed(2)}`,
    ];
    return { data: buildMinimalPdfBlob(lines) as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/returns') {
    return { data: state.returns as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/returns/')) {
    const id = pathname.replace('/admin/returns/', '');
    const ret = state.returns.find((r) => r.id === id);
    if (!ret) throw new LocalAdminApiError(404, 'Return request not found');
    ret.status = body?.status ?? ret.status;
    if (body?.restockItems) {
      const ord = state.orders.find((o) => o.id === ret.order.id);
      if (ord) {
        for (const it of ord.items) {
          const p = state.products.find((pr) => pr.id === it.productId);
          const v = p?.variants.find((vr) => vr.sku === it.sku);
          if (v && p) {
            v.quantityOnHand += it.quantity;
            state.movements.unshift({
              id: `mov_${Date.now()}`,
              variantId: v.id,
              sku: v.sku,
              productName: p.name,
              type: 'RETURNED',
              quantityDelta: it.quantity,
              balanceAfter: v.quantityOnHand,
              reason: `Inspected return restock (${ret.returnNumber})`,
              createdAt: new Date().toISOString(),
            });
          }
        }
      }
    }
    logAudit(state, `RETURN_${ret.status}`, 'RETURN');
    saveAdminState(state);
    return { data: ret as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/refunds') {
    return { data: state.refunds as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/refunds') {
    const ord = state.orders.find((o) => o.id === body?.orderId);
    if (!ord) throw new LocalAdminApiError(404, 'Order not found');
    const created = {
      id: `rf_${Date.now()}`,
      razorpayRefundId: `rfnd_${Date.now()}`,
      amountPaise: Number(body?.amountPaise ?? ord.totalPaise),
      reason: String(body?.reason ?? 'Admin refund'),
      status: 'PROCESSED',
      order: { orderNumber: ord.orderNumber },
    };
    state.refunds.unshift(created);
    ord.paymentStatus = 'REFUNDED';
    if (body?.returnRequestId) {
      const ret = state.returns.find((r) => r.id === body.returnRequestId);
      if (ret) ret.status = 'REFUNDED';
    }
    logAudit(state, 'ISSUE_REFUND', 'REFUND');
    saveAdminState(state);
    return { data: created as unknown as T };
  }

  // Customers
  if (method === 'GET' && pathname === '/admin/customers') {
    const search = params.get('search')?.trim().toLowerCase() ?? '';
    const rows = state.customers
      .filter((c) => {
        if (!search) return true;
        return (
          c.email.toLowerCase().includes(search) ||
          c.firstName.toLowerCase().includes(search) ||
          c.lastName.toLowerCase().includes(search) ||
          c.phone.includes(search)
        );
      })
      .map((c) => {
        const cOrders = state.orders.filter((o) => o.userId === c.id);
        const sortedOrders = [...cOrders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return {
          id: c.id,
          email: c.email,
          firstName: c.firstName,
          lastName: c.lastName,
          phone: c.phone,
          isActive: c.isActive,
          createdAt: c.createdAt,
          orderCount: cOrders.length,
          returnsCount: state.returns.filter((r) => r.user.email === c.email).length,
          supportTicketsCount: state.tickets.filter((t) => t.user.email === c.email).length,
          totalSpentPaise: cOrders.reduce((s, o) => s + o.totalPaise, 0),
          lastPurchaseAt: sortedOrders[0]?.createdAt ?? null,
        };
      });
    return { data: { items: rows } as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/customers/') && pathname.endsWith('/status')) {
    const id = pathname.replace('/admin/customers/', '').replace('/status', '');
    const cust = state.customers.find((c) => c.id === id);
    if (!cust) throw new LocalAdminApiError(404, 'Customer not found');
    cust.isActive = Boolean(body?.isActive);
    logAudit(state, cust.isActive ? 'ENABLE_CUSTOMER' : 'DISABLE_CUSTOMER', 'CUSTOMER');
    saveAdminState(state);
    return { data: cust as unknown as T };
  }

  if (method === 'GET' && pathname.startsWith('/admin/customers/')) {
    const id = pathname.replace('/admin/customers/', '');
    const cust = state.customers.find((c) => c.id === id);
    if (!cust) throw new LocalAdminApiError(404, 'Customer not found');
    const cOrders = state.orders.filter((o) => o.userId === cust.id);
    const totalRefundedPaise = state.refunds
      .filter((rf) => cOrders.some((o) => o.orderNumber === rf.order.orderNumber))
      .reduce((s, rf) => s + rf.amountPaise, 0);
    return {
      data: {
        id: cust.id,
        email: cust.email,
        firstName: cust.firstName,
        lastName: cust.lastName,
        totalSpentPaise: cOrders.reduce((s, o) => s + o.totalPaise, 0),
        totalRefundedPaise,
        addresses: cust.addresses,
        orders: cOrders.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          totalPaise: o.totalPaise,
          createdAt: o.createdAt,
        })),
        returnRequests: state.returns.filter((r) => r.user.email === cust.email),
        supportTickets: state.tickets.filter((t) => t.user.email === cust.email),
      } as unknown as T,
    };
  }

  // Coupons, CMS, Reviews, Support, Notifications
  if (method === 'GET' && pathname === '/admin/coupons') {
    return { data: state.coupons as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/coupons') {
    const created = {
      id: `cpn_${Date.now()}`,
      code: String(body?.code ?? 'PROMO10').toUpperCase(),
      title: String(body?.title ?? 'Special Offer'),
      type: (body?.type ?? 'PERCENTAGE') as 'PERCENTAGE' | 'FIXED_PAISE' | 'FREE_SHIPPING',
      value: Number(body?.value ?? 10),
      minOrderPaise: Number(body?.minOrderPaise ?? 99900),
      usedCount: 0,
      isActive: true,
    };
    state.coupons.unshift(created);
    logAudit(state, 'CREATE_COUPON', 'COUPON');
    saveAdminState(state);
    return { data: created as unknown as T };
  }

  if (method === 'DELETE' && pathname.startsWith('/admin/coupons/')) {
    const id = pathname.replace('/admin/coupons/', '');
    state.coupons = state.coupons.filter((c) => c.id !== id);
    logAudit(state, 'DELETE_COUPON', 'COUPON');
    saveAdminState(state);
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/cms/banners') {
    return { data: state.banners as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/cms/banners') {
    const created = {
      id: `bnr_${Date.now()}`,
      title: String(body?.title ?? 'Seasonal Campaign'),
      subtitle: String(body?.subtitle ?? ''),
      placement: String(body?.placement ?? 'HERO_SLIDER'),
      imageUrl: String(body?.imageUrl ?? '/images/hero-alpine-run.jpg'),
    };
    state.banners.unshift(created);
    logAudit(state, 'CREATE_BANNER', 'CMS');
    saveAdminState(state);
    return { data: created as unknown as T };
  }

  if (method === 'DELETE' && pathname.startsWith('/admin/cms/banners/')) {
    const id = pathname.replace('/admin/cms/banners/', '');
    state.banners = state.banners.filter((b) => b.id !== id);
    saveAdminState(state);
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/cms/articles') {
    return { data: state.articles as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/cms/articles') {
    const created = {
      id: `art_${Date.now()}`,
      title: String(body?.title ?? 'Training Brief'),
      slug: String(body?.slug ?? `article-${Date.now()}`),
      excerpt: String(body?.excerpt ?? ''),
      content: String(body?.content ?? ''),
      coverImage: String(body?.coverImage ?? '/images/hero-alpine-run.jpg'),
      categoryTag: String(body?.categoryTag ?? 'Training Lab'),
    };
    state.articles.unshift(created);
    logAudit(state, 'CREATE_ARTICLE', 'CMS');
    saveAdminState(state);
    return { data: created as unknown as T };
  }

  if (method === 'DELETE' && pathname.startsWith('/admin/cms/articles/')) {
    const id = pathname.replace('/admin/cms/articles/', '');
    state.articles = state.articles.filter((a) => a.id !== id);
    saveAdminState(state);
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/reviews') {
    return { data: state.reviews as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/reviews/')) {
    const id = pathname.replace('/admin/reviews/', '');
    const rev = state.reviews.find((r) => r.id === id);
    if (rev) rev.isApproved = Boolean(body?.isApproved);
    saveAdminState(state);
    return { data: rev as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/support/tickets') {
    return { data: state.tickets as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/admin/support/tickets/')) {
    const id = pathname.replace('/admin/support/tickets/', '');
    const t = state.tickets.find((tk) => tk.id === id);
    if (t) {
      t.status = String(body?.status ?? 'RESOLVED');
      if (body?.reply) t.reply = String(body.reply);
    }
    logAudit(state, 'RESOLVE_SUPPORT_TICKET', 'SUPPORT');
    saveAdminState(state);
    return { data: t as unknown as T };
  }

  if (method === 'POST' && pathname === '/admin/notifications') {
    logAudit(state, 'BROADCAST_NOTIFICATION', 'NOTIFICATION');
    saveAdminState(state);
    return { data: { sent: true, recipients: state.customers.length } as unknown as T };
  }

  // Settings, Roles, Audit
  if (method === 'GET' && pathname === '/admin/settings') {
    return { data: state.settings as unknown as T };
  }

  if (method === 'PATCH' && pathname === '/admin/settings') {
    state.settings = {
      ...state.settings,
      ...body,
    };
    logAudit(state, 'UPDATE_STORE_SETTINGS', 'SETTINGS');
    saveAdminState(state);
    return { data: state.settings as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/roles') {
    const roles = [
      { id: 'r_sa', name: 'Super Admin', slug: 'SUPER_ADMIN', permissions: [{ permission: { slug: 'ALL_ACCESS' } }], _count: { users: 1 } },
      { id: 'r_pm', name: 'Product Manager', slug: 'PRODUCT_MANAGER', permissions: [{ permission: { slug: 'CATALOG_WRITE' } }, { permission: { slug: 'INVENTORY_READ' } }], _count: { users: 1 } },
      { id: 'r_om', name: 'Order Manager', slug: 'ORDER_MANAGER', permissions: [{ permission: { slug: 'ORDER_FULFILLMENT' } }], _count: { users: 1 } },
      { id: 'r_acc', name: 'Accountant', slug: 'ACCOUNTANT', permissions: [{ permission: { slug: 'FINANCE_GST_REPORTS' } }], _count: { users: 1 } },
      { id: 'r_cus', name: 'Customer', slug: 'CUSTOMER', permissions: [], _count: { users: state.customers.length } },
    ];
    return { data: roles as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/roles/staff') {
    return { data: state.staff as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/audit/logs') {
    return { data: { items: state.auditLogs } as unknown as T };
  }

  if (method === 'GET' && pathname === '/admin/audit/logins') {
    return { data: { items: state.loginAudits } as unknown as T };
  }

  throw new LocalAdminApiError(404, `Admin route not supported: ${method} ${pathname}`);
}
