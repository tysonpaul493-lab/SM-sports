import {
  Controller,
  Get,
  Injectable,
  Module,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import ExcelJS from 'exceljs';
import {
  PERMISSION_SLUGS,
  ROLE_SLUGS,
  type AnalyticsOverviewDto,
} from '@sm-sports/shared';
import { RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';

type Granularity = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(): Promise<AnalyticsOverviewDto> {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const [
      orders,
      refunds,
      totalCustomers,
      newCustomersThisMonth,
      totalProducts,
      inventories,
    ] = await Promise.all([
      this.prisma.order.findMany({
        select: {
          id: true,
          status: true,
          paymentStatus: true,
          totalPaise: true,
          taxPaise: true,
          createdAt: true,
          items: {
            select: { quantity: true, unitCostPaise: true, totalPaise: true, taxPaise: true },
          },
        },
      }),
      this.prisma.refund.findMany({
        where: { status: { in: ['PROCESSED', 'PENDING'] } },
        select: { amountPaise: true },
      }),
      this.prisma.user.count({ where: { role: { slug: ROLE_SLUGS.CUSTOMER } } }),
      this.prisma.user.count({
        where: {
          role: { slug: ROLE_SLUGS.CUSTOMER },
          createdAt: { gte: startOfMonth },
        },
      }),
      this.prisma.product.count({ where: { status: { not: 'ARCHIVED' } } }),
      this.prisma.inventory.findMany({
        select: { quantityOnHand: true, quantityReserved: true, lowStockThreshold: true },
      }),
    ]);

    const revenueEligible = orders.filter(
      (o) =>
        o.status !== 'CANCELLED' &&
        (o.paymentStatus === 'PAID' || o.paymentStatus === 'PARTIALLY_REFUNDED'),
    );

    const totalRevenuePaise = revenueEligible.reduce((s, o) => s + o.totalPaise, 0);
    const dailyRevenuePaise = revenueEligible
      .filter((o) => o.createdAt >= startOfDay)
      .reduce((s, o) => s + o.totalPaise, 0);
    const monthlyRevenuePaise = revenueEligible
      .filter((o) => o.createdAt >= startOfMonth)
      .reduce((s, o) => s + o.totalPaise, 0);
    const yearlyRevenuePaise = revenueEligible
      .filter((o) => o.createdAt >= startOfYear)
      .reduce((s, o) => s + o.totalPaise, 0);

    const completedOrders = orders.filter((o) => o.status === 'DELIVERED').length;
    const cancelledOrders = orders.filter((o) => o.status === 'CANCELLED').length;
    const pendingOrders = orders.filter((o) =>
      ['PENDING', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY'].includes(
        o.status,
      ),
    ).length;

    let totalUnitsSold = 0;
    let totalCogsPaise = 0;
    let totalNetExTaxPaise = 0;

    for (const o of revenueEligible) {
      for (const item of o.items) {
        totalUnitsSold += item.quantity;
        totalCogsPaise += item.unitCostPaise * item.quantity;
        totalNetExTaxPaise += item.totalPaise - item.taxPaise;
      }
    }

    const refundAmountPaise = refunds.reduce((s, r) => s + r.amountPaise, 0);
    const averageOrderValuePaise =
      revenueEligible.length > 0
        ? Math.round(totalRevenuePaise / revenueEligible.length)
        : 0;

    const estimatedProfitPaise = Math.max(
      0,
      totalNetExTaxPaise - totalCogsPaise - refundAmountPaise,
    );

    let lowStockCount = 0;
    let outOfStockCount = 0;
    for (const inv of inventories) {
      const avail = inv.quantityOnHand - inv.quantityReserved;
      if (avail <= 0) outOfStockCount++;
      else if (avail <= inv.lowStockThreshold) lowStockCount++;
    }

    return {
      totalRevenuePaise,
      dailyRevenuePaise,
      monthlyRevenuePaise,
      yearlyRevenuePaise,
      totalOrders: orders.length,
      completedOrders,
      pendingOrders,
      cancelledOrders,
      totalCustomers,
      newCustomersThisMonth,
      totalProducts,
      totalUnitsSold,
      lowStockCount,
      outOfStockCount,
      refundAmountPaise,
      averageOrderValuePaise,
      estimatedProfitPaise,
    };
  }

  private getPeriodKey(date: Date, granularity: Granularity): string {
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    switch (granularity) {
      case 'daily':
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      case 'weekly': {
        const startOfYear = new Date(y, 0, 1);
        const dayOfYear = Math.floor(
          (date.getTime() - startOfYear.getTime()) / (24 * 60 * 60 * 1000),
        );
        const week = Math.ceil((dayOfYear + startOfYear.getDay() + 1) / 7);
        return `${y}-W${String(week).padStart(2, '0')}`;
      }
      case 'monthly':
        return `${y}-${String(m).padStart(2, '0')}`;
      case 'quarterly':
        return `${y}-Q${Math.ceil(m / 3)}`;
      case 'yearly':
        return `${y}`;
    }
  }

  async getRevenueAnalytics(params: {
    granularity?: Granularity;
    from?: string;
    to?: string;
  }) {
    const granularity: Granularity = params.granularity ?? 'monthly';
    const where: Record<string, unknown> = {
      status: { not: 'CANCELLED' },
      paymentStatus: { in: ['PAID', 'PARTIALLY_REFUNDED'] },
    };

    if (params.from || params.to) {
      const dateFilter: Record<string, Date> = {};
      if (params.from) dateFilter.gte = new Date(params.from);
      if (params.to) {
        const end = new Date(params.to);
        end.setHours(23, 59, 59, 999);
        dateFilter.lte = end;
      }
      where.createdAt = dateFilter;
    }

    const orders = await this.prisma.order.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                category: { select: { id: true, name: true } },
                brand: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });

    const seriesMap = new Map<
      string,
      { period: string; revenuePaise: number; profitPaise: number; ordersCount: number }
    >();
    const productMap = new Map<
      string,
      { productId: string; productName: string; unitsSold: number; revenuePaise: number }
    >();
    const categoryMap = new Map<
      string,
      { categoryName: string; revenuePaise: number; unitsSold: number }
    >();
    const brandMap = new Map<
      string,
      { brandName: string; revenuePaise: number; unitsSold: number }
    >();
    const methodMap = new Map<
      string,
      { method: string; revenuePaise: number; ordersCount: number }
    >();
    const customerMap = new Map<
      string,
      {
        userId: string;
        name: string;
        email: string;
        ordersCount: number;
        totalSpentPaise: number;
      }
    >();

    for (const o of orders) {
      const key = this.getPeriodKey(o.createdAt, granularity);
      const bucket = seriesMap.get(key) ?? {
        period: key,
        revenuePaise: 0,
        profitPaise: 0,
        ordersCount: 0,
      };
      bucket.revenuePaise += o.totalPaise;
      bucket.ordersCount += 1;

      const methodBucket = methodMap.get(o.paymentMethod) ?? {
        method: o.paymentMethod,
        revenuePaise: 0,
        ordersCount: 0,
      };
      methodBucket.revenuePaise += o.totalPaise;
      methodBucket.ordersCount += 1;
      methodMap.set(o.paymentMethod, methodBucket);

      const custBucket = customerMap.get(o.userId) ?? {
        userId: o.userId,
        name: `${o.user.firstName} ${o.user.lastName}`,
        email: o.user.email,
        ordersCount: 0,
        totalSpentPaise: 0,
      };
      custBucket.ordersCount += 1;
      custBucket.totalSpentPaise += o.totalPaise;
      customerMap.set(o.userId, custBucket);

      for (const item of o.items) {
        const profit = item.totalPaise - item.taxPaise - item.unitCostPaise * item.quantity;
        bucket.profitPaise += Math.max(0, profit);

        const prodBucket = productMap.get(item.productId) ?? {
          productId: item.productId,
          productName: item.productName,
          unitsSold: 0,
          revenuePaise: 0,
        };
        prodBucket.unitsSold += item.quantity;
        prodBucket.revenuePaise += item.totalPaise;
        productMap.set(item.productId, prodBucket);

        const catName = item.product.category.name;
        const catBucket = categoryMap.get(catName) ?? {
          categoryName: catName,
          revenuePaise: 0,
          unitsSold: 0,
        };
        catBucket.revenuePaise += item.totalPaise;
        catBucket.unitsSold += item.quantity;
        categoryMap.set(catName, catBucket);

        const brandName = item.product.brand.name;
        const bBucket = brandMap.get(brandName) ?? {
          brandName,
          revenuePaise: 0,
          unitsSold: 0,
        };
        bBucket.revenuePaise += item.totalPaise;
        bBucket.unitsSold += item.quantity;
        brandMap.set(brandName, bBucket);
      }

      seriesMap.set(key, bucket);
    }

    const customers = Array.from(customerMap.values()).sort(
      (a, b) => b.totalSpentPaise - a.totalSpentPaise,
    );

    return {
      granularity,
      series: Array.from(seriesMap.values()),
      productRevenue: Array.from(productMap.values())
        .sort((a, b) => b.revenuePaise - a.revenuePaise)
        .slice(0, 12),
      categoryRevenue: Array.from(categoryMap.values()).sort(
        (a, b) => b.revenuePaise - a.revenuePaise,
      ),
      brandRevenue: Array.from(brandMap.values()).sort(
        (a, b) => b.revenuePaise - a.revenuePaise,
      ),
      paymentMethods: Array.from(methodMap.values()),
      customerAnalysis: {
        topCustomers: customers.slice(0, 10),
        repeatCustomersCount: customers.filter((c) => c.ordersCount > 1).length,
        singleOrderCustomersCount: customers.filter((c) => c.ordersCount === 1).length,
      },
    };
  }

  async exportRevenueWorkbook(params: {
    granularity?: Granularity;
    from?: string;
    to?: string;
    format?: 'csv' | 'xlsx';
  }): Promise<{ filename: string; contentType: string; buffer: Buffer }> {
    const analytics = await this.getRevenueAnalytics(params);
    const format = params.format === 'csv' ? 'csv' : 'xlsx';

    if (format === 'csv') {
      const header = 'Period,Orders,Revenue (INR),Estimated Profit (INR)';
      const rows = analytics.series.map(
        (s) =>
          `${s.period},${s.ordersCount},${(s.revenuePaise / 100).toFixed(2)},${(s.profitPaise / 100).toFixed(2)}`,
      );
      return {
        filename: `sm-sports-revenue-${analytics.granularity}.csv`,
        contentType: 'text/csv; charset=utf-8',
        buffer: Buffer.from([header, ...rows].join('\n'), 'utf8'),
      };
    }

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Revenue Series');
    sheet.addRow(['Period', 'Orders', 'Revenue (INR)', 'Estimated Profit (INR)']);
    for (const s of analytics.series) {
      sheet.addRow([
        s.period,
        s.ordersCount,
        s.revenuePaise / 100,
        s.profitPaise / 100,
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
  getOverview() {
    return this.analyticsService.getOverview();
  }

  @Get('revenue')
  getRevenueAnalytics(
    @Query('granularity') granularity?: Granularity,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.analyticsService.getRevenueAnalytics({ granularity, from, to });
  }

  @Get('export')
  async exportRevenue(
    @Query('granularity') granularity: Granularity = 'monthly',
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('format') format: 'csv' | 'xlsx' = 'csv',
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
