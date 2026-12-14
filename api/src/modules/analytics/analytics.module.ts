import { Controller, Get, Injectable, Module, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  and,
  brands,
  categories,
  eq,
  gte,
  inArray,
  inventory,
  lte,
  ne,
  orderItems,
  orders,
  products,
  refunds,
  roles,
  sql,
  users,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, ROLE_SLUGS, type AnalyticsOverviewDto } from '@sm-sports/shared';
import ExcelJS from 'exceljs';
import type { FastifyReply } from 'fastify';
import PDFDocument from 'pdfkit';
import { RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';

type Granularity = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

@Injectable()
export class AnalyticsService {
  constructor(private readonly drizzle: DrizzleService) {}

  async getOverview(params?: { from?: string; to?: string }): Promise<
    AnalyticsOverviewDto & { actualProfitPaise: number; grossMarginPercent: number }
  > {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const rangeFrom = params?.from ? new Date(params.from) : null;
    const rangeTo = params?.to ? new Date(params.to) : null;
    if (rangeTo) rangeTo.setHours(23, 59, 59, 999);

    const customerRole = await this.drizzle.db.query.roles.findFirst({
      where: eq(roles.slug, ROLE_SLUGS.CUSTOMER),
    });

    const orderWhereClause = and(
      rangeFrom ? gte(orders.createdAt, rangeFrom) : sql`true`,
      rangeTo ? lte(orders.createdAt, rangeTo) : sql`true`,
    );

    const [
      orderAggRows,
      itemAggRows,
      refundAggRows,
      customerCounts,
      prodCountRows,
      invCounts,
    ] = await Promise.all([
      this.drizzle.db
        .select({
          totalOrders: sql<number>`COUNT(*)::int`,
          completedOrders: sql<number>`COUNT(*) FILTER (WHERE ${orders.status} = 'DELIVERED')::int`,
          cancelledOrders: sql<number>`COUNT(*) FILTER (WHERE ${orders.status} = 'CANCELLED')::int`,
          pendingOrders: sql<number>`COUNT(*) FILTER (WHERE ${orders.status} IN ('PENDING','CONFIRMED','PROCESSING','PACKED','SHIPPED','OUT_FOR_DELIVERY'))::int`,
          paidOrderCount: sql<number>`COUNT(*) FILTER (WHERE ${orders.status} <> 'CANCELLED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED'))::int`,
          totalRevenuePaise: sql<number>`COALESCE(SUM(${orders.totalPaise}) FILTER (WHERE ${orders.status} <> 'CANCELLED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED')), 0)::bigint`,
          dailyRevenuePaise: sql<number>`COALESCE(SUM(${orders.totalPaise}) FILTER (WHERE ${orders.status} <> 'CANCELLED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED') AND ${orders.createdAt} >= ${startOfDay}), 0)::bigint`,
          monthlyRevenuePaise: sql<number>`COALESCE(SUM(${orders.totalPaise}) FILTER (WHERE ${orders.status} <> 'CANCELLED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED') AND ${orders.createdAt} >= ${startOfMonth}), 0)::bigint`,
          yearlyRevenuePaise: sql<number>`COALESCE(SUM(${orders.totalPaise}) FILTER (WHERE ${orders.status} <> 'CANCELLED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED') AND ${orders.createdAt} >= ${startOfYear}), 0)::bigint`,
        })
        .from(orders)
        .where(orderWhereClause),
      this.drizzle.db
        .select({
          totalUnitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}) FILTER (WHERE ${orders.status} <> 'CANCELLED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED')), 0)::int`,
          estimatedNetExTaxPaise: sql<number>`COALESCE(SUM(${orderItems.totalPaise} - ${orderItems.taxPaise}) FILTER (WHERE ${orders.status} <> 'CANCELLED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED')), 0)::bigint`,
          estimatedCogsPaise: sql<number>`COALESCE(SUM(${orderItems.unitCostPaise} * ${orderItems.quantity}) FILTER (WHERE ${orders.status} <> 'CANCELLED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED')), 0)::bigint`,
          actualNetExTaxPaise: sql<number>`COALESCE(SUM(${orderItems.totalPaise} - ${orderItems.taxPaise}) FILTER (WHERE ${orders.status} = 'DELIVERED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED')), 0)::bigint`,
          actualCogsPaise: sql<number>`COALESCE(SUM(${orderItems.unitCostPaise} * ${orderItems.quantity}) FILTER (WHERE ${orders.status} = 'DELIVERED' AND ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED')), 0)::bigint`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(orderWhereClause),
      this.drizzle.db
        .select({
          totalRefundedPaise: sql<number>`COALESCE(SUM(${refunds.amountPaise}) FILTER (WHERE ${refunds.status} IN ('PROCESSED','PENDING')), 0)::bigint`,
          processedRefundsPaise: sql<number>`COALESCE(SUM(${refunds.amountPaise}) FILTER (WHERE ${refunds.status} = 'PROCESSED'), 0)::bigint`,
        })
        .from(refunds),
      customerRole
        ? this.drizzle.db
            .select({
              totalCustomers: sql<number>`COUNT(*)::int`,
              newCustomersThisMonth: sql<number>`COUNT(*) FILTER (WHERE ${users.createdAt} >= ${startOfMonth})::int`,
            })
            .from(users)
            .where(eq(users.roleId, customerRole.id))
        : Promise.resolve([{ totalCustomers: 0, newCustomersThisMonth: 0 }]),
      this.drizzle.db
        .select({ cnt: sql<number>`COUNT(*)::int` })
        .from(products)
        .where(ne(products.status, 'ARCHIVED')),
      this.drizzle.db
        .select({
          outOfStockCount: sql<number>`COUNT(*) FILTER (WHERE (${inventory.quantityOnHand} - ${inventory.quantityReserved}) <= 0)::int`,
          lowStockCount: sql<number>`COUNT(*) FILTER (WHERE (${inventory.quantityOnHand} - ${inventory.quantityReserved}) > 0 AND (${inventory.quantityOnHand} - ${inventory.quantityReserved}) <= ${inventory.lowStockThreshold})::int`,
        })
        .from(inventory),
    ]);

    const ord = orderAggRows[0]!;
    const itm = itemAggRows[0]!;
    const ref = refundAggRows[0]!;
    const cust = customerCounts[0]!;
    const inv = invCounts[0]!;

    const totalRevenuePaise = Number(ord.totalRevenuePaise);
    const paidCount = Number(ord.paidOrderCount);
    const refundAmountPaise = Number(ref.totalRefundedPaise);
    const processedRefundsPaise = Number(ref.processedRefundsPaise);

    const estimatedProfitPaise = Math.max(
      0,
      Number(itm.estimatedNetExTaxPaise) - Number(itm.estimatedCogsPaise) - refundAmountPaise,
    );
    const actualProfitPaise = Math.max(
      0,
      Number(itm.actualNetExTaxPaise) - Number(itm.actualCogsPaise) - processedRefundsPaise,
    );

    const averageOrderValuePaise = paidCount > 0 ? Math.round(totalRevenuePaise / paidCount) : 0;
    const grossMarginPercent =
      totalRevenuePaise > 0
        ? Math.round((estimatedProfitPaise / totalRevenuePaise) * 1000) / 10
        : 0;

    return {
      totalRevenuePaise,
      dailyRevenuePaise: Number(ord.dailyRevenuePaise),
      monthlyRevenuePaise: Number(ord.monthlyRevenuePaise),
      yearlyRevenuePaise: Number(ord.yearlyRevenuePaise),
      totalOrders: Number(ord.totalOrders),
      completedOrders: Number(ord.completedOrders),
      pendingOrders: Number(ord.pendingOrders),
      cancelledOrders: Number(ord.cancelledOrders),
      totalCustomers: Number(cust.totalCustomers),
      newCustomersThisMonth: Number(cust.newCustomersThisMonth),
      totalProducts: Number(prodCountRows[0]?.cnt ?? 0),
      totalUnitsSold: Number(itm.totalUnitsSold),
      lowStockCount: Number(inv.lowStockCount),
      outOfStockCount: Number(inv.outOfStockCount),
      refundAmountPaise,
      averageOrderValuePaise,
      estimatedProfitPaise,
      actualProfitPaise,
      grossMarginPercent,
    };
  }

  private getPeriodTruncExpr(granularity: Granularity) {
    switch (granularity) {
      case 'daily':
        return sql`to_char(${orders.createdAt}, 'YYYY-MM-DD')`;
      case 'weekly':
        return sql`to_char(${orders.createdAt}, 'IYYY-"W"IW')`;
      case 'quarterly':
        return sql`to_char(${orders.createdAt}, 'YYYY-"Q"Q')`;
      case 'yearly':
        return sql`to_char(${orders.createdAt}, 'YYYY')`;
      case 'monthly':
      default:
        return sql`to_char(${orders.createdAt}, 'YYYY-MM')`;
    }
  }

  async getRevenueAnalytics(params: {
    granularity?: Granularity;
    from?: string;
    to?: string;
  }) {
    const granularity: Granularity = params.granularity ?? 'monthly';
    const fromDate = params.from ? new Date(params.from) : null;
    const toDate = params.to ? new Date(params.to) : null;
    if (toDate) toDate.setHours(23, 59, 59, 999);

    const eligibleWhere = and(
      ne(orders.status, 'CANCELLED'),
      inArray(orders.paymentStatus, ['PAID', 'PARTIALLY_REFUNDED']),
      fromDate ? gte(orders.createdAt, fromDate) : sql`true`,
      toDate ? lte(orders.createdAt, toDate) : sql`true`,
    );

    const periodExpr = this.getPeriodTruncExpr(granularity);

    const [
      seriesRows,
      profitSeriesRows,
      productRows,
      categoryRows,
      brandRows,
      methodRows,
      customerRows,
    ] = await Promise.all([
      this.drizzle.db
        .select({
          period: sql<string>`${periodExpr}`,
          revenuePaise: sql<number>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
          ordersCount: sql<number>`COUNT(*)::int`,
        })
        .from(orders)
        .where(eligibleWhere)
        .groupBy(periodExpr)
        .orderBy(periodExpr),
      this.drizzle.db
        .select({
          period: sql<string>`${periodExpr}`,
          estimatedProfitPaise: sql<number>`COALESCE(SUM(GREATEST(0, ${orderItems.totalPaise} - ${orderItems.taxPaise} - ${orderItems.unitCostPaise} * ${orderItems.quantity})), 0)::bigint`,
          actualProfitPaise: sql<number>`COALESCE(SUM(CASE WHEN ${orders.status} = 'DELIVERED' THEN GREATEST(0, ${orderItems.totalPaise} - ${orderItems.taxPaise} - ${orderItems.unitCostPaise} * ${orderItems.quantity}) ELSE 0 END), 0)::bigint`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(eligibleWhere)
        .groupBy(periodExpr),
      this.drizzle.db
        .select({
          productId: orderItems.productId,
          productName: orderItems.productName,
          unitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
          revenuePaise: sql<number>`COALESCE(SUM(${orderItems.totalPaise}), 0)::bigint`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(eligibleWhere)
        .groupBy(orderItems.productId, orderItems.productName)
        .orderBy(sql`SUM(${orderItems.totalPaise}) DESC`)
        .limit(12),
      this.drizzle.db
        .select({
          categoryName: categories.name,
          unitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
          revenuePaise: sql<number>`COALESCE(SUM(${orderItems.totalPaise}), 0)::bigint`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(products, eq(orderItems.productId, products.id))
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(eligibleWhere)
        .groupBy(categories.name)
        .orderBy(sql`SUM(${orderItems.totalPaise}) DESC`),
      this.drizzle.db
        .select({
          brandName: brands.name,
          unitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
          revenuePaise: sql<number>`COALESCE(SUM(${orderItems.totalPaise}), 0)::bigint`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(products, eq(orderItems.productId, products.id))
        .innerJoin(brands, eq(products.brandId, brands.id))
        .where(eligibleWhere)
        .groupBy(brands.name)
        .orderBy(sql`SUM(${orderItems.totalPaise}) DESC`),
      this.drizzle.db
        .select({
          method: sql<string>`${orders.paymentMethod}::text`,
          revenuePaise: sql<number>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
          ordersCount: sql<number>`COUNT(*)::int`,
        })
        .from(orders)
        .where(eligibleWhere)
        .groupBy(orders.paymentMethod),
      this.drizzle.db
        .select({
          userId: users.id,
          name: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
          email: users.email,
          ordersCount: sql<number>`COUNT(*)::int`,
          totalSpentPaise: sql<number>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
        })
        .from(orders)
        .innerJoin(users, eq(orders.userId, users.id))
        .where(eligibleWhere)
        .groupBy(users.id, users.firstName, users.lastName, users.email)
        .orderBy(sql`SUM(${orders.totalPaise}) DESC`),
    ]);

    const profitByPeriod = new Map(
      profitSeriesRows.map((p) => [
        p.period,
        {
          estimatedProfitPaise: Number(p.estimatedProfitPaise),
          actualProfitPaise: Number(p.actualProfitPaise),
        },
      ]),
    );

    const series = seriesRows.map((s) => {
      const p = profitByPeriod.get(s.period) ?? { estimatedProfitPaise: 0, actualProfitPaise: 0 };
      return {
        period: s.period,
        ordersCount: Number(s.ordersCount),
        revenuePaise: Number(s.revenuePaise),
        profitPaise: p.estimatedProfitPaise,
        estimatedProfitPaise: p.estimatedProfitPaise,
        actualProfitPaise: p.actualProfitPaise,
      };
    });

    const customersFormatted = customerRows.map((c) => ({
      userId: c.userId,
      name: c.name,
      email: c.email,
      ordersCount: Number(c.ordersCount),
      totalSpentPaise: Number(c.totalSpentPaise),
    }));

    return {
      granularity,
      series,
      productRevenue: productRows.map((p) => ({
        productId: p.productId,
        productName: p.productName,
        unitsSold: Number(p.unitsSold),
        revenuePaise: Number(p.revenuePaise),
      })),
      categoryRevenue: categoryRows.map((c) => ({
        categoryName: c.categoryName,
        unitsSold: Number(c.unitsSold),
        revenuePaise: Number(c.revenuePaise),
      })),
      brandRevenue: brandRows.map((b) => ({
        brandName: b.brandName,
        unitsSold: Number(b.unitsSold),
        revenuePaise: Number(b.revenuePaise),
      })),
      paymentMethods: methodRows.map((m) => ({
        method: m.method,
        revenuePaise: Number(m.revenuePaise),
        ordersCount: Number(m.ordersCount),
      })),
      customerAnalysis: {
        topCustomers: customersFormatted.slice(0, 10),
        repeatCustomersCount: customersFormatted.filter((c) => c.ordersCount > 1).length,
        singleOrderCustomersCount: customersFormatted.filter((c) => c.ordersCount === 1).length,
      },
    };
  }

  async exportRevenueWorkbook(params: {
    granularity?: Granularity;
    from?: string;
    to?: string;
    format?: 'csv' | 'xlsx' | 'pdf';
  }): Promise<{ filename: string; contentType: string; buffer: Buffer }> {
    const analytics = await this.getRevenueAnalytics(params);
    const format =
      params.format === 'csv' || params.format === 'pdf' ? params.format : 'xlsx';

    if (format === 'csv') {
      const header =
        'Period,Orders,Revenue (INR),Estimated Profit (INR),Actual Realized Profit (INR)';
      const rows = analytics.series.map(
        (s) =>
          `${s.period},${s.ordersCount},${(s.revenuePaise / 100).toFixed(2)},${(
            s.estimatedProfitPaise / 100
          ).toFixed(2)},${(s.actualProfitPaise / 100).toFixed(2)}`,
      );
      return {
        filename: `sm-sports-revenue-${analytics.granularity}.csv`,
        contentType: 'text/csv; charset=utf-8',
        buffer: Buffer.from([header, ...rows].join('\n'), 'utf8'),
      };
    }

    if (format === 'pdf') {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      const pdfPromise = new Promise<Buffer>((resolve) => {
        doc.on('end', () => resolve(Buffer.concat(chunks)));
      });
      doc.fontSize(16).fillColor('#142E24').text(`SM Sports Revenue Report (${analytics.granularity})`);
      doc.moveDown(0.5);
      doc.fontSize(9).fillColor('#555555').text(`Generated: ${new Date().toISOString()}`);
      doc.moveDown();
      for (const s of analytics.series) {
        doc
          .fontSize(9.5)
          .fillColor('#111815')
          .text(
            `${s.period}  |  Orders: ${s.ordersCount}  |  Revenue: INR ${(
              s.revenuePaise / 100
            ).toFixed(2)}  |  Est. Profit: INR ${(s.estimatedProfitPaise / 100).toFixed(
              2,
            )}  |  Actual Profit: INR ${(s.actualProfitPaise / 100).toFixed(2)}`,
          );
      }
      doc.end();
      return {
        filename: `sm-sports-revenue-${analytics.granularity}.pdf`,
        contentType: 'application/pdf',
        buffer: await pdfPromise,
      };
    }

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Revenue Series');
    sheet.addRow([
      'Period',
      'Orders',
      'Revenue (INR)',
      'Estimated Profit (INR)',
      'Actual Realized Profit (INR)',
    ]);
    for (const s of analytics.series) {
      sheet.addRow([
        s.period,
        s.ordersCount,
        s.revenuePaise / 100,
        s.estimatedProfitPaise / 100,
        s.actualProfitPaise / 100,
      ]);
    }
    const catSheet = wb.addWorksheet('Category Revenue');
    catSheet.addRow(['Category', 'Units Sold', 'Revenue (INR)']);
    for (const c of analytics.categoryRevenue) {
      catSheet.addRow([c.categoryName, c.unitsSold, c.revenuePaise / 100]);
    }
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    return {
      filename: `sm-sports-revenue-${analytics.granularity}.xlsx`,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: buf,
    };
  }
}

@ApiTags('Admin Analytics')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN_PORTAL')
@RequirePermissions(PERMISSION_SLUGS.ANALYTICS_READ)
@Controller('admin/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  getOverview(@Query('from') from?: string, @Query('to') to?: string) {
    return this.analyticsService.getOverview({ from, to });
  }

  @Get('revenue')
  getRevenue(
    @Query('granularity') granularity?: Granularity,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.analyticsService.getRevenueAnalytics({ granularity, from, to });
  }

  @Get('export')
  async exportRevenue(
    @Query('granularity') granularity: Granularity | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'xlsx',
    @Res() reply: FastifyReply,
  ) {
    const file = await this.analyticsService.exportRevenueWorkbook({
      granularity,
      from,
      to,
      format,
    });
    void reply
      .header('Content-Type', file.contentType)
      .header('Content-Disposition', `attachment; filename="${file.filename}"`)
      .send(file.buffer);
  }
}

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
