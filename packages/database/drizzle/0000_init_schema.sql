CREATE TYPE "public"."BannerPlacement" AS ENUM('HERO_SLIDER', 'CAMPAIGN_TOP', 'MID_PROMO', 'CATEGORY_SPOTLIGHT');--> statement-breakpoint
CREATE TYPE "public"."CouponType" AS ENUM('PERCENTAGE', 'FIXED_PAISE', 'FREE_SHIPPING');--> statement-breakpoint
CREATE TYPE "public"."GatewayPaymentStatus" AS ENUM('CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."NotificationChannel" AS ENUM('IN_APP', 'EMAIL', 'WHATSAPP', 'SMS');--> statement-breakpoint
CREATE TYPE "public"."NotificationStatus" AS ENUM('PENDING', 'SENT', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."OrderStatus" AS ENUM('PENDING', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."PaymentMethod" AS ENUM('RAZORPAY_UPI', 'RAZORPAY_CARD', 'RAZORPAY_NETBANKING', 'RAZORPAY_WALLET', 'COD');--> statement-breakpoint
CREATE TYPE "public"."PaymentStatus" AS ENUM('PENDING', 'AUTHORIZED', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."ProductStatus" AS ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."PurchaseOrderStatus" AS ENUM('DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."RefundStatus" AS ENUM('PENDING', 'PROCESSED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."ReturnStatus" AS ENUM('REQUESTED', 'APPROVED', 'REJECTED', 'PICKUP_SCHEDULED', 'RECEIVED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."ShipmentStatus" AS ENUM('PENDING', 'AWB_ASSIGNED', 'PICKUP_SCHEDULED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RTO', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."StockMovementType" AS ENUM('STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'RESERVE', 'RELEASE', 'DAMAGED', 'RETURNED', 'PURCHASE_RECEIPT');--> statement-breakpoint
CREATE TYPE "public"."TicketPriority" AS ENUM('LOW', 'MEDIUM', 'HIGH', 'URGENT');--> statement-breakpoint
CREATE TYPE "public"."TicketStatus" AS ENUM('OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."WebhookEventStatus" AS ENUM('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED');--> statement-breakpoint
CREATE TABLE "Role" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"isSystem" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Permission" (
	"id" text PRIMARY KEY NOT NULL,
	"resource" text NOT NULL,
	"action" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "RolePermission" (
	"roleId" text NOT NULL,
	"permissionId" text NOT NULL,
	CONSTRAINT "RolePermission_pkey" PRIMARY KEY("roleId","permissionId")
);
--> statement-breakpoint
CREATE TABLE "User" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"passwordHash" text NOT NULL,
	"firstName" text NOT NULL,
	"lastName" text NOT NULL,
	"avatarUrl" text,
	"isEmailVerified" boolean DEFAULT false NOT NULL,
	"emailVerifiedAt" timestamp (3),
	"emailVerifyTokenHash" text,
	"emailVerifyExpiresAt" timestamp (3),
	"resetPasswordTokenHash" text,
	"resetPasswordExpiresAt" timestamp (3),
	"twoFactorEnabled" boolean DEFAULT false NOT NULL,
	"twoFactorSecret" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"lastLoginAt" timestamp (3),
	"roleId" text NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "LoginAudit" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text,
	"email" text NOT NULL,
	"portal" text DEFAULT 'STOREFRONT' NOT NULL,
	"success" boolean NOT NULL,
	"reason" text,
	"ipAddress" text,
	"userAgent" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "RefreshToken" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"tokenHash" text NOT NULL,
	"familyId" text NOT NULL,
	"replacedById" text,
	"ipAddress" text,
	"userAgent" text,
	"expiresAt" timestamp (3) NOT NULL,
	"revokedAt" timestamp (3),
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Address" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"label" text DEFAULT 'Home' NOT NULL,
	"recipientName" text NOT NULL,
	"phone" text NOT NULL,
	"line1" text NOT NULL,
	"line2" text,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"postalCode" text NOT NULL,
	"country" text DEFAULT 'India' NOT NULL,
	"gstin" text,
	"isDefault" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Category" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"imageUrl" text,
	"icon" text,
	"parentId" text,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"isFeatured" boolean DEFAULT false NOT NULL,
	"metaTitle" text,
	"metaDescription" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Brand" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logoUrl" text,
	"bannerUrl" text,
	"description" text,
	"country" text,
	"isFeatured" boolean DEFAULT false NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ProductAttribute" (
	"id" text PRIMARY KEY NOT NULL,
	"productId" text NOT NULL,
	"groupName" text DEFAULT 'General' NOT NULL,
	"name" text NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Product" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"skuPrefix" text NOT NULL,
	"shortDescription" text NOT NULL,
	"description" text NOT NULL,
	"specifications" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sizeGuide" jsonb,
	"warrantyInfo" text,
	"videoUrl" text,
	"categoryId" text NOT NULL,
	"brandId" text NOT NULL,
	"mrpPaise" integer NOT NULL,
	"pricePaise" integer NOT NULL,
	"costPricePaise" integer DEFAULT 0 NOT NULL,
	"gstRateBps" integer DEFAULT 1800 NOT NULL,
	"hsnCode" text DEFAULT '9506' NOT NULL,
	"weightGrams" integer DEFAULT 500 NOT NULL,
	"isFeatured" boolean DEFAULT false NOT NULL,
	"isTrending" boolean DEFAULT false NOT NULL,
	"isBestSeller" boolean DEFAULT false NOT NULL,
	"isNewArrival" boolean DEFAULT true NOT NULL,
	"status" "ProductStatus" DEFAULT 'PUBLISHED' NOT NULL,
	"ratingAvg" double precision DEFAULT 0 NOT NULL,
	"reviewCount" integer DEFAULT 0 NOT NULL,
	"metaTitle" text,
	"metaDescription" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ProductImage" (
	"id" text PRIMARY KEY NOT NULL,
	"productId" text NOT NULL,
	"url" text NOT NULL,
	"altText" text,
	"publicId" text,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"isPrimary" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ProductVariant" (
	"id" text PRIMARY KEY NOT NULL,
	"productId" text NOT NULL,
	"sku" text NOT NULL,
	"title" text NOT NULL,
	"size" text,
	"color" text,
	"colorHex" text,
	"weight" text,
	"mrpPaise" integer NOT NULL,
	"pricePaise" integer NOT NULL,
	"costPricePaise" integer DEFAULT 0 NOT NULL,
	"imageUrl" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Inventory" (
	"id" text PRIMARY KEY NOT NULL,
	"variantId" text NOT NULL,
	"quantityOnHand" integer DEFAULT 0 NOT NULL,
	"quantityReserved" integer DEFAULT 0 NOT NULL,
	"quantityDamaged" integer DEFAULT 0 NOT NULL,
	"lowStockThreshold" integer DEFAULT 5 NOT NULL,
	"reorderPoint" integer DEFAULT 10 NOT NULL,
	"warehouseLocation" text DEFAULT 'WH-MUM-01' NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "StockMovement" (
	"id" text PRIMARY KEY NOT NULL,
	"variantId" text NOT NULL,
	"inventoryId" text NOT NULL,
	"type" "StockMovementType" NOT NULL,
	"quantityDelta" integer NOT NULL,
	"balanceAfter" integer NOT NULL,
	"referenceType" text,
	"referenceId" text,
	"reason" text NOT NULL,
	"performedById" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Supplier" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"contactName" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"gstin" text,
	"address" text NOT NULL,
	"paymentTerms" text DEFAULT 'Net 30' NOT NULL,
	"leadTimeDays" integer DEFAULT 7 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "PurchaseOrderItem" (
	"id" text PRIMARY KEY NOT NULL,
	"purchaseOrderId" text NOT NULL,
	"variantId" text NOT NULL,
	"quantityOrdered" integer NOT NULL,
	"quantityReceived" integer DEFAULT 0 NOT NULL,
	"unitCostPaise" integer NOT NULL,
	"totalPaise" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "PurchaseOrder" (
	"id" text PRIMARY KEY NOT NULL,
	"poNumber" text NOT NULL,
	"supplierId" text NOT NULL,
	"status" "PurchaseOrderStatus" DEFAULT 'DRAFT' NOT NULL,
	"expectedDate" timestamp (3),
	"receivedDate" timestamp (3),
	"subtotalPaise" integer DEFAULT 0 NOT NULL,
	"taxPaise" integer DEFAULT 0 NOT NULL,
	"totalPaise" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"createdById" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "CartItem" (
	"id" text PRIMARY KEY NOT NULL,
	"cartId" text NOT NULL,
	"variantId" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Cart" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text,
	"sessionId" text,
	"couponId" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "WishlistItem" (
	"id" text PRIMARY KEY NOT NULL,
	"wishlistId" text NOT NULL,
	"productId" text NOT NULL,
	"variantId" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Wishlist" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "CouponUsage" (
	"id" text PRIMARY KEY NOT NULL,
	"couponId" text NOT NULL,
	"userId" text NOT NULL,
	"orderId" text NOT NULL,
	"discountPaise" integer NOT NULL,
	"usedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Coupon" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"type" "CouponType" NOT NULL,
	"value" integer NOT NULL,
	"maxDiscountPaise" integer,
	"minOrderPaise" integer DEFAULT 0 NOT NULL,
	"usageLimit" integer,
	"perUserLimit" integer DEFAULT 1 NOT NULL,
	"usedCount" integer DEFAULT 0 NOT NULL,
	"applicableCategoryIds" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"startsAt" timestamp (3) NOT NULL,
	"expiresAt" timestamp (3) NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "OrderItem" (
	"id" text PRIMARY KEY NOT NULL,
	"orderId" text NOT NULL,
	"productId" text NOT NULL,
	"variantId" text NOT NULL,
	"productName" text NOT NULL,
	"variantTitle" text NOT NULL,
	"sku" text NOT NULL,
	"hsnCode" text DEFAULT '9506' NOT NULL,
	"imageUrl" text,
	"quantity" integer NOT NULL,
	"unitMrpPaise" integer NOT NULL,
	"unitPricePaise" integer NOT NULL,
	"unitCostPaise" integer DEFAULT 0 NOT NULL,
	"discountPaise" integer DEFAULT 0 NOT NULL,
	"gstRateBps" integer DEFAULT 1800 NOT NULL,
	"taxPaise" integer DEFAULT 0 NOT NULL,
	"totalPaise" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "OrderStatusHistory" (
	"id" text PRIMARY KEY NOT NULL,
	"orderId" text NOT NULL,
	"fromStatus" "OrderStatus",
	"toStatus" "OrderStatus" NOT NULL,
	"note" text,
	"changedById" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Order" (
	"id" text PRIMARY KEY NOT NULL,
	"orderNumber" text NOT NULL,
	"invoiceNumber" text,
	"userId" text NOT NULL,
	"addressSnapshot" jsonb NOT NULL,
	"billingSnapshot" jsonb NOT NULL,
	"status" "OrderStatus" DEFAULT 'PENDING' NOT NULL,
	"paymentStatus" "PaymentStatus" DEFAULT 'PENDING' NOT NULL,
	"paymentMethod" "PaymentMethod" DEFAULT 'RAZORPAY_UPI' NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"subtotalPaise" integer NOT NULL,
	"discountPaise" integer DEFAULT 0 NOT NULL,
	"couponCode" text,
	"shippingPaise" integer DEFAULT 0 NOT NULL,
	"cgstPaise" integer DEFAULT 0 NOT NULL,
	"sgstPaise" integer DEFAULT 0 NOT NULL,
	"igstPaise" integer DEFAULT 0 NOT NULL,
	"taxPaise" integer DEFAULT 0 NOT NULL,
	"totalPaise" integer NOT NULL,
	"estimatedDeliveryAt" timestamp (3),
	"deliveredAt" timestamp (3),
	"cancelledAt" timestamp (3),
	"cancelReason" text,
	"notes" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "PaymentWebhookEvent" (
	"id" text PRIMARY KEY NOT NULL,
	"eventId" text NOT NULL,
	"eventType" text NOT NULL,
	"razorpayOrderId" text,
	"razorpayPaymentId" text,
	"payload" jsonb NOT NULL,
	"signature" text NOT NULL,
	"status" "WebhookEventStatus" DEFAULT 'RECEIVED' NOT NULL,
	"errorMessage" text,
	"processedAt" timestamp (3),
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Payment" (
	"id" text PRIMARY KEY NOT NULL,
	"orderId" text NOT NULL,
	"gateway" text DEFAULT 'RAZORPAY' NOT NULL,
	"razorpayOrderId" text,
	"razorpayPaymentId" text,
	"razorpaySignature" text,
	"method" text,
	"bank" text,
	"wallet" text,
	"vpa" text,
	"cardNetwork" text,
	"cardLast4" text,
	"amountPaise" integer NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"status" "GatewayPaymentStatus" DEFAULT 'CREATED' NOT NULL,
	"failureCode" text,
	"failureReason" text,
	"rawPayload" jsonb,
	"capturedAt" timestamp (3),
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Refund" (
	"id" text PRIMARY KEY NOT NULL,
	"orderId" text NOT NULL,
	"paymentId" text NOT NULL,
	"returnRequestId" text,
	"razorpayRefundId" text,
	"amountPaise" integer NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"reason" text NOT NULL,
	"status" "RefundStatus" DEFAULT 'PENDING' NOT NULL,
	"processedById" text,
	"processedAt" timestamp (3),
	"rawPayload" jsonb,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Shipment" (
	"id" text PRIMARY KEY NOT NULL,
	"orderId" text NOT NULL,
	"provider" text DEFAULT 'SHIPROCKET' NOT NULL,
	"shiprocketOrderId" text,
	"shiprocketShipmentId" text,
	"awbCode" text,
	"courierName" text,
	"trackingUrl" text,
	"status" "ShipmentStatus" DEFAULT 'PENDING' NOT NULL,
	"weightGrams" integer DEFAULT 500 NOT NULL,
	"labelUrl" text,
	"estimatedDelivery" timestamp (3),
	"shippedAt" timestamp (3),
	"deliveredAt" timestamp (3),
	"rawResponse" jsonb,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ReturnItem" (
	"id" text PRIMARY KEY NOT NULL,
	"returnRequestId" text NOT NULL,
	"orderItemId" text NOT NULL,
	"quantity" integer NOT NULL,
	"condition" text DEFAULT 'TRIED_ON' NOT NULL,
	"restockable" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ReturnRequest" (
	"id" text PRIMARY KEY NOT NULL,
	"returnNumber" text NOT NULL,
	"orderId" text NOT NULL,
	"userId" text NOT NULL,
	"reason" text NOT NULL,
	"description" text NOT NULL,
	"status" "ReturnStatus" DEFAULT 'REQUESTED' NOT NULL,
	"pickupAwb" text,
	"adminNotes" text,
	"refundAmountPaise" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Review" (
	"id" text PRIMARY KEY NOT NULL,
	"productId" text NOT NULL,
	"userId" text NOT NULL,
	"orderId" text,
	"rating" integer NOT NULL,
	"title" text NOT NULL,
	"comment" text NOT NULL,
	"isVerifiedPurchase" boolean DEFAULT false NOT NULL,
	"isApproved" boolean DEFAULT true NOT NULL,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"helpfulCount" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Notification" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text,
	"channel" "NotificationChannel" DEFAULT 'IN_APP' NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"isRead" boolean DEFAULT false NOT NULL,
	"sentAt" timestamp (3),
	"status" "NotificationStatus" DEFAULT 'PENDING' NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "AuditLog" (
	"id" text PRIMARY KEY NOT NULL,
	"actorId" text,
	"actorEmail" text NOT NULL,
	"actorRole" text NOT NULL,
	"action" text NOT NULL,
	"entityType" text NOT NULL,
	"entityId" text,
	"beforeData" jsonb,
	"afterData" jsonb,
	"ipAddress" text,
	"userAgent" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Article" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"excerpt" text NOT NULL,
	"content" text NOT NULL,
	"coverImage" text NOT NULL,
	"categoryTag" text NOT NULL,
	"authorName" text NOT NULL,
	"readMinutes" integer DEFAULT 5 NOT NULL,
	"isPublished" boolean DEFAULT true NOT NULL,
	"publishedAt" timestamp (3) DEFAULT now() NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Banner" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"badgeText" text,
	"ctaText" text,
	"ctaLink" text,
	"imageUrl" text NOT NULL,
	"mobileImageUrl" text,
	"placement" "BannerPlacement" DEFAULT 'HERO_SLIDER' NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"startsAt" timestamp (3),
	"endsAt" timestamp (3),
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "NewsletterSubscriber" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"subscribedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "SupportTicket" (
	"id" text PRIMARY KEY NOT NULL,
	"ticketNumber" text NOT NULL,
	"userId" text NOT NULL,
	"orderId" text,
	"subject" text NOT NULL,
	"category" text NOT NULL,
	"priority" "TicketPriority" DEFAULT 'MEDIUM' NOT NULL,
	"status" "TicketStatus" DEFAULT 'OPEN' NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"assignedToId" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Testimonial" (
	"id" text PRIMARY KEY NOT NULL,
	"authorName" text NOT NULL,
	"authorRole" text NOT NULL,
	"sport" text NOT NULL,
	"quote" text NOT NULL,
	"rating" integer DEFAULT 5 NOT NULL,
	"avatarUrl" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "StoreSettings" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"storeName" text DEFAULT 'SM Sports' NOT NULL,
	"legalName" text DEFAULT 'SM Sports Retail Pvt. Ltd.' NOT NULL,
	"gstin" text DEFAULT '27AABCS1429B1Z5' NOT NULL,
	"pan" text DEFAULT 'AABCS1429B' NOT NULL,
	"supportEmail" text DEFAULT 'support@smsports.in' NOT NULL,
	"supportPhone" text DEFAULT '+91 22 4890 2211' NOT NULL,
	"addressLine1" text DEFAULT 'Plot 42, Sports Complex Industrial Estate, Lower Parel' NOT NULL,
	"city" text DEFAULT 'Mumbai' NOT NULL,
	"state" text DEFAULT 'Maharashtra' NOT NULL,
	"stateCode" text DEFAULT '27' NOT NULL,
	"postalCode" text DEFAULT '400013' NOT NULL,
	"freeShippingThresholdPaise" integer DEFAULT 199900 NOT NULL,
	"flatShippingPaise" integer DEFAULT 9900 NOT NULL,
	"defaultGstRateBps" integer DEFAULT 1800 NOT NULL,
	"invoicePrefix" text DEFAULT 'SMS-INV' NOT NULL,
	"orderPrefix" text DEFAULT 'SMS-ORD' NOT NULL,
	"returnWindowDays" integer DEFAULT 14 NOT NULL,
	"razorpayEnabled" boolean DEFAULT true NOT NULL,
	"codEnabled" boolean DEFAULT true NOT NULL,
	"codMaxOrderPaise" integer DEFAULT 1500000 NOT NULL,
	"whatsappEnabled" boolean DEFAULT false NOT NULL,
	"smsEnabled" boolean DEFAULT false NOT NULL,
	"maintenanceMode" boolean DEFAULT false NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_Role_id_fk" FOREIGN KEY ("roleId") REFERENCES "public"."Role"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_Permission_id_fk" FOREIGN KEY ("permissionId") REFERENCES "public"."Permission"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_Role_id_fk" FOREIGN KEY ("roleId") REFERENCES "public"."Role"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "LoginAudit" ADD CONSTRAINT "LoginAudit_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Address" ADD CONSTRAINT "Address_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_Category_id_fk" FOREIGN KEY ("parentId") REFERENCES "public"."Category"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ProductAttribute" ADD CONSTRAINT "ProductAttribute_productId_Product_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_Category_id_fk" FOREIGN KEY ("categoryId") REFERENCES "public"."Category"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Product" ADD CONSTRAINT "Product_brandId_Brand_id_fk" FOREIGN KEY ("brandId") REFERENCES "public"."Brand"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productId_Product_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_Product_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_variantId_ProductVariant_id_fk" FOREIGN KEY ("variantId") REFERENCES "public"."ProductVariant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_variantId_ProductVariant_id_fk" FOREIGN KEY ("variantId") REFERENCES "public"."ProductVariant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_inventoryId_Inventory_id_fk" FOREIGN KEY ("inventoryId") REFERENCES "public"."Inventory"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_performedById_User_id_fk" FOREIGN KEY ("performedById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_purchaseOrderId_PurchaseOrder_id_fk" FOREIGN KEY ("purchaseOrderId") REFERENCES "public"."PurchaseOrder"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_variantId_ProductVariant_id_fk" FOREIGN KEY ("variantId") REFERENCES "public"."ProductVariant"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_Supplier_id_fk" FOREIGN KEY ("supplierId") REFERENCES "public"."Supplier"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_createdById_User_id_fk" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_cartId_Cart_id_fk" FOREIGN KEY ("cartId") REFERENCES "public"."Cart"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_variantId_ProductVariant_id_fk" FOREIGN KEY ("variantId") REFERENCES "public"."ProductVariant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Cart" ADD CONSTRAINT "Cart_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Cart" ADD CONSTRAINT "Cart_couponId_Coupon_id_fk" FOREIGN KEY ("couponId") REFERENCES "public"."Coupon"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_wishlistId_Wishlist_id_fk" FOREIGN KEY ("wishlistId") REFERENCES "public"."Wishlist"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_productId_Product_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_variantId_ProductVariant_id_fk" FOREIGN KEY ("variantId") REFERENCES "public"."ProductVariant"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Wishlist" ADD CONSTRAINT "Wishlist_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_couponId_Coupon_id_fk" FOREIGN KEY ("couponId") REFERENCES "public"."Coupon"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_orderId_Order_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_Order_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_Product_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_variantId_ProductVariant_id_fk" FOREIGN KEY ("variantId") REFERENCES "public"."ProductVariant"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_orderId_Order_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_Order_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_orderId_Order_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_paymentId_Payment_id_fk" FOREIGN KEY ("paymentId") REFERENCES "public"."Payment"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_returnRequestId_ReturnRequest_id_fk" FOREIGN KEY ("returnRequestId") REFERENCES "public"."ReturnRequest"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_processedById_User_id_fk" FOREIGN KEY ("processedById") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_orderId_Order_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ReturnItem" ADD CONSTRAINT "ReturnItem_returnRequestId_ReturnRequest_id_fk" FOREIGN KEY ("returnRequestId") REFERENCES "public"."ReturnRequest"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ReturnItem" ADD CONSTRAINT "ReturnItem_orderItemId_OrderItem_id_fk" FOREIGN KEY ("orderItemId") REFERENCES "public"."OrderItem"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ReturnRequest" ADD CONSTRAINT "ReturnRequest_orderId_Order_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ReturnRequest" ADD CONSTRAINT "ReturnRequest_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Review" ADD CONSTRAINT "Review_productId_Product_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."Product"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Review" ADD CONSTRAINT "Review_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Review" ADD CONSTRAINT "Review_orderId_Order_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."Order"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_User_id_fk" FOREIGN KEY ("actorId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_User_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_assignedToId_User_id_fk" FOREIGN KEY ("assignedToId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "Role_name_key" ON "Role" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "Role_slug_key" ON "Role" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "Permission_slug_key" ON "Permission" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "Permission_resource_action_key" ON "Permission" USING btree ("resource","action");--> statement-breakpoint
CREATE UNIQUE INDEX "User_email_key" ON "User" USING btree ("email");--> statement-breakpoint
CREATE INDEX "User_roleId_idx" ON "User" USING btree ("roleId");--> statement-breakpoint
CREATE INDEX "User_createdAt_idx" ON "User" USING btree ("createdAt");--> statement-breakpoint
CREATE INDEX "LoginAudit_userId_idx" ON "LoginAudit" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "LoginAudit_email_idx" ON "LoginAudit" USING btree ("email");--> statement-breakpoint
CREATE INDEX "LoginAudit_createdAt_idx" ON "LoginAudit" USING btree ("createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken" USING btree ("tokenHash");--> statement-breakpoint
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "RefreshToken_familyId_idx" ON "RefreshToken" USING btree ("familyId");--> statement-breakpoint
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken" USING btree ("expiresAt");--> statement-breakpoint
CREATE INDEX "Address_userId_idx" ON "Address" USING btree ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "Category_slug_key" ON "Category" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "Category_parentId_idx" ON "Category" USING btree ("parentId");--> statement-breakpoint
CREATE INDEX "Category_isActive_sortOrder_idx" ON "Category" USING btree ("isActive","sortOrder");--> statement-breakpoint
CREATE UNIQUE INDEX "Brand_name_key" ON "Brand" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "Brand_slug_key" ON "Brand" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "ProductAttribute_productId_idx" ON "ProductAttribute" USING btree ("productId");--> statement-breakpoint
CREATE INDEX "ProductAttribute_name_value_idx" ON "ProductAttribute" USING btree ("name","value");--> statement-breakpoint
CREATE UNIQUE INDEX "Product_slug_key" ON "Product" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "Product_skuPrefix_key" ON "Product" USING btree ("skuPrefix");--> statement-breakpoint
CREATE INDEX "Product_categoryId_status_idx" ON "Product" USING btree ("categoryId","status");--> statement-breakpoint
CREATE INDEX "Product_brandId_status_idx" ON "Product" USING btree ("brandId","status");--> statement-breakpoint
CREATE INDEX "Product_status_isFeatured_idx" ON "Product" USING btree ("status","isFeatured");--> statement-breakpoint
CREATE INDEX "Product_status_isTrending_idx" ON "Product" USING btree ("status","isTrending");--> statement-breakpoint
CREATE INDEX "Product_status_isBestSeller_idx" ON "Product" USING btree ("status","isBestSeller");--> statement-breakpoint
CREATE INDEX "Product_status_isNewArrival_idx" ON "Product" USING btree ("status","isNewArrival");--> statement-breakpoint
CREATE INDEX "Product_pricePaise_idx" ON "Product" USING btree ("pricePaise");--> statement-breakpoint
CREATE INDEX "ProductImage_productId_sortOrder_idx" ON "ProductImage" USING btree ("productId","sortOrder");--> statement-breakpoint
CREATE UNIQUE INDEX "ProductVariant_sku_key" ON "ProductVariant" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "ProductVariant_productId_isActive_idx" ON "ProductVariant" USING btree ("productId","isActive");--> statement-breakpoint
CREATE INDEX "ProductVariant_size_idx" ON "ProductVariant" USING btree ("size");--> statement-breakpoint
CREATE INDEX "ProductVariant_color_idx" ON "ProductVariant" USING btree ("color");--> statement-breakpoint
CREATE UNIQUE INDEX "Inventory_variantId_key" ON "Inventory" USING btree ("variantId");--> statement-breakpoint
CREATE INDEX "Inventory_quantityOnHand_idx" ON "Inventory" USING btree ("quantityOnHand");--> statement-breakpoint
CREATE INDEX "StockMovement_variantId_createdAt_idx" ON "StockMovement" USING btree ("variantId","createdAt");--> statement-breakpoint
CREATE INDEX "StockMovement_type_createdAt_idx" ON "StockMovement" USING btree ("type","createdAt");--> statement-breakpoint
CREATE INDEX "StockMovement_referenceType_referenceId_idx" ON "StockMovement" USING btree ("referenceType","referenceId");--> statement-breakpoint
CREATE UNIQUE INDEX "Supplier_code_key" ON "Supplier" USING btree ("code");--> statement-breakpoint
CREATE INDEX "PurchaseOrderItem_purchaseOrderId_idx" ON "PurchaseOrderItem" USING btree ("purchaseOrderId");--> statement-breakpoint
CREATE UNIQUE INDEX "PurchaseOrder_poNumber_key" ON "PurchaseOrder" USING btree ("poNumber");--> statement-breakpoint
CREATE INDEX "PurchaseOrder_supplierId_status_idx" ON "PurchaseOrder" USING btree ("supplierId","status");--> statement-breakpoint
CREATE UNIQUE INDEX "CartItem_cartId_variantId_key" ON "CartItem" USING btree ("cartId","variantId");--> statement-breakpoint
CREATE UNIQUE INDEX "Cart_userId_key" ON "Cart" USING btree ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "Cart_sessionId_key" ON "Cart" USING btree ("sessionId");--> statement-breakpoint
CREATE UNIQUE INDEX "WishlistItem_wishlistId_productId_key" ON "WishlistItem" USING btree ("wishlistId","productId");--> statement-breakpoint
CREATE UNIQUE INDEX "Wishlist_userId_key" ON "Wishlist" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "CouponUsage_couponId_userId_idx" ON "CouponUsage" USING btree ("couponId","userId");--> statement-breakpoint
CREATE INDEX "CouponUsage_orderId_idx" ON "CouponUsage" USING btree ("orderId");--> statement-breakpoint
CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon" USING btree ("code");--> statement-breakpoint
CREATE INDEX "Coupon_isActive_startsAt_expiresAt_idx" ON "Coupon" USING btree ("isActive","startsAt","expiresAt");--> statement-breakpoint
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem" USING btree ("orderId");--> statement-breakpoint
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem" USING btree ("productId");--> statement-breakpoint
CREATE INDEX "OrderItem_variantId_idx" ON "OrderItem" USING btree ("variantId");--> statement-breakpoint
CREATE INDEX "OrderStatusHistory_orderId_createdAt_idx" ON "OrderStatusHistory" USING btree ("orderId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "Order_orderNumber_key" ON "Order" USING btree ("orderNumber");--> statement-breakpoint
CREATE UNIQUE INDEX "Order_invoiceNumber_key" ON "Order" USING btree ("invoiceNumber");--> statement-breakpoint
CREATE INDEX "Order_userId_createdAt_idx" ON "Order" USING btree ("userId","createdAt");--> statement-breakpoint
CREATE INDEX "Order_status_paymentStatus_idx" ON "Order" USING btree ("status","paymentStatus");--> statement-breakpoint
CREATE INDEX "Order_createdAt_idx" ON "Order" USING btree ("createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "PaymentWebhookEvent_eventId_key" ON "PaymentWebhookEvent" USING btree ("eventId");--> statement-breakpoint
CREATE INDEX "PaymentWebhookEvent_eventType_status_idx" ON "PaymentWebhookEvent" USING btree ("eventType","status");--> statement-breakpoint
CREATE INDEX "PaymentWebhookEvent_razorpayOrderId_idx" ON "PaymentWebhookEvent" USING btree ("razorpayOrderId");--> statement-breakpoint
CREATE UNIQUE INDEX "Payment_razorpayOrderId_key" ON "Payment" USING btree ("razorpayOrderId");--> statement-breakpoint
CREATE UNIQUE INDEX "Payment_razorpayPaymentId_key" ON "Payment" USING btree ("razorpayPaymentId");--> statement-breakpoint
CREATE INDEX "Payment_orderId_idx" ON "Payment" USING btree ("orderId");--> statement-breakpoint
CREATE INDEX "Payment_status_idx" ON "Payment" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "Refund_razorpayRefundId_key" ON "Refund" USING btree ("razorpayRefundId");--> statement-breakpoint
CREATE INDEX "Refund_orderId_idx" ON "Refund" USING btree ("orderId");--> statement-breakpoint
CREATE INDEX "Refund_status_idx" ON "Refund" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "Shipment_orderId_key" ON "Shipment" USING btree ("orderId");--> statement-breakpoint
CREATE INDEX "Shipment_awbCode_idx" ON "Shipment" USING btree ("awbCode");--> statement-breakpoint
CREATE INDEX "ReturnItem_returnRequestId_idx" ON "ReturnItem" USING btree ("returnRequestId");--> statement-breakpoint
CREATE UNIQUE INDEX "ReturnRequest_returnNumber_key" ON "ReturnRequest" USING btree ("returnNumber");--> statement-breakpoint
CREATE INDEX "ReturnRequest_orderId_idx" ON "ReturnRequest" USING btree ("orderId");--> statement-breakpoint
CREATE INDEX "ReturnRequest_userId_status_idx" ON "ReturnRequest" USING btree ("userId","status");--> statement-breakpoint
CREATE UNIQUE INDEX "Review_productId_userId_key" ON "Review" USING btree ("productId","userId");--> statement-breakpoint
CREATE INDEX "Review_productId_isApproved_idx" ON "Review" USING btree ("productId","isApproved");--> statement-breakpoint
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification" USING btree ("userId","isRead","createdAt");--> statement-breakpoint
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog" USING btree ("entityType","entityId");--> statement-breakpoint
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog" USING btree ("actorId","createdAt");--> statement-breakpoint
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog" USING btree ("createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "Article_slug_key" ON "Article" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "Banner_placement_isActive_sortOrder_idx" ON "Banner" USING btree ("placement","isActive","sortOrder");--> statement-breakpoint
CREATE UNIQUE INDEX "NewsletterSubscriber_email_key" ON "NewsletterSubscriber" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "SupportTicket_ticketNumber_key" ON "SupportTicket" USING btree ("ticketNumber");--> statement-breakpoint
CREATE INDEX "SupportTicket_userId_status_idx" ON "SupportTicket" USING btree ("userId","status");--> statement-breakpoint
CREATE INDEX "SupportTicket_status_priority_idx" ON "SupportTicket" USING btree ("status","priority");