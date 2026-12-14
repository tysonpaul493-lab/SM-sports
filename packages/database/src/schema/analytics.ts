/**
 * Analytics domain definitions & profit semantics.
 * Analytics metrics are computed directly via SQL aggregations across Order, OrderItem,
 * Payment, Refund, Inventory, and User tables (no synthetic client-side multipliers).
 */
export const SETTLED_ORDER_STATUSES = [
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
] as const;

export const DELIVERED_ORDER_STATUSES = ['DELIVERED'] as const;

export const EXCLUDED_ORDER_STATUSES = ['CANCELLED', 'RETURNED', 'REFUNDED'] as const;

export interface ProfitBreakdownSummary {
  /** Realized gross profit on paid & delivered orders minus processed refunds and unit cost */
  actualProfitPaise: number;
  /** Estimated gross profit across all active (non-cancelled/refunded) orders */
  estimatedProfitPaise: number;
}
