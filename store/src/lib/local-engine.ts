/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  SEED_ARTICLES,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORY_TREE,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_TESTIMONIALS,
  type SeedProductNode,
} from './seed-catalog';

const STORE_STORAGE_KEY = 'sm_sports_standalone_store_v1';
const FREE_SHIPPING_THRESHOLD_PAISE = 199900; // Rs 1,999
const STANDARD_SHIPPING_PAISE = 9900; // Rs 99

export class LocalApiError extends Error {
  response: { status: number; data: { message: string } };
  constructor(status: number, message: string) {
    super(message);
    this.response = { status, data: { message } };
  }
}

export interface LocalCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  isFeatured: boolean;
  imageUrl: string;
  parentId: string | null;
  parent?: { id: string; name: string; slug: string } | null;
  children: Array<{ id: string; name: string; slug: string; parentId: string }>;
}

export interface LocalBrand {
  id: string;
  name: string;
  slug: string;
  country: string;
  isFeatured: boolean;
  description: string;
}

export interface LocalProductVariant {
  id: string;
  sku: string;
  title: string;
  size?: string | null;
  color?: string | null;
  colorHex?: string | null;
  weight?: string | null;
  mrpPaise: number;
  pricePaise: number;
  costPricePaise: number;
  imageUrl?: string | null;
  availableStock: number;
  inventory: { quantityOnHand: number; quantityReserved: number };
}

export interface LocalReview {
  id: string;
  productId: string;
  rating: number;
  title: string;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
  user: { firstName: string; lastName: string };
}

export interface LocalProduct {
  id: string;
  name: string;
  slug: string;
  skuPrefix: string;
  shortDescription: string;
  description: string;
  specifications: Record<string, string>;
  sizeGuide: SeedProductNode['sizeGuide'] | null;
  warrantyInfo: string | null;
  videoUrl: string | null;
  mrpPaise: number;
  pricePaise: number;
  costPricePaise: number;
  gstRateBps: number;
  hsnCode: string;
  weightGrams: number;
  ratingAvg: number;
  reviewCount: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  isNewArrival: boolean;
  availableStock: number;
  categoryId: string;
  category: {
    id: string;
    name: string;
    slug: string;
    parent?: { id: string; name: string; slug: string } | null;
  };
  brandId: string;
  brand: { id: string; name: string; slug: string };
  images: Array<{ id: string; url: string; altText: string | null }>;
  variants: LocalProductVariant[];
  reviews: LocalReview[];
}

export interface StoreUserAccount {
  id: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
  roleSlug: string;
  emailVerified: boolean;
  createdAt: string;
}

export interface StoreAddress {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface StoreOrderItem {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  variantTitle: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  unitPricePaise: number;
  totalPaise: number;
  gstRateBps: number;
}

export interface StoreOrderRecord {
  id: string;
  userId: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  couponCode?: string | null;
  notes?: string | null;
  createdAt: string;
  addressSnapshot: {
    recipientName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    postalCode: string;
  };
  items: StoreOrderItem[];
  statusHistory: Array<{
    id: string;
    fromStatus?: string | null;
    toStatus: string;
    note?: string | null;
    createdAt: string;
  }>;
  shipment: {
    courierName?: string | null;
    awbCode?: string | null;
    status: string;
  } | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
}

interface PersistedStoreState {
  currentUserId: string | null;
  users: StoreUserAccount[];
  addresses: StoreAddress[];
  cartItems: Array<{ id: string; productId: string; variantId: string; quantity: number }>;
  cartCouponCode: string | null;
  wishlist: Array<{ id: string; userId: string; productId: string; variantId?: string | null }>;
  orders: StoreOrderRecord[];
  returns: Array<{
    id: string;
    userId: string;
    orderId: string;
    returnNumber: string;
    reason: string;
    description: string;
    status: string;
    refundAmountPaise: number;
    createdAt: string;
    order: { orderNumber: string };
  }>;
  refunds: Array<{
    id: string;
    userId: string;
    orderId: string;
    razorpayRefundId?: string | null;
    amountPaise: number;
    reason: string;
    status: string;
    createdAt: string;
    order: { orderNumber: string };
  }>;
  notifications: Array<{
    id: string;
    userId: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
  }>;
  tickets: Array<{
    id: string;
    userId: string;
    ticketNumber: string;
    subject: string;
    category: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
  reviews: LocalReview[];
  stockAdjustments: Record<string, number>;
  newsletterEmails: string[];
}

function buildCategories(): LocalCategory[] {
  return SEED_CATEGORY_TREE.map((cat) => {
    const id = `cat_${cat.slug}`;
    return {
      id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      icon: cat.icon,
      isFeatured: cat.isFeatured,
      imageUrl: cat.imageUrl,
      parentId: null,
      parent: null,
      children: cat.children.map((ch) => ({
        id: `cat_${ch.slug}`,
        name: ch.name,
        slug: ch.slug,
        parentId: id,
      })),
    };
  });
}

const CATEGORIES_LIST: LocalCategory[] = buildCategories();
const CATEGORY_LOOKUP = new Map<
  string,
  { id: string; name: string; slug: string; parent: { id: string; name: string; slug: string } | null }
>();

for (const c of CATEGORIES_LIST) {
  CATEGORY_LOOKUP.set(c.slug, { id: c.id, name: c.name, slug: c.slug, parent: null });
  for (const ch of c.children) {
    CATEGORY_LOOKUP.set(ch.slug, {
      id: ch.id,
      name: ch.name,
      slug: ch.slug,
      parent: { id: c.id, name: c.name, slug: c.slug },
    });
  }
}

const BRANDS_LIST: LocalBrand[] = SEED_BRANDS.map((b) => ({
  id: `brd_${b.slug}`,
  name: b.name,
  slug: b.slug,
  country: b.country,
  isFeatured: b.isFeatured,
  description: b.description,
}));
const BRAND_MAP = new Map(BRANDS_LIST.map((b) => [b.slug, b]));

function createDefaultReviews(): LocalReview[] {
  const sampleComments = [
    {
      title: 'Match-ready balance and crisp rebound',
      comment: 'Tested right out of the box during weekend net practice in Mumbai. Clean finish and authentic brand hologram verified.',
      firstName: 'Siddharth',
      lastName: 'Kulkarni',
      rating: 5,
    },
    {
      title: 'Worth every rupee for daily training',
      comment: 'Super durable construction and fast Pan-India delivery in padded protective packaging.',
      firstName: 'Ananya',
      lastName: 'Nair',
      rating: 5,
    },
  ];

  const reviews: LocalReview[] = [];
  SEED_PRODUCTS.slice(0, 12).forEach((p, idx) => {
    const sample = sampleComments[idx % sampleComments.length]!;
    reviews.push({
      id: `rev_seed_${idx + 1}`,
      productId: `prd_${p.slug}`,
      rating: sample.rating,
      title: sample.title,
      comment: sample.comment,
      isVerifiedPurchase: true,
      createdAt: new Date(Date.now() - (idx + 2) * 86400000).toISOString(),
      user: { firstName: sample.firstName, lastName: sample.lastName },
    });
  });
  return reviews;
}

function hydrateProducts(
  stockAdjustments: Record<string, number> = {},
  extraReviews: LocalReview[] = [],
): LocalProduct[] {
  const defaultReviews = createDefaultReviews();
  const allReviews = [...extraReviews, ...defaultReviews];

  return SEED_PRODUCTS.map((p, idx) => {
    const productId = `prd_${p.slug}`;
    const cat = CATEGORY_LOOKUP.get(p.categorySlug) ?? {
      id: `cat_${p.categorySlug}`,
      name: p.categorySlug,
      slug: p.categorySlug,
      parent: null,
    };
    const brand = BRAND_MAP.get(p.brandSlug) ?? {
      id: `brd_${p.brandSlug}`,
      name: p.brandSlug.toUpperCase(),
      slug: p.brandSlug,
    };

    const variants: LocalProductVariant[] = p.variants.map((v) => {
      const variantId = `var_${v.sku.toLowerCase()}`;
      const delta = stockAdjustments[variantId] ?? 0;
      const qty = Math.max(0, v.stock + delta);
      return {
        id: variantId,
        sku: v.sku,
        title: v.title,
        size: v.size ?? null,
        color: v.color ?? null,
        colorHex: v.colorHex ?? null,
        weight: v.weight ?? null,
        mrpPaise: v.mrpPaise,
        pricePaise: v.pricePaise,
        costPricePaise: v.costPricePaise,
        imageUrl: p.images[0] ?? null,
        availableStock: qty,
        inventory: { quantityOnHand: qty, quantityReserved: 0 },
      };
    });

    const prodReviews = allReviews.filter((r) => r.productId === productId);
    const avg =
      prodReviews.length > 0
        ? Number(
            (
              prodReviews.reduce((s, r) => s + r.rating, 0) / prodReviews.length
            ).toFixed(1),
          )
        : 4.8 - (idx % 3) * 0.1;

    return {
      id: productId,
      name: p.name,
      slug: p.slug,
      skuPrefix: p.skuPrefix,
      shortDescription: p.shortDescription,
      description: p.description,
      specifications: p.specifications ?? {},
      sizeGuide: p.sizeGuide ?? null,
      warrantyInfo: p.warrantyInfo ?? null,
      videoUrl: p.videoUrl ?? null,
      mrpPaise: p.mrpPaise,
      pricePaise: p.pricePaise,
      costPricePaise: p.costPricePaise,
      gstRateBps: p.gstRateBps,
      hsnCode: p.hsnCode,
      weightGrams: p.weightGrams,
      ratingAvg: avg,
      reviewCount: prodReviews.length || 12 + (idx % 19),
      isFeatured: p.isFeatured,
      isBestSeller: p.isBestSeller,
      isTrending: p.isTrending,
      isNewArrival: p.isNewArrival,
      availableStock: variants.reduce((s, v) => s + v.availableStock, 0),
      categoryId: cat.id,
      category: cat,
      brandId: brand.id,
      brand: { id: brand.id, name: brand.name, slug: brand.slug },
      images: p.images.map((url, imgIdx) => ({
        id: `img_${p.slug}_${imgIdx}`,
        url,
        altText: `${p.name} - view ${imgIdx + 1}`,
      })),
      variants,
      reviews: prodReviews,
    };
  });
}

function createInitialPersistedState(): PersistedStoreState {
  const demoUserId = 'usr_customer_arjun';
  const demoAddressId = 'addr_arjun_pune';
  const sgBat = SEED_PRODUCTS[0]!;
  const sgVariant = sgBat.variants[0]!;
  const batPrice = sgVariant.pricePaise;
  const subtotal = batPrice;
  const taxPaise = Math.round((subtotal * 1200) / (10000 + 1200));

  const sampleOrder: StoreOrderRecord = {
    id: 'ord_seed_1001',
    userId: demoUserId,
    orderNumber: 'SM-2026-1001',
    status: 'DELIVERED',
    paymentStatus: 'CAPTURED',
    paymentMethod: 'RAZORPAY_UPI',
    subtotalPaise: subtotal,
    discountPaise: 0,
    shippingPaise: 0,
    taxPaise,
    cgstPaise: Math.floor(taxPaise / 2),
    sgstPaise: taxPaise - Math.floor(taxPaise / 2),
    igstPaise: 0,
    totalPaise: subtotal,
    couponCode: null,
    notes: 'Call before doorstep delivery.',
    createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
    addressSnapshot: {
      recipientName: 'Arjun Mehta',
      phone: '9820456789',
      line1: 'Flat 402, Emerald Residency, Baner Road',
      city: 'Pune',
      state: 'Maharashtra',
      postalCode: '411045',
    },
    items: [
      {
        id: 'oi_seed_1001_1',
        productId: `prd_${sgBat.slug}`,
        variantId: `var_${sgVariant.sku.toLowerCase()}`,
        productName: sgBat.name,
        variantTitle: sgVariant.title,
        sku: sgVariant.sku,
        imageUrl: sgBat.images[0] ?? null,
        quantity: 1,
        unitPricePaise: batPrice,
        totalPaise: batPrice,
        gstRateBps: sgBat.gstRateBps,
      },
    ],
    statusHistory: [
      {
        id: 'sh_1',
        fromStatus: null,
        toStatus: 'PENDING',
        note: 'Order initiated via Razorpay UPI',
        createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
      },
      {
        id: 'sh_2',
        fromStatus: 'PENDING',
        toStatus: 'CONFIRMED',
        note: 'Payment verified & GST invoice generated',
        createdAt: new Date(Date.now() - 5.9 * 86400000).toISOString(),
      },
      {
        id: 'sh_3',
        fromStatus: 'CONFIRMED',
        toStatus: 'SHIPPED',
        note: 'Dispatched via BlueDart Surface Air',
        createdAt: new Date(Date.now() - 4.5 * 86400000).toISOString(),
      },
      {
        id: 'sh_4',
        fromStatus: 'SHIPPED',
        toStatus: 'DELIVERED',
        note: 'Delivered to recipient at Pune - 411045',
        createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      },
    ],
    shipment: {
      courierName: 'BlueDart Express',
      awbCode: 'BD784512904IN',
      status: 'DELIVERED',
    },
    razorpayOrderId: 'order_seed_sm_1001',
    razorpayPaymentId: 'pay_seed_sm_1001',
  };

  return {
    currentUserId: null,
    users: [
      {
        id: demoUserId,
        email: 'arjun.mehta@example.com',
        password: 'Customer@12345',
        firstName: 'Arjun',
        lastName: 'Mehta',
        phone: '9820456789',
        roleSlug: 'CUSTOMER',
        emailVerified: true,
        createdAt: new Date(Date.now() - 30 * 86400000).toISOString(),
      },
    ],
    addresses: [
      {
        id: demoAddressId,
        userId: demoUserId,
        label: 'Home',
        recipientName: 'Arjun Mehta',
        phone: '9820456789',
        line1: 'Flat 402, Emerald Residency, Baner Road',
        line2: 'Near Balewadi High Street',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411045',
        country: 'India',
        isDefault: true,
      },
    ],
    cartItems: [],
    cartCouponCode: null,
    wishlist: [
      {
        id: 'wl_seed_1',
        userId: demoUserId,
        productId: `prd_${SEED_PRODUCTS[4]!.slug}`,
        variantId: `var_${SEED_PRODUCTS[4]!.variants[0]!.sku.toLowerCase()}`,
      },
    ],
    orders: [sampleOrder],
    returns: [],
    refunds: [],
    notifications: [
      {
        id: 'ntf_seed_1',
        userId: demoUserId,
        title: 'Order Delivered — SM-2026-1001',
        message: 'Your SG English Willow Cricket Bat was delivered. Download your GST Tax Invoice anytime from My Orders.',
        isRead: false,
        createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      },
    ],
    tickets: [],
    reviews: [],
    stockAdjustments: {},
    newsletterEmails: [],
  };
}

function loadState(): PersistedStoreState {
  if (typeof window === 'undefined') {
    return createInitialPersistedState();
  }
  try {
    const raw = window.localStorage.getItem(STORE_STORAGE_KEY);
    if (!raw) {
      const init = createInitialPersistedState();
      window.localStorage.setItem(STORE_STORAGE_KEY, JSON.stringify(init));
      return init;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedStoreState>;
    const base = createInitialPersistedState();
    return {
      ...base,
      ...parsed,
      users: parsed.users?.length ? parsed.users : base.users,
    };
  } catch {
    return createInitialPersistedState();
  }
}

function saveState(state: PersistedStoreState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function toAuthSummary(u: StoreUserAccount) {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    phone: u.phone,
    roleSlug: u.roleSlug,
  };
}

function resolveCurrentUser(state: PersistedStoreState): StoreUserAccount | null {
  if (state.currentUserId) {
    return state.users.find((u) => u.id === state.currentUserId) ?? null;
  }
  // Check zustand persisted commerce store session fallback
  if (typeof window !== 'undefined') {
    try {
      const rawZ = window.localStorage.getItem('sm-sports-commerce');
      if (rawZ) {
        const parsed = JSON.parse(rawZ) as { state?: { user?: { id?: string; email?: string } } };
        const zId = parsed?.state?.user?.id;
        if (zId) {
          const found = state.users.find((u) => u.id === zId);
          if (found) return found;
        }
      }
    } catch {
      // Ignore parse error
    }
  }
  return null;
}

function matchesCategory(p: LocalProduct, targetSlug: string): boolean {
  if (p.category.slug === targetSlug) return true;
  if (p.category.parent?.slug === targetSlug) return true;
  const parentCat = CATEGORIES_LIST.find((c) => c.slug === targetSlug);
  if (parentCat?.children.some((ch) => ch.slug === p.category.slug)) return true;
  return false;
}

function queryProducts(params: URLSearchParams, state: PersistedStoreState) {
  const products = hydrateProducts(state.stockAdjustments, state.reviews);
  let filtered = products;

  if (params.get('trending') === 'true') filtered = filtered.filter((p) => p.isTrending);
  if (params.get('bestSeller') === 'true') filtered = filtered.filter((p) => p.isBestSeller);
  if (params.get('newArrival') === 'true') filtered = filtered.filter((p) => p.isNewArrival);
  if (params.get('featured') === 'true') filtered = filtered.filter((p) => p.isFeatured);

  const cat = params.get('category');
  if (cat) filtered = filtered.filter((p) => matchesCategory(p, cat));

  const brand = params.get('brand');
  if (brand) filtered = filtered.filter((p) => p.brand.slug === brand);

  const q = params.get('q')?.trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.brand.name.toLowerCase().includes(q) ||
        p.category.name.toLowerCase().includes(q) ||
        p.skuPrefix.toLowerCase().includes(q),
    );
  }

  const minPrice = Number(params.get('minPrice') || 0);
  if (minPrice > 0) filtered = filtered.filter((p) => p.pricePaise >= minPrice);

  const maxPrice = Number(params.get('maxPrice') || 0);
  if (maxPrice > 0) filtered = filtered.filter((p) => p.pricePaise <= maxPrice);

  const size = params.get('size');
  if (size) {
    filtered = filtered.filter((p) =>
      p.variants.some((v) => v.size?.toLowerCase() === size.toLowerCase()),
    );
  }

  const color = params.get('color');
  if (color) {
    filtered = filtered.filter((p) =>
      p.variants.some((v) => v.color?.toLowerCase() === color.toLowerCase()),
    );
  }

  const minRating = Number(params.get('minRating') || 0);
  if (minRating > 0) filtered = filtered.filter((p) => p.ratingAvg >= minRating);

  if (params.get('inStock') === 'true') {
    filtered = filtered.filter((p) => p.availableStock > 0);
  }

  const sort = params.get('sort') || 'featured';
  filtered = [...filtered];
  if (sort === 'price_asc') filtered.sort((a, b) => a.pricePaise - b.pricePaise);
  else if (sort === 'price_desc') filtered.sort((a, b) => b.pricePaise - a.pricePaise);
  else if (sort === 'rating') filtered.sort((a, b) => b.ratingAvg - a.ratingAvg);
  else if (sort === 'new_arrival') {
    filtered.sort((a, b) => Number(b.isNewArrival) - Number(a.isNewArrival));
  } else if (sort === 'best_seller') {
    filtered.sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller));
  } else if (sort === 'trending') {
    filtered.sort((a, b) => Number(b.isTrending) - Number(a.isTrending));
  } else {
    filtered.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  }

  const page = Math.max(1, Number(params.get('page') || 1));
  const limit = Math.max(1, Number(params.get('limit') || 12));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const items = filtered.slice((page - 1) * limit, page * limit);

  return { items, meta: { total, page, limit, totalPages } };
}

function buildCartSummary(state: PersistedStoreState) {
  const products = hydrateProducts(state.stockAdjustments, state.reviews);
  const resolvedItems: Array<{
    id: string;
    productId: string;
    variantId: string;
    quantity: number;
    lineTotalPaise: number;
    product: { id: string; name: string; slug: string };
    variant: {
      id: string;
      sku: string;
      title: string;
      pricePaise: number;
      mrpPaise: number;
      imageUrl: string | null;
      availableStock: number;
    };
  }> = [];

  for (const item of state.cartItems) {
    const product = products.find((p) => p.id === item.productId);
    const variant =
      product?.variants.find((v) => v.id === item.variantId) ??
      products.flatMap((p) => p.variants).find((v) => v.id === item.variantId);
    if (!product || !variant) continue;
    const qty = Math.max(1, Math.min(item.quantity, Math.max(1, variant.availableStock)));
    resolvedItems.push({
      id: item.id,
      productId: product.id,
      variantId: variant.id,
      quantity: qty,
      lineTotalPaise: variant.pricePaise * qty,
      product: { id: product.id, name: product.name, slug: product.slug },
      variant: {
        id: variant.id,
        sku: variant.sku,
        title: variant.title,
        pricePaise: variant.pricePaise,
        mrpPaise: variant.mrpPaise,
        imageUrl: variant.imageUrl ?? product.images[0]?.url ?? null,
        availableStock: variant.availableStock,
      },
    });
  }

  const subtotalPaise = resolvedItems.reduce((sum, i) => sum + i.lineTotalPaise, 0);
  const coupon = state.cartCouponCode
    ? SEED_COUPONS.find((c) => c.code === state.cartCouponCode && c.isActive) ?? null
    : null;

  let discountPaise = 0;
  let freeShipByCoupon = false;

  if (coupon && subtotalPaise >= coupon.minOrderPaise) {
    if (coupon.type === 'PERCENTAGE') {
      const rawDisc = Math.round((subtotalPaise * coupon.value) / 100);
      discountPaise = coupon.maxDiscountPaise ? Math.min(rawDisc, coupon.maxDiscountPaise) : rawDisc;
    } else if (coupon.type === 'FIXED_PAISE') {
      discountPaise = coupon.value;
    } else if (coupon.type === 'FREE_SHIPPING') {
      freeShipByCoupon = true;
    }
  }

  const netBeforeShip = Math.max(0, subtotalPaise - discountPaise);
  const shippingPaise =
    resolvedItems.length === 0 || netBeforeShip >= FREE_SHIPPING_THRESHOLD_PAISE || freeShipByCoupon
      ? 0
      : STANDARD_SHIPPING_PAISE;
  const totalPaise = netBeforeShip + shippingPaise;
  const freeShippingRemainingPaise = Math.max(0, FREE_SHIPPING_THRESHOLD_PAISE - netBeforeShip);

  return {
    id: 'local_cart_1',
    itemCount: resolvedItems.reduce((s, i) => s + i.quantity, 0),
    subtotalPaise,
    discountPaise,
    shippingPaise,
    totalPaise,
    freeShippingThresholdPaise: FREE_SHIPPING_THRESHOLD_PAISE,
    freeShippingRemainingPaise,
    coupon: coupon ? { code: coupon.code, title: coupon.title, type: coupon.type } : null,
    items: resolvedItems,
  };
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

function formatMoneyAscii(paise: number): string {
  return `INR ${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function localServerQuery<T>(path: string): Promise<T | null> {
  const [pathname = '', qs = ''] = path.split('?');
  const params = new URLSearchParams(qs || '');
  const state = createInitialPersistedState();

  if (pathname === '/categories') {
    return CATEGORIES_LIST as unknown as T;
  }

  if (pathname.startsWith('/categories/')) {
    const slug = pathname.replace('/categories/', '');
    const parent = CATEGORIES_LIST.find((c) => c.slug === slug);
    if (parent) return parent as unknown as T;
    for (const c of CATEGORIES_LIST) {
      const child = c.children.find((ch) => ch.slug === slug);
      if (child) {
        return {
          ...child,
          description: c.description,
          imageUrl: c.imageUrl,
          parent: { id: c.id, name: c.name, slug: c.slug },
          children: [],
        } as unknown as T;
      }
    }
    return null;
  }

  if (pathname === '/brands') {
    return BRANDS_LIST as unknown as T;
  }

  if (pathname === '/coupons/active') {
    return SEED_COUPONS.filter((c) => c.isActive) as unknown as T;
  }

  if (pathname === '/cms/homepage') {
    return {
      banners: SEED_BANNERS,
      articles: SEED_ARTICLES,
      testimonials: SEED_TESTIMONIALS,
    } as unknown as T;
  }

  if (pathname.startsWith('/cms/articles/')) {
    const slug = pathname.replace('/cms/articles/', '');
    const art = SEED_ARTICLES.find((a) => a.slug === slug);
    return (art ?? null) as unknown as T;
  }

  if (pathname === '/products') {
    return queryProducts(params, state) as unknown as T;
  }

  if (pathname.startsWith('/products/')) {
    const slug = pathname.replace('/products/', '');
    const allProducts = hydrateProducts(state.stockAdjustments, state.reviews);
    const product = allProducts.find((p) => p.slug === slug);
    if (!product) return null;
    const relatedProducts = allProducts
      .filter((p) => p.id !== product.id && (p.categoryId === product.categoryId || p.brandId === product.brandId))
      .slice(0, 4);
    return { ...product, relatedProducts } as unknown as T;
  }

  return null;
}

export async function localClientRequest<T = any>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  body?: any,
): Promise<{ data: T }> {
  const [pathname = '', qs = ''] = url.split('?');
  const params = new URLSearchParams(qs || '');
  const state = loadState();
  const user = resolveCurrentUser(state);

  // Public Catalog / Utility GET routes
  if (method === 'GET' && pathname === '/products/search/autocomplete') {
    const q = params.get('q')?.trim().toLowerCase() ?? '';
    const products = hydrateProducts(state.stockAdjustments, state.reviews);
    const matchedProducts = products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.name.toLowerCase().includes(q) ||
          p.category.name.toLowerCase().includes(q),
      )
      .slice(0, 5)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        pricePaise: p.pricePaise,
        imageUrl: p.images[0]?.url ?? null,
        brandName: p.brand.name,
      }));
    const matchedCategories = CATEGORIES_LIST.filter((c) => c.name.toLowerCase().includes(q))
      .slice(0, 3)
      .map((c) => ({ id: c.id, name: c.name, slug: c.slug }));
    const matchedBrands = BRANDS_LIST.filter((b) => b.name.toLowerCase().includes(q))
      .slice(0, 3)
      .map((b) => ({ id: b.id, name: b.name, slug: b.slug }));
    return { data: { products: matchedProducts, categories: matchedCategories, brands: matchedBrands } as unknown as T };
  }

  if (method === 'GET' && pathname === '/shipping/estimate') {
    const pincode = params.get('pincode') ?? '';
    if (!/^\d{6}$/.test(pincode)) {
      throw new LocalApiError(400, 'Enter a valid 6-digit Indian PIN code.');
    }
    const metroPrefix = ['1', '4', '5', '6'].includes(pincode[0] ?? '');
    return {
      data: {
        estimatedDays: metroPrefix ? '2-3 business days' : '3-5 business days',
        courierPartners: ['BlueDart Air', 'Delhivery Surface'],
        codAvailable: true,
      } as unknown as T,
    };
  }

  // Cart endpoints
  if (method === 'GET' && pathname === '/cart') {
    return { data: buildCartSummary(state) as unknown as T };
  }

  if (method === 'POST' && pathname === '/cart/items') {
    const { variantId, quantity = 1 } = body ?? {};
    const products = hydrateProducts(state.stockAdjustments, state.reviews);
    const product = products.find((p) => p.variants.some((v) => v.id === variantId));
    const variant = product?.variants.find((v) => v.id === variantId);
    if (!product || !variant) {
      throw new LocalApiError(404, 'Selected product variant could not be found.');
    }
    if (variant.availableStock <= 0) {
      throw new LocalApiError(400, 'This item is currently out of stock.');
    }
    const existing = state.cartItems.find((i) => i.variantId === variantId);
    if (existing) {
      existing.quantity = Math.min(variant.availableStock, existing.quantity + Number(quantity));
    } else {
      state.cartItems.push({
        id: `ci_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        variantId: variant.id,
        quantity: Math.min(variant.availableStock, Math.max(1, Number(quantity))),
      });
    }
    saveState(state);
    return { data: buildCartSummary(state) as unknown as T };
  }

  if (method === 'PATCH' && pathname.startsWith('/cart/items/')) {
    const itemId = pathname.replace('/cart/items/', '');
    const qty = Number(body?.quantity ?? 1);
    if (qty <= 0) {
      state.cartItems = state.cartItems.filter((i) => i.id !== itemId);
    } else {
      const target = state.cartItems.find((i) => i.id === itemId);
      if (target) target.quantity = qty;
    }
    saveState(state);
    return { data: buildCartSummary(state) as unknown as T };
  }

  if (method === 'DELETE' && pathname.startsWith('/cart/items/')) {
    const itemId = pathname.replace('/cart/items/', '');
    state.cartItems = state.cartItems.filter((i) => i.id !== itemId);
    saveState(state);
    return { data: buildCartSummary(state) as unknown as T };
  }

  if (method === 'POST' && pathname === '/cart/coupon') {
    const code = String(body?.code ?? '').trim().toUpperCase();
    const coupon = SEED_COUPONS.find((c) => c.code === code && c.isActive);
    if (!coupon) {
      throw new LocalApiError(400, `Promo code "${code}" is invalid or expired. Try PLAY15 or WELCOME500.`);
    }
    const summary = buildCartSummary(state);
    if (summary.subtotalPaise < coupon.minOrderPaise) {
      throw new LocalApiError(
        400,
        `Minimum order of ₹${(coupon.minOrderPaise / 100).toLocaleString('en-IN')} required for ${coupon.code}.`,
      );
    }
    state.cartCouponCode = coupon.code;
    saveState(state);
    return { data: buildCartSummary(state) as unknown as T };
  }

  if (method === 'DELETE' && pathname === '/cart/coupon') {
    state.cartCouponCode = null;
    saveState(state);
    return { data: buildCartSummary(state) as unknown as T };
  }

  // Auth routes
  if (method === 'POST' && pathname === '/auth/login') {
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    const found = state.users.find((u) => u.email.toLowerCase() === email);
    if (!found || found.password !== password) {
      throw new LocalApiError(401, 'Invalid email or password.');
    }
    state.currentUserId = found.id;
    saveState(state);
    return {
      data: {
        user: toAuthSummary(found),
        accessToken: `demo_jwt_${found.id}_${Date.now()}`,
        refreshToken: `demo_refresh_${found.id}`,
      } as unknown as T,
    };
  }

  if (method === 'POST' && pathname === '/auth/register') {
    const email = String(body?.email ?? '').trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === email)) {
      throw new LocalApiError(409, 'An account with this email already exists.');
    }
    const created: StoreUserAccount = {
      id: `usr_${Date.now()}`,
      email,
      password: String(body?.password ?? 'Customer@12345'),
      firstName: String(body?.firstName ?? 'Athlete'),
      lastName: String(body?.lastName ?? 'Member'),
      phone: String(body?.phone ?? ''),
      roleSlug: 'CUSTOMER',
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };
    state.users.push(created);
    state.currentUserId = created.id;
    state.notifications.unshift({
      id: `ntf_${Date.now()}`,
      userId: created.id,
      title: 'Welcome to SM Sports Club',
      message: 'Use code WELCOME500 at checkout for Rs 500 off orders above Rs 2,999.',
      isRead: false,
      createdAt: new Date().toISOString(),
    });
    saveState(state);
    return {
      data: {
        user: toAuthSummary(created),
        accessToken: `demo_jwt_${created.id}_${Date.now()}`,
        refreshToken: `demo_refresh_${created.id}`,
      } as unknown as T,
    };
  }

  if (method === 'POST' && pathname === '/auth/logout') {
    state.currentUserId = null;
    saveState(state);
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'POST' && pathname === '/auth/refresh') {
    return {
      data: {
        accessToken: `demo_jwt_${Date.now()}`,
        refreshToken: `demo_refresh_${Date.now()}`,
      } as unknown as T,
    };
  }

  if (method === 'POST' && (pathname === '/auth/forgot-password' || pathname === '/auth/reset-password' || pathname === '/auth/verify-email')) {
    return { data: { ok: true } as unknown as T };
  }

  // Protected / User routes
  if (method === 'POST' && pathname === '/notifications/newsletter') {
    const email = String(body?.email ?? '').trim().toLowerCase();
    if (!email.includes('@')) {
      throw new LocalApiError(400, 'Please enter a valid email address.');
    }
    if (!state.newsletterEmails.includes(email)) {
      state.newsletterEmails.push(email);
      saveState(state);
    }
    return { data: { ok: true } as unknown as T };
  }

  if (!user) {
    throw new LocalApiError(401, 'Please sign in to continue.');
  }

  if (method === 'GET' && pathname === '/users/me') {
    return {
      data: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        emailVerified: user.emailVerified,
        roleSlug: user.roleSlug,
        createdAt: user.createdAt,
      } as unknown as T,
    };
  }

  if (method === 'PATCH' && pathname === '/users/me') {
    const target = state.users.find((u) => u.id === user.id)!;
    if (body?.firstName) target.firstName = String(body.firstName);
    if (body?.lastName) target.lastName = String(body.lastName);
    if (body?.phone !== undefined) target.phone = String(body.phone);
    saveState(state);
    return { data: toAuthSummary(target) as unknown as T };
  }

  if (method === 'POST' && pathname === '/users/me/password') {
    const target = state.users.find((u) => u.id === user.id)!;
    if (body?.currentPassword && target.password !== body.currentPassword) {
      throw new LocalApiError(400, 'Current password is incorrect.');
    }
    target.password = String(body?.newPassword ?? target.password);
    saveState(state);
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'GET' && pathname === '/users/me/addresses') {
    return { data: state.addresses.filter((a) => a.userId === user.id) as unknown as T };
  }

  if (method === 'POST' && pathname === '/users/me/addresses') {
    const list = state.addresses.filter((a) => a.userId === user.id);
    if (body?.isDefault) {
      list.forEach((a) => {
        a.isDefault = false;
      });
    }
    const created: StoreAddress = {
      id: `addr_${Date.now()}`,
      userId: user.id,
      label: String(body?.label ?? 'Home'),
      recipientName: String(body?.recipientName ?? `${user.firstName} ${user.lastName}`),
      phone: String(body?.phone ?? user.phone ?? ''),
      line1: String(body?.line1 ?? ''),
      line2: body?.line2 ? String(body.line2) : undefined,
      city: String(body?.city ?? ''),
      state: String(body?.state ?? ''),
      postalCode: String(body?.postalCode ?? ''),
      country: 'India',
      isDefault: Boolean(body?.isDefault ?? list.length === 0),
    };
    state.addresses.unshift(created);
    saveState(state);
    return { data: created as unknown as T };
  }

  if (method === 'DELETE' && pathname.startsWith('/users/me/addresses/')) {
    const id = pathname.replace('/users/me/addresses/', '');
    state.addresses = state.addresses.filter((a) => !(a.id === id && a.userId === user.id));
    saveState(state);
    return { data: { ok: true } as unknown as T };
  }

  // Wishlist
  if (method === 'GET' && pathname === '/wishlist') {
    const products = hydrateProducts(state.stockAdjustments, state.reviews);
    const entries = state.wishlist
      .filter((w) => w.userId === user.id)
      .map((w) => {
        const p = products.find((prod) => prod.id === w.productId);
        if (!p) return null;
        return {
          id: w.id,
          productId: p.id,
          variantId: w.variantId ?? p.variants[0]?.id ?? null,
          product: {
            id: p.id,
            name: p.name,
            slug: p.slug,
            pricePaise: p.pricePaise,
            mrpPaise: p.mrpPaise,
            brand: p.brand,
            images: p.images,
            variants: p.variants,
          },
        };
      })
      .filter(Boolean);
    return { data: entries as unknown as T };
  }

  if (method === 'POST' && pathname === '/wishlist') {
    const { productId, variantId } = body ?? {};
    const exists = state.wishlist.find((w) => w.userId === user.id && w.productId === productId);
    if (!exists) {
      state.wishlist.push({
        id: `wl_${Date.now()}`,
        userId: user.id,
        productId,
        variantId,
      });
      saveState(state);
    }
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'DELETE' && pathname.startsWith('/wishlist/')) {
    const productId = pathname.replace('/wishlist/', '');
    state.wishlist = state.wishlist.filter(
      (w) => !(w.userId === user.id && (w.productId === productId || w.id === productId)),
    );
    saveState(state);
    return { data: { ok: true } as unknown as T };
  }

  // Checkout & Razorpay Payment
  if (method === 'POST' && pathname === '/checkout') {
    const address = state.addresses.find((a) => a.id === body?.addressId && a.userId === user.id);
    if (!address) {
      throw new LocalApiError(400, 'Please select a valid delivery address.');
    }
    const products = hydrateProducts(state.stockAdjustments, state.reviews);
    let itemsToOrder: Array<{
      product: LocalProduct;
      variant: LocalProductVariant;
      quantity: number;
    }> = [];

    if (body?.buyNowItem?.variantId) {
      const p = products.find((prod) => prod.variants.some((v) => v.id === body.buyNowItem.variantId));
      const v = p?.variants.find((vr) => vr.id === body.buyNowItem.variantId);
      if (!p || !v) throw new LocalApiError(404, 'Selected Buy Now variant not found.');
      const q = Math.max(1, Number(body.buyNowItem.quantity || 1));
      if (v.availableStock < q) throw new LocalApiError(400, `Insufficient stock for ${p.name}.`);
      itemsToOrder = [{ product: p, variant: v, quantity: q }];
    } else {
      if (state.cartItems.length === 0) {
        throw new LocalApiError(400, 'Your shopping bag is empty.');
      }
      for (const ci of state.cartItems) {
        const p = products.find((prod) => prod.id === ci.productId);
        const v = p?.variants.find((vr) => vr.id === ci.variantId);
        if (!p || !v) continue;
        if (v.availableStock < ci.quantity) {
          throw new LocalApiError(400, `Only ${v.availableStock} left of ${p.name}.`);
        }
        itemsToOrder.push({ product: p, variant: v, quantity: ci.quantity });
      }
    }

    const subtotalPaise = itemsToOrder.reduce((s, it) => s + it.variant.pricePaise * it.quantity, 0);
    const couponCode = String(body?.couponCode ?? state.cartCouponCode ?? '').trim().toUpperCase();
    const coupon = couponCode ? SEED_COUPONS.find((c) => c.code === couponCode && c.isActive) : null;

    let discountPaise = 0;
    let freeShipByCoupon = false;
    if (coupon && subtotalPaise >= coupon.minOrderPaise) {
      if (coupon.type === 'PERCENTAGE') {
        const rawDisc = Math.round((subtotalPaise * coupon.value) / 100);
        discountPaise = coupon.maxDiscountPaise ? Math.min(rawDisc, coupon.maxDiscountPaise) : rawDisc;
      } else if (coupon.type === 'FIXED_PAISE') {
        discountPaise = coupon.value;
      } else if (coupon.type === 'FREE_SHIPPING') {
        freeShipByCoupon = true;
      }
    }

    const net = Math.max(0, subtotalPaise - discountPaise);
    const shippingPaise = net >= FREE_SHIPPING_THRESHOLD_PAISE || freeShipByCoupon ? 0 : STANDARD_SHIPPING_PAISE;
    const totalPaise = net + shippingPaise;
    const isIntraState = address.state.trim().toLowerCase() === 'maharashtra';
    const avgTaxRateBps = itemsToOrder[0]?.product.gstRateBps ?? 1200;
    const taxPaise = Math.round((net * avgTaxRateBps) / (10000 + avgTaxRateBps));

    const paymentMethod = String(body?.paymentMethod ?? 'RAZORPAY_UPI');
    const isCod = paymentMethod === 'COD';
    const orderId = `ord_${Date.now()}`;
    const orderNumber = `SM-2026-${String(1002 + state.orders.length).padStart(4, '0')}`;
    const rzpOrderId = isCod ? null : `order_rzp_${Date.now()}`;

    // Deduct stock immediately
    for (const it of itemsToOrder) {
      state.stockAdjustments[it.variant.id] = (state.stockAdjustments[it.variant.id] ?? 0) - it.quantity;
    }

    const createdOrder: StoreOrderRecord = {
      id: orderId,
      userId: user.id,
      orderNumber,
      status: isCod ? 'CONFIRMED' : 'PENDING',
      paymentStatus: isCod ? 'PENDING' : 'PENDING',
      paymentMethod,
      subtotalPaise,
      discountPaise,
      shippingPaise,
      taxPaise,
      cgstPaise: isIntraState ? Math.floor(taxPaise / 2) : 0,
      sgstPaise: isIntraState ? taxPaise - Math.floor(taxPaise / 2) : 0,
      igstPaise: isIntraState ? 0 : taxPaise,
      totalPaise,
      couponCode: coupon ? coupon.code : null,
      notes: body?.notes ? String(body.notes) : null,
      createdAt: new Date().toISOString(),
      addressSnapshot: {
        recipientName: address.recipientName,
        phone: address.phone,
        line1: address.line1,
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
      },
      items: itemsToOrder.map((it, idx) => ({
        id: `oi_${orderId}_${idx + 1}`,
        productId: it.product.id,
        variantId: it.variant.id,
        productName: it.product.name,
        variantTitle: it.variant.title,
        sku: it.variant.sku,
        imageUrl: it.variant.imageUrl ?? it.product.images[0]?.url ?? null,
        quantity: it.quantity,
        unitPricePaise: it.variant.pricePaise,
        totalPaise: it.variant.pricePaise * it.quantity,
        gstRateBps: it.product.gstRateBps,
      })),
      statusHistory: [
        {
          id: `sh_${Date.now()}_1`,
          fromStatus: null,
          toStatus: isCod ? 'CONFIRMED' : 'PENDING',
          note: isCod
            ? 'COD Order confirmed — packing at Pune fulfillment hub'
            : 'Order created — awaiting Razorpay payment confirmation',
          createdAt: new Date().toISOString(),
        },
      ],
      shipment: isCod
        ? { courierName: 'Delhivery Surface', awbCode: `DL${String(Date.now()).slice(-8)}IN`, status: 'LABEL_CREATED' }
        : null,
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: null,
    };

    state.orders.unshift(createdOrder);
    if (!body?.buyNowItem) {
      state.cartItems = [];
      state.cartCouponCode = null;
    }
    if (isCod) {
      state.notifications.unshift({
        id: `ntf_${Date.now()}`,
        userId: user.id,
        title: `COD Order Confirmed — ${orderNumber}`,
        message: `Your order of ₹${(totalPaise / 100).toLocaleString('en-IN')} is confirmed for doorstep Cash on Delivery.`,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }
    saveState(state);

    return {
      data: {
        order: {
          id: createdOrder.id,
          orderNumber: createdOrder.orderNumber,
          totalPaise: createdOrder.totalPaise,
        },
        razorpay: isCod
          ? null
          : {
              keyId: 'rzp_demo_frontend',
              razorpayOrderId: rzpOrderId,
              amountPaise: totalPaise,
              currency: 'INR',
            },
      } as unknown as T,
    };
  }

  if (method === 'POST' && pathname === '/payments/razorpay/verify') {
    const order = state.orders.find((o) => o.id === body?.orderId && o.userId === user.id);
    if (!order) throw new LocalApiError(404, 'Order not found.');
    order.status = 'CONFIRMED';
    order.paymentStatus = 'CAPTURED';
    order.razorpayPaymentId = body?.razorpayPaymentId ?? `pay_rzp_${Date.now()}`;
    order.shipment = {
      courierName: 'BlueDart Express',
      awbCode: `BD${String(Date.now()).slice(-8)}IN`,
      status: 'READY_FOR_PICKUP',
    };
    order.statusHistory.push({
      id: `sh_${Date.now()}`,
      fromStatus: 'PENDING',
      toStatus: 'CONFIRMED',
      note: `Razorpay payment verified (${order.razorpayPaymentId})`,
      createdAt: new Date().toISOString(),
    });
    state.notifications.unshift({
      id: `ntf_${Date.now()}`,
      userId: user.id,
      title: `Payment Successful — ${order.orderNumber}`,
      message: `₹${(order.totalPaise / 100).toLocaleString('en-IN')} captured via Razorpay. Your GST invoice is ready.`,
      isRead: false,
      createdAt: new Date().toISOString(),
    });
    saveState(state);
    return { data: { verified: true, orderNumber: order.orderNumber } as unknown as T };
  }

  if (method === 'POST' && pathname === '/payments/razorpay/failed') {
    const order = state.orders.find((o) => o.id === body?.orderId && o.userId === user.id);
    if (order) {
      order.paymentStatus = 'FAILED';
      order.status = 'PAYMENT_FAILED';
      order.statusHistory.push({
        id: `sh_${Date.now()}`,
        fromStatus: 'PENDING',
        toStatus: 'PAYMENT_FAILED',
        note: body?.description ?? 'Payment declined at checkout gateway',
        createdAt: new Date().toISOString(),
      });
      // Restock items
      for (const it of order.items) {
        state.stockAdjustments[it.variantId] = (state.stockAdjustments[it.variantId] ?? 0) + it.quantity;
      }
      saveState(state);
    }
    return { data: { recorded: true } as unknown as T };
  }

  // Orders & Invoices
  if (method === 'GET' && pathname === '/orders/my') {
    return { data: state.orders.filter((o) => o.userId === user.id) as unknown as T };
  }

  if (method === 'GET' && pathname.startsWith('/orders/my/')) {
    const orderNumber = pathname.replace('/orders/my/', '');
    const order = state.orders.find((o) => o.userId === user.id && o.orderNumber === orderNumber);
    if (!order) throw new LocalApiError(404, 'Order not found.');
    return { data: order as unknown as T };
  }

  if (method === 'POST' && pathname.startsWith('/orders/my/') && pathname.endsWith('/cancel')) {
    const id = pathname.replace('/orders/my/', '').replace('/cancel', '');
    const order = state.orders.find((o) => o.userId === user.id && o.id === id);
    if (!order) throw new LocalApiError(404, 'Order not found.');
    const prev = order.status;
    order.status = 'CANCELLED';
    order.statusHistory.push({
      id: `sh_${Date.now()}`,
      fromStatus: prev,
      toStatus: 'CANCELLED',
      note: body?.reason ?? 'Cancelled by customer',
      createdAt: new Date().toISOString(),
    });
    for (const it of order.items) {
      state.stockAdjustments[it.variantId] = (state.stockAdjustments[it.variantId] ?? 0) + it.quantity;
    }
    if (order.paymentStatus === 'CAPTURED') {
      order.paymentStatus = 'REFUNDED';
      state.refunds.unshift({
        id: `ref_${Date.now()}`,
        userId: user.id,
        orderId: order.id,
        razorpayRefundId: `rfnd_${Date.now()}`,
        amountPaise: order.totalPaise,
        reason: 'Customer order cancellation refund',
        status: 'PROCESSED',
        createdAt: new Date().toISOString(),
        order: { orderNumber: order.orderNumber },
      });
    }
    saveState(state);
    return { data: order as unknown as T };
  }

  if (method === 'GET' && pathname.startsWith('/orders/') && pathname.endsWith('/invoice')) {
    const orderNumber = pathname.replace('/orders/', '').replace('/invoice', '');
    const order = state.orders.find((o) => o.orderNumber === orderNumber);
    if (!order) throw new LocalApiError(404, 'Invoice unavailable for this order.');
    const lines = [
      'SM SPORTS INDIA PVT LTD - TAX INVOICE (GST COMPLIANT)',
      '---------------------------------------------------------------',
      `Invoice No   : INV-${order.orderNumber}`,
      `Order Number : ${order.orderNumber}`,
      `Order Date   : ${new Date(order.createdAt).toLocaleDateString('en-IN')}`,
      `Payment      : ${order.paymentMethod} (${order.paymentStatus})`,
      '---------------------------------------------------------------',
      `Bill To      : ${order.addressSnapshot.recipientName}`,
      `Address      : ${order.addressSnapshot.line1}`,
      `Location     : ${order.addressSnapshot.city}, ${order.addressSnapshot.state} - ${order.addressSnapshot.postalCode}`,
      '---------------------------------------------------------------',
      'ITEMS:',
      ...order.items.map(
        (i, idx) =>
          `${idx + 1}. ${i.productName.slice(0, 32)} (${i.sku}) x${i.quantity} = ${formatMoneyAscii(i.totalPaise)}`,
      ),
      '---------------------------------------------------------------',
      `Subtotal     : ${formatMoneyAscii(order.subtotalPaise)}`,
      `Discount     : -${formatMoneyAscii(order.discountPaise)}`,
      `Shipping     : ${formatMoneyAscii(order.shippingPaise)}`,
      `Tax (GST)    : ${formatMoneyAscii(order.taxPaise)} (${order.igstPaise > 0 ? 'IGST' : 'CGST+SGST'})`,
      `TOTAL PAID   : ${formatMoneyAscii(order.totalPaise)}`,
      '---------------------------------------------------------------',
      'Thank you for choosing SM Sports India.',
    ];
    return { data: buildMinimalPdfBlob(lines) as unknown as T };
  }

  // Returns, Refunds, Notifications, Tickets, Reviews
  if (method === 'GET' && pathname === '/returns/my') {
    return { data: state.returns.filter((r) => r.userId === user.id) as unknown as T };
  }

  if (method === 'POST' && pathname === '/returns') {
    const order = state.orders.find((o) => o.id === body?.orderId && o.userId === user.id);
    if (!order) throw new LocalApiError(404, 'Order not found.');
    const reqItem = body?.items?.[0];
    const orderItem = order.items.find((i) => i.id === reqItem?.orderItemId) ?? order.items[0];
    const created = {
      id: `ret_${Date.now()}`,
      userId: user.id,
      orderId: order.id,
      returnNumber: `RET-${String(101 + state.returns.length)}`,
      reason: String(body?.reason ?? 'Size / Fit Issue'),
      description: String(body?.description ?? ''),
      status: 'REQUESTED',
      refundAmountPaise: orderItem?.unitPricePaise ?? order.totalPaise,
      createdAt: new Date().toISOString(),
      order: { orderNumber: order.orderNumber },
    };
    state.returns.unshift(created);
    saveState(state);
    return { data: created as unknown as T };
  }

  if (method === 'GET' && pathname === '/refunds/my') {
    return { data: state.refunds.filter((r) => r.userId === user.id) as unknown as T };
  }

  if (method === 'GET' && pathname === '/notifications/my') {
    return { data: state.notifications.filter((n) => n.userId === user.id) as unknown as T };
  }

  if (method === 'PATCH' && pathname === '/notifications/my/read-all') {
    state.notifications
      .filter((n) => n.userId === user.id)
      .forEach((n) => {
        n.isRead = true;
      });
    saveState(state);
    return { data: { ok: true } as unknown as T };
  }

  if (method === 'GET' && pathname === '/support/tickets/my') {
    return { data: state.tickets.filter((t) => t.userId === user.id) as unknown as T };
  }

  if (method === 'POST' && pathname === '/support/tickets') {
    const ticket = {
      id: `tkt_${Date.now()}`,
      userId: user.id,
      ticketNumber: `SM-TKT-${String(200 + state.tickets.length)}`,
      subject: String(body?.subject ?? ''),
      category: String(body?.category ?? 'Order & Delivery'),
      message: String(body?.message ?? ''),
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };
    state.tickets.unshift(ticket);
    saveState(state);
    return { data: ticket as unknown as T };
  }

  if (method === 'POST' && pathname === '/reviews') {
    const rev: LocalReview = {
      id: `rev_${Date.now()}`,
      productId: String(body?.productId ?? ''),
      rating: Number(body?.rating ?? 5),
      title: String(body?.title ?? ''),
      comment: String(body?.comment ?? ''),
      isVerifiedPurchase: true,
      createdAt: new Date().toISOString(),
      user: { firstName: user.firstName, lastName: user.lastName },
    };
    state.reviews.unshift(rev);
    saveState(state);
    return { data: rev as unknown as T };
  }

  throw new LocalApiError(404, `Route not supported: ${method} ${pathname}`);
}
