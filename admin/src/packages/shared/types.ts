import type { RoleSlug } from './constants';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface AuthUserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  isEmailVerified: boolean;
  twoFactorEnabled: boolean;
  role: RoleSlug;
  permissions: string[];
}

export interface AnalyticsOverviewDto {
  totalRevenuePaise: number;
  dailyRevenuePaise: number;
  monthlyRevenuePaise: number;
  yearlyRevenuePaise: number;
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  totalCustomers: number;
  newCustomersThisMonth: number;
  totalProducts: number;
  totalUnitsSold: number;
  lowStockCount: number;
  outOfStockCount: number;
  refundAmountPaise: number;
  averageOrderValuePaise: number;
  estimatedProfitPaise: number;
}

export interface MonthlyProductReportRow {
  productId: string;
  productName: string;
  sku: string;
  categoryName: string;
  openingStock: number;
  unitsSold: number;
  returnedUnits: number;
  closingStock: number;
  grossSalesPaise: number;
  discountsPaise: number;
  netSalesPaise: number;
  costOfGoodsPaise: number;
  estimatedProfitPaise: number;
}
