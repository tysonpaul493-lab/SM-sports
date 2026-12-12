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
import { PERMISSION_SLUGS, type MonthlyProductReportRow } from '@sm-sports/shared';
import { RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { PrismaService } from '../../infra/prisma/prisma.module';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private parseMonthBounds(monthStr?: string): {
    month: string;
    start: Date;
    end: Date;
  } {
    const now = new Date();
    const fallback = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const target = monthStr && /^\d{4}-\d{2}$/.test(monthStr) ? monthStr : fallback;
    const [yearStr, mStr] = target.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(mStr) - 1;
    const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
    const end = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);
    return { month: target, start, end };
  }

  async getMonthlyProductReport(monthStr?: string) {
    const { month, start, end } = this.parseMonthBounds(monthStr);

    const [variants, movementsBeforeStart, movementsInMonth, orderItemsInMonth, returnItemsInMonth] =
      await Promise.all([
        this.prisma.productVariant.findMany({
          include: {
            inventory: true,
            product: {
              select: {
                id: true,
                name: true,
                category: { select: { name: true } },
              },
            },
          },
          orderBy: { sku: 'asc' },
        }),
        this.prisma.stockMovement.groupBy({
          by: ['variantId'],
          where: { createdAt: { lt: start } },
          _sum: { quantityDelta: true },
        }),
        this.prisma.stockMovement.groupBy({
          by: ['variantId'],
          where: { createdAt: { gte: start, lte: end } },
          _sum: { quantityDelta: true },
        }),
        this.prisma.orderItem.findMany({
          where: {
            order: {
              createdAt: { gte: start, lte: end },
              status: { not: 'CANCELLED' },
              paymentStatus: { in: ['PAID', 'PARTIALLY_REFUNDED'] },
            },
          },
        }),
        this.prisma.returnItem.findMany({
          where: {
            returnRequest: {
              createdAt: { gte: start, lte: end },
              status: { in: ['RECEIVED', 'REFUNDED'] },
            },
          },
          include: { orderItem: { select: { variantId: true } } },
        }),
      ]);

    const beforeMap = new Map(
      movementsBeforeStart.map((m) => [m.variantId, m._sum.quantityDelta ?? 0]),
    );
    const monthMvMap = new Map(
      movementsInMonth.map((m) => [m.variantId, m._sum.quantityDelta ?? 0]),
    );

    const salesByVariant = new Map<
      string,
      {
        unitsSold: number;
        grossSalesPaise: number;
        discountsPaise: number;
        netSalesPaise: number;
        taxPaise: number;
        cogsPaise: number;
      }
    >();

    for (const oi of orderItemsInMonth) {
      const acc = salesByVariant.get(oi.variantId) ?? {
        unitsSold: 0,
        grossSalesPaise: 0,
        discountsPaise: 0,
        netSalesPaise: 0,
        taxPaise: 0,
        cogsPaise: 0,
      };
      acc.unitsSold += oi.quantity;
      acc.grossSalesPaise += oi.unitPricePaise * oi.quantity;
      acc.discountsPaise += oi.discountPaise;
      acc.netSalesPaise += oi.totalPaise;
      acc.taxPaise += oi.taxPaise;
      acc.cogsPaise += oi.unitCostPaise * oi.quantity;
      salesByVariant.set(oi.variantId, acc);
    }

    const returnsByVariant = new Map<string, number>();
    for (const ri of returnItemsInMonth) {
      returnsByVariant.set(
        ri.orderItem.variantId,
        (returnsByVariant.get(ri.orderItem.variantId) ?? 0) + ri.quantity,
      );
    }

    const rows: MonthlyProductReportRow[] = variants.map((v) => {
      const opening = beforeMap.get(v.id) ?? 0;
      const deltaInMonth = monthMvMap.get(v.id) ?? 0;
      const closing = opening + deltaInMonth;
      const sales = salesByVariant.get(v.id);
      const returnedUnits = returnsByVariant.get(v.id) ?? 0;

      const unitsSold = sales?.unitsSold ?? 0;
      const grossSalesPaise = sales?.grossSalesPaise ?? 0;
      const discountsPaise = sales?.discountsPaise ?? 0;
      const netSalesPaise = sales?.netSalesPaise ?? 0;
      const costOfGoodsPaise = sales?.cogsPaise ?? 0;
      const netExTax = netSalesPaise - (sales?.taxPaise ?? 0);
      const estimatedProfitPaise = netExTax - costOfGoodsPaise;

      return {
        productId: v.product.id,
        productName: `${v.product.name} (${v.title})`,
        sku: v.sku,
        categoryName: v.product.category.name,
        openingStock: opening,
        unitsSold,
        returnedUnits,
        closingStock: closing,
        grossSalesPaise,
        discountsPaise,
        netSalesPaise,
        costOfGoodsPaise,
        estimatedProfitPaise,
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

    return { month, rows, totals };
  }

  async exportMonthlyProductReport(monthStr?: string, format: 'csv' | 'xlsx' = 'xlsx') {
    const report = await this.getMonthlyProductReport(monthStr);
    const headers = [
      'Product Name',
      'SKU',
      'Category',
      'Opening Stock',
      'Units Sold',
      'Returned Units',
      'Closing Stock',
      'Gross Sales (INR)',
      'Discounts (INR)',
      'Net Sales (INR)',
      'Cost of Goods (INR)',
      'Estimated Profit (INR)',
    ];

    if (format === 'csv') {
      const csvRows = report.rows.map((r) =>
        [
          `"${r.productName.replace(/"/g, '""')}"`,
          r.sku,
          `"${r.categoryName}"`,
          r.openingStock,
          r.unitsSold,
          r.returnedUnits,
          r.closingStock,
          (r.grossSalesPaise / 100).toFixed(2),
          (r.discountsPaise / 100).toFixed(2),
          (r.netSalesPaise / 100).toFixed(2),
          (r.costOfGoodsPaise / 100).toFixed(2),
          (r.estimatedProfitPaise / 100).toFixed(2),
        ].join(','),
      );
      return {
        filename: `monthly-product-report-${report.month}.csv`,
        contentType: 'text/csv; charset=utf-8',
        buffer: Buffer.from([headers.join(','), ...csvRows].join('\n'), 'utf8'),
      };
    }

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet(`Monthly Report ${report.month}`);
    sheet.addRow(headers);
    for (const r of report.rows) {
      sheet.addRow([
        r.productName,
        r.sku,
        r.categoryName,
        r.openingStock,
        r.unitsSold,
        r.returnedUnits,
        r.closingStock,
        r.grossSalesPaise / 100,
        r.discountsPaise / 100,
        r.netSalesPaise / 100,
        r.costOfGoodsPaise / 100,
        r.estimatedProfitPaise / 100,
      ]);
    }
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return {
      filename: `monthly-product-report-${report.month}.xlsx`,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
  }

  async getGstSummaryReport(monthStr?: string) {
    const { month, start, end } = this.parseMonthBounds(monthStr);
    const orders = await this.prisma.order.findMany({
      where: {
        createdAt: { gte: start, lte: end },
        status: { not: 'CANCELLED' },
        paymentStatus: { in: ['PAID', 'PARTIALLY_REFUNDED'] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderNumber: true,
        invoiceNumber: true,
        createdAt: true,
        subtotalPaise: true,
        discountPaise: true,
        cgstPaise: true,
        sgstPaise: true,
        igstPaise: true,
        taxPaise: true,
        totalPaise: true,
      },
    });

    const summary = orders.reduce(
      (acc, o) => ({
        invoiceCount: acc.invoiceCount + 1,
        taxablePaise: acc.taxablePaise + (o.totalPaise - o.taxPaise),
        cgstPaise: acc.cgstPaise + o.cgstPaise,
        sgstPaise: acc.sgstPaise + o.sgstPaise,
        igstPaise: acc.igstPaise + o.igstPaise,
        totalTaxPaise: acc.totalTaxPaise + o.taxPaise,
        totalGrossPaise: acc.totalGrossPaise + o.totalPaise,
      }),
      {
        invoiceCount: 0,
        taxablePaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalTaxPaise: 0,
        totalGrossPaise: 0,
      },
    );

    return { month, summary, invoices: orders };
  }
}

@ApiTags('Admin Reports')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles('ADMIN_PORTAL')
@RequirePermissions(PERMISSION_SLUGS.REPORTS_EXPORT)
@Controller('admin/reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('monthly-products')
  getMonthlyProductReport(@Query('month') month?: string) {
    return this.reportsService.getMonthlyProductReport(month);
  }

  @Get('monthly-products/export')
  async exportMonthlyProductReport(
    @Query('month') month: string | undefined,
    @Query('format') format: 'csv' | 'xlsx' = 'xlsx',
    @Res() reply: FastifyReply,
  ) {
    const file = await this.reportsService.exportMonthlyProductReport(month, format);
    void reply
      .header('Content-Type', file.contentType)
      .header('Content-Disposition', `attachment; filename="${file.filename}"`)
      .send(file.buffer);
  }

  @Get('gst')
  getGstSummaryReport(@Query('month') month?: string) {
    return this.reportsService.getGstSummaryReport(month);
  }
}

@Module({
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
