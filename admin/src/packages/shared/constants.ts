export const ROLE_SLUGS = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  PRODUCT_MANAGER: 'PRODUCT_MANAGER',
  INVENTORY_MANAGER: 'INVENTORY_MANAGER',
  ORDER_MANAGER: 'ORDER_MANAGER',
  ACCOUNTANT: 'ACCOUNTANT',
  CUSTOMER_SUPPORT: 'CUSTOMER_SUPPORT',
  MARKETING_MANAGER: 'MARKETING_MANAGER',
  CUSTOMER: 'CUSTOMER',
} as const;

export type RoleSlug = (typeof ROLE_SLUGS)[keyof typeof ROLE_SLUGS];

export const ADMIN_ROLE_SLUGS: RoleSlug[] = [
  ROLE_SLUGS.SUPER_ADMIN,
  ROLE_SLUGS.ADMIN,
  ROLE_SLUGS.PRODUCT_MANAGER,
  ROLE_SLUGS.INVENTORY_MANAGER,
  ROLE_SLUGS.ORDER_MANAGER,
  ROLE_SLUGS.ACCOUNTANT,
  ROLE_SLUGS.CUSTOMER_SUPPORT,
  ROLE_SLUGS.MARKETING_MANAGER,
];

export const PERMISSION_SLUGS = {
  PRODUCTS_READ: 'products:read',
  PRODUCTS_WRITE: 'products:write',
  PRODUCTS_DELETE: 'products:delete',
  CATEGORIES_WRITE: 'categories:write',
  BRANDS_WRITE: 'brands:write',
  INVENTORY_READ: 'inventory:read',
  INVENTORY_WRITE: 'inventory:write',
  SUPPLIERS_WRITE: 'suppliers:write',
  ORDERS_READ: 'orders:read',
  ORDERS_WRITE: 'orders:write',
  ORDERS_CANCEL: 'orders:cancel',
  RETURNS_WRITE: 'returns:write',
  REFUNDS_PROCESS: 'refunds:process',
  CUSTOMERS_READ: 'customers:read',
  CUSTOMERS_WRITE: 'customers:write',
  ANALYTICS_READ: 'analytics:read',
  REPORTS_EXPORT: 'reports:export',
  COUPONS_WRITE: 'coupons:write',
  REVIEWS_MODERATE: 'reviews:moderate',
  MARKETING_WRITE: 'marketing:write',
  SUPPORT_WRITE: 'support:write',
  SETTINGS_WRITE: 'settings:write',
  ROLES_MANAGE: 'roles:manage',
  AUDIT_READ: 'audit:read',
} as const;

export type PermissionSlug =
  (typeof PERMISSION_SLUGS)[keyof typeof PERMISSION_SLUGS];

export const INDIAN_STATE_CODES: Record<string, string> = {
  'andhra pradesh': '37',
  'arunachal pradesh': '12',
  assam: '18',
  bihar: '10',
  chhattisgarh: '22',
  goa: '30',
  gujarat: '24',
  haryana: '06',
  'himachal pradesh': '02',
  jharkhand: '20',
  karnataka: '29',
  kerala: '32',
  'madhya pradesh': '23',
  maharashtra: '27',
  manipur: '14',
  meghalaya: '17',
  mizoram: '15',
  nagaland: '13',
  odisha: '21',
  punjab: '03',
  rajasthan: '08',
  sikkim: '11',
  'tamil nadu': '33',
  telangana: '36',
  tripura: '16',
  'uttar pradesh': '09',
  uttarakhand: '05',
  'west bengal': '19',
  delhi: '07',
  'new delhi': '07',
  chandigarh: '04',
  puducherry: '34',
  'jammu and kashmir': '01',
  ladakh: '38',
};

export function resolveIndianStateCode(stateName: string): string {
  const normalized = stateName.trim().toLowerCase();
  return INDIAN_STATE_CODES[normalized] ?? '27';
}

export const TOP_SPORTS_CATEGORIES = [
  'Cricket',
  'Football',
  'Badminton',
  'Basketball',
  'Tennis',
  'Running',
  'Gym',
  'Fitness',
  'Yoga',
  'Swimming',
  'Cycling',
  'Outdoor',
  'Sportswear',
  'Sports Shoes',
  'Accessories',
] as const;

export const ORDER_STATUS_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'PACKED', 'CANCELLED'],
  PROCESSING: ['PACKED', 'SHIPPED', 'CANCELLED'],
  PACKED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['OUT_FOR_DELIVERY', 'DELIVERED'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: ['RETURN_REQUESTED'],
  RETURN_REQUESTED: ['RETURNED', 'DELIVERED'],
  RETURNED: ['REFUNDED'],
  CANCELLED: ['REFUNDED'],
  REFUNDED: [],
};
