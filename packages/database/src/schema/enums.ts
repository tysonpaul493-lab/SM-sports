import { pgEnum } from 'drizzle-orm/pg-core';

export const productStatusEnum = pgEnum('ProductStatus', [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
]);

export const stockMovementTypeEnum = pgEnum('StockMovementType', [
  'STOCK_IN',
  'STOCK_OUT',
  'ADJUSTMENT',
  'RESERVE',
  'RELEASE',
  'DAMAGED',
  'RETURNED',
  'PURCHASE_RECEIPT',
]);

export const purchaseOrderStatusEnum = pgEnum('PurchaseOrderStatus', [
  'DRAFT',
  'ORDERED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
]);

export const orderStatusEnum = pgEnum('OrderStatus', [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'RETURN_REQUESTED',
  'RETURNED',
  'REFUNDED',
]);

export const paymentStatusEnum = pgEnum('PaymentStatus', [
  'PENDING',
  'AUTHORIZED',
  'PAID',
  'FAILED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
]);

export const paymentMethodEnum = pgEnum('PaymentMethod', [
  'RAZORPAY_UPI',
  'RAZORPAY_CARD',
  'RAZORPAY_NETBANKING',
  'RAZORPAY_WALLET',
  'COD',
]);

export const gatewayPaymentStatusEnum = pgEnum('GatewayPaymentStatus', [
  'CREATED',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
]);

export const webhookEventStatusEnum = pgEnum('WebhookEventStatus', [
  'RECEIVED',
  'PROCESSED',
  'IGNORED',
  'FAILED',
]);

export const refundStatusEnum = pgEnum('RefundStatus', [
  'PENDING',
  'PROCESSED',
  'FAILED',
]);

export const couponTypeEnum = pgEnum('CouponType', [
  'PERCENTAGE',
  'FIXED_PAISE',
  'FREE_SHIPPING',
]);

export const shipmentStatusEnum = pgEnum('ShipmentStatus', [
  'PENDING',
  'AWB_ASSIGNED',
  'PICKUP_SCHEDULED',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'RTO',
  'CANCELLED',
]);

export const returnStatusEnum = pgEnum('ReturnStatus', [
  'REQUESTED',
  'APPROVED',
  'REJECTED',
  'PICKUP_SCHEDULED',
  'RECEIVED',
  'REFUNDED',
]);

export const notificationChannelEnum = pgEnum('NotificationChannel', [
  'IN_APP',
  'EMAIL',
  'WHATSAPP',
  'SMS',
]);

export const notificationStatusEnum = pgEnum('NotificationStatus', [
  'PENDING',
  'SENT',
  'FAILED',
]);

export const bannerPlacementEnum = pgEnum('BannerPlacement', [
  'HERO_SLIDER',
  'CAMPAIGN_TOP',
  'MID_PROMO',
  'CATEGORY_SPOTLIGHT',
]);

export const ticketPriorityEnum = pgEnum('TicketPriority', [
  'LOW',
  'MEDIUM',
  'HIGH',
  'URGENT',
]);

export const ticketStatusEnum = pgEnum('TicketStatus', [
  'OPEN',
  'IN_PROGRESS',
  'WAITING_CUSTOMER',
  'RESOLVED',
  'CLOSED',
]);
