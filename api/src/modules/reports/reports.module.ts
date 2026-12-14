import { BadRequestException, Controller, Get, Injectable, Module, Param, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  and,
  asc,
  brands,
  categories,
  desc,
  eq,
  gte,
  inArray,
  inventory,
  lt,
  lte,
  ne,
  orderItems,
  orders,
  products,
  productVariants,
  refunds,
  returnItems,
  returnRequests,
  roles,
  sql,
  stockMovements,
  users,
} from '@sm-sports/database';
import { PERMISSION_SLUGS, ROLE_SLUGS, type MonthlyProductReportRow } from '@sm-sports/shared';
import ExcelJS from 'exceljs';
import type { FastifyReply } from 'fastify';
import PDFDocument from 'pdfkit';
import { RequirePermissions, Roles } from '../../common/decorators/auth.decorators';
import { RolesGuard } from '../../common/guards/auth.guards';
import { DrizzleService } from '../../infra/drizzle/drizzle.module';

export type ReportKind =
  | 'monthly-products'
  | 'gst'
  | 'sales'
  | 'categories'
  | 'brands'
  | 'inventory'
  | 'customers'
  | 'orders'
  | 'refunds';

@Injectable()
export class ReportsService {
  constructor(private readonly drizzle: DrizzleService) {}

  private parseMonthBounds(monthStr?: string): { month: string; start: Date; end: Date } {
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
        this.drizzle.db.query.productVariants.findMany({
          orderBy: (v) => [asc(v.sku)],
          with: {
            inventory: true,
            product: {
              columns: { id: true, name: true },
              with: { category: { columns: { name: true } } },
            },
          },
        }),
        this.drizzle.db
          .select({
            variantId: stockMovements.variantId,
            sumDelta: sql<number>`COALESCE(SUM(${stockMovements.quantityDelta}), 0)::int`,
          })
          .from(stockMovements)
          .where(lt(stockMovements.createdAt, start))
          .groupBy(stockMovements.variantId),
        this.drizzle.db
          .select({
            variantId: stockMovements.variantId,
            sumDelta: sql<number>`COALESCE(SUM(${stockMovements.quantityDelta}), 0)::int`,
          })
          .from(stockMovements)
          .where(and(gte(stockMovements.createdAt, start), lte(stockMovements.createdAt, end)))
          .groupBy(stockMovements.variantId),
        this.drizzle.db
          .select({
            variantId: orderItems.variantId,
            quantity: orderItems.quantity,
            unitPricePaise: orderItems.unitPricePaise,
            discountPaise: orderItems.discountPaise,
            totalPaise: orderItems.totalPaise,
            taxPaise: orderItems.taxPaise,
            unitCostPaise: orderItems.unitCostPaise,
          })
          .from(orderItems)
          .innerJoin(orders, eq(orderItems.orderId, orders.id))
          .where(
            and(
              gte(orders.createdAt, start),
              lte(orders.createdAt, end),
              ne(orders.status, 'CANCELLED'),
              inArray(orders.paymentStatus, ['PAID', 'PARTIALLY_REFUNDED']),
            ),
          ),
        this.drizzle.db
          .select({
            variantId: orderItems.variantId,
            quantity: returnItems.quantity,
          })
          .from(returnItems)
          .innerJoin(returnRequests, eq(returnItems.returnRequestId, returnRequests.id))
          .innerJoin(orderItems, eq(returnItems.orderItemId, orderItems.id))
          .where(
            and(
              gte(returnRequests.createdAt, start),
              lte(returnRequests.createdAt, end),
              inArray(returnRequests.status, ['RECEIVED', 'REFUNDED']),
            ),
          ),
      ]);

    const beforeMap = new Map(movementsBeforeStart.map((m) => [m.variantId, Number(m.sumDelta)]));
    const monthMvMap = new Map(movementsInMonth.map((m) => [m.variantId, Number(m.sumDelta)]));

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
      returnsByVariant.set(ri.variantId, (returnsByVariant.get(ri.variantId) ?? 0) + ri.quantity);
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

  async getGstSummaryReport(monthStr?: string) {
    const { month, start, end } = this.parseMonthBounds(monthStr);
    const invoices = await this.drizzle.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        invoiceNumber: orders.invoiceNumber,
        createdAt: orders.createdAt,
        subtotalPaise: orders.subtotalPaise,
        discountPaise: orders.discountPaise,
        cgstPaise: orders.cgstPaise,
        sgstPaise: orders.sgstPaise,
        igstPaise: orders.igstPaise,
        taxPaise: orders.taxPaise,
        totalPaise: orders.totalPaise,
      })
      .from(orders)
      .where(
        and(
          gte(orders.createdAt, start),
          lte(orders.createdAt, end),
          ne(orders.status, 'CANCELLED'),
          inArray(orders.paymentStatus, ['PAID', 'PARTIALLY_REFUNDED']),
        ),
      )
      .orderBy(desc(orders.createdAt));

    const summary = invoices.reduce(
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

    const title = `GST Tax Invoice Report (${month})`;
    const headers = [
      'Invoice No',
      'Order No',
      'Date',
      'Taxable Value (INR)',
      'CGST (INR)',
      'SGST (INR)',
      'IGST (INR)',
      'Total GST (INR)',
      'Gross Total (INR)',
    ];
    const rows = invoices.map((i) => [
      i.invoiceNumber ?? i.orderNumber,
      i.orderNumber,
      i.createdAt.toISOString().slice(0, 10),
      Number(((i.totalPaise - i.taxPaise) / 100).toFixed(2)),
      Number((i.cgstPaise / 100).toFixed(2)),
      Number((i.sgstPaise / 100).toFixed(2)),
      Number((i.igstPaise / 100).toFixed(2)),
      Number((i.taxPaise / 100).toFixed(2)),
      Number((i.totalPaise / 100).toFixed(2)),
    ]);

    return { title, month, headers, rows, summary, invoices };
  }

  async getStructuredReport(kind: ReportKind, monthStr?: string) {
    const { month, start, end } = this.parseMonthBounds(monthStr);

    switch (kind) {
      case 'monthly-products': {
        const rep = await this.getMonthlyProductReport(monthStr);
        return {
          title: `Product Performance Report (${rep.month})`,
          month: rep.month,
          headers: [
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
          ],
          rows: rep.rows.map((r) => [
            r.productName,
            r.sku,
            r.categoryName,
            r.openingStock,
            r.unitsSold,
            r.returnedUnits,
            r.closingStock,
            Number((r.grossSalesPaise / 100).toFixed(2)),
            Number((r.discountsPaise / 100).toFixed(2)),
            Number((r.netSalesPaise / 100).toFixed(2)),
            Number((r.costOfGoodsPaise / 100).toFixed(2)),
            Number((r.estimatedProfitPaise / 100).toFixed(2)),
          ]),
          raw: rep,
        };
      }
      case 'gst': {
        const gst = await this.getGstSummaryReport(monthStr);
        return {
          title: gst.title,
          month: gst.month,
          headers: gst.headers,
          rows: gst.rows,
          raw: { month: gst.month, summary: gst.summary, invoices: gst.invoices },
        };
      }
      case 'sales': {
        const rows = await this.drizzle.db
          .select({
            date: sql<string>`to_char(${orders.createdAt}, 'YYYY-MM-DD')`,
            paymentMethod: sql<string>`${orders.paymentMethod}::text`,
            ordersCount: sql<number>`COUNT(*)::int`,
            subtotalPaise: sql<number>`COALESCE(SUM(${orders.subtotalPaise}), 0)::bigint`,
            discountPaise: sql<number>`COALESCE(SUM(${orders.discountPaise}), 0)::bigint`,
            shippingPaise: sql<number>`COALESCE(SUM(${orders.shippingPaise}), 0)::bigint`,
            taxPaise: sql<number>`COALESCE(SUM(${orders.taxPaise}), 0)::bigint`,
            totalPaise: sql<number>`COALESCE(SUM(${orders.totalPaise}), 0)::bigint`,
          })
          .from(orders)
          .where(
            and(
              gte(orders.createdAt, start),
              lte(orders.createdAt, end),
              ne(orders.status, 'CANCELLED'),
              inArray(orders.paymentStatus, ['PAID', 'PARTIALLY_REFUNDED']),
            ),
          )
          .groupBy(sql`to_char(${orders.createdAt}, 'YYYY-MM-DD')`, orders.paymentMethod)
          .orderBy(sql`to_char(${orders.createdAt}, 'YYYY-MM-DD') DESC`);

        return {
          title: `Sales Report (${month})`,
          month,
          headers: [
            'Date',
            'Payment Method',
            'Orders',
            'Subtotal (INR)',
            'Discounts (INR)',
            'Shipping (INR)',
            'Tax (INR)',
            'Total Sales (INR)',
          ],
          rows: rows.map((r) => [
            r.date,
            r.paymentMethod,
            Number(r.ordersCount),
            Number((Number(r.subtotalPaise) / 100).toFixed(2)),
            Number((Number(r.discountPaise) / 100).toFixed(2)),
            Number((Number(r.shippingPaise) / 100).toFixed(2)),
            Number((Number(r.taxPaise) / 100).toFixed(2)),
            Number((Number(r.totalPaise) / 100).toFixed(2)),
          ]),
          raw: { month, rows },
        };
      }
      case 'categories': {
        const rows = await this.drizzle.db
          .select({
            categoryName: categories.name,
            unitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
            revenuePaise: sql<number>`COALESCE(SUM(${orderItems.totalPaise}), 0)::bigint`,
            cogsPaise: sql<number>`COALESCE(SUM(${orderItems.unitCostPaise} * ${orderItems.quantity}), 0)::bigint`,
            taxPaise: sql<number>`COALESCE(SUM(${orderItems.taxPaise}), 0)::bigint`,
          })
          .from(orderItems)
          .innerJoin(orders, eq(orderItems.orderId, orders.id))
          .innerJoin(products, eq(orderItems.productId, products.id))
          .innerJoin(categories, eq(products.categoryId, categories.id))
          .where(
            and(
              gte(orders.createdAt, start),
              lte(orders.createdAt, end),
              ne(orders.status, 'CANCELLED'),
              inArray(orders.paymentStatus, ['PAID', 'PARTIALLY_REFUNDED']),
            ),
          )
          .groupBy(categories.name)
          .orderBy(sql`SUM(${orderItems.totalPaise}) DESC`);

        return {
          title: `Category Sales Report (${month})`,
          month,
          headers: ['Category', 'Units Sold', 'Revenue (INR)', 'Tax (INR)', 'COGS (INR)', 'Est. Profit (INR)'],
          rows: rows.map((r) => {
            const rev = Number(r.revenuePaise);
            const tax = Number(r.taxPaise);
            const cogs = Number(r.cogsPaise);
            return [
              r.categoryName,
              Number(r.unitsSold),
              Number((rev / 100).toFixed(2)),
              Number((tax / 100).toFixed(2)),
              Number((cogs / 100).toFixed(2)),
              Number(((rev - tax - cogs) / 100).toFixed(2)),
            ];
          }),
          raw: { month, rows },
        };
      }
      case 'brands': {
        const rows = await this.drizzle.db
          .select({
            brandName: brands.name,
            unitsSold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
            revenuePaise: sql<number>`COALESCE(SUM(${orderItems.totalPaise}), 0)::bigint`,
            cogsPaise: sql<number>`COALESCE(SUM(${orderItems.unitCostPaise} * ${orderItems.quantity}), 0)::bigint`,
          })
          .from(orderItems)
          .innerJoin(orders, eq(orderItems.orderId, orders.id))
          .innerJoin(products, eq(orderItems.productId, products.id))
          .innerJoin(brands, eq(products.brandId, brands.id))
          .where(
            and(
              gte(orders.createdAt, start),
              lte(orders.createdAt, end),
              ne(orders.status, 'CANCELLED'),
              inArray(orders.paymentStatus, ['PAID', 'PARTIALLY_REFUNDED']),
            ),
          )
          .groupBy(brands.name)
          .orderBy(sql`SUM(${orderItems.totalPaise}) DESC`);

        return {
          title: `Brand Sales Report (${month})`,
          month,
          headers: ['Brand', 'Units Sold', 'Revenue (INR)', 'Cost of Goods (INR)', 'Est. Margin (INR)'],
          rows: rows.map((r) => {
            const rev = Number(r.revenuePaise);
            const cogs = Number(r.cogsPaise);
            return [
              r.brandName,
              Number(r.unitsSold),
              Number((rev / 100).toFixed(2)),
              Number((cogs / 100).toFixed(2)),
              Number(((rev - cogs) / 100).toFixed(2)),
            ];
          }),
          raw: { month, rows },
        };
      }
      case 'inventory': {
        const invRows = await this.drizzle.db.query.inventory.findMany({
          orderBy: (inv) => [asc(inv.quantityOnHand)],
          with: {
            variant: {
              with: { product: { columns: { name: true } } },
            },
          },
        });
        return {
          title: 'Inventory Valuation & Stock Report',
          month,
          headers: [
            'SKU',
            'Product',
            'Variant',
            'Warehouse',
            'On Hand',
            'Reserved',
            'Available',
            'Damaged',
            'Stock Value at Cost (INR)',
          ],
          rows: invRows.map((i) => {
            const avail = Math.max(0, i.quantityOnHand - i.quantityReserved);
            return [
              i.variant.sku,
              i.variant.product.name,
              i.variant.title,
              i.warehouseLocation,
              i.quantityOnHand,
              i.quantityReserved,
              avail,
              i.quantityDamaged,
              Number(((i.quantityOnHand * i.variant.costPricePaise) / 100).toFixed(2)),
            ];
          }),
          raw: { month, rows: invRows },
        };
      }
      case 'customers': {
        const custRole = await this.drizzle.db.query.roles.findFirst({
          where: eq(roles.slug, ROLE_SLUGS.CUSTOMER),
        });
        const custRows = custRole
          ? await this.drizzle.db
              .select({
                email: users.email,
                name: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
                phone: users.phone,
                ordersCount: sql<number>`COUNT(${orders.id})::int`,
                totalSpentPaise: sql<number>`COALESCE(SUM(${orders.totalPaise}) FILTER (WHERE ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED')), 0)::bigint`,
              })
              .from(users)
              .leftJoin(orders, eq(users.id, orders.userId))
              .where(eq(users.roleId, custRole.id))
              .groupBy(users.id, users.email, users.firstName, users.lastName, users.phone)
              .orderBy(sql`COALESCE(SUM(${orders.totalPaise}) FILTER (WHERE ${orders.paymentStatus} IN ('PAID','PARTIALLY_REFUNDED')), 0) DESC`)
          : [];
        return {
          title: 'Customer Report',
          month,
          headers: ['Name', 'Email', 'Phone', 'Total Orders', 'Lifetime Spend (INR)'],
          rows: custRows.map((c) => [
            c.name,
            c.email,
            c.phone ?? '-',
            Number(c.ordersCount),
            Number((Number(c.totalSpentPaise) / 100).toFixed(2)),
          ]),
          raw: { month, rows: custRows },
        };
      }
      case 'orders': {
        const ordRows = await this.drizzle.db.query.orders.findMany({
          where: and(gte(orders.createdAt, start), lte(orders.createdAt, end)),
          orderBy: (o) => [desc(o.createdAt)],
          with: { user: { columns: { email: true, firstName: true, lastName: true } } },
        });
        return {
          title: `Orders Report (${month})`,
          month,
          headers: [
            'Order No',
            'Date',
            'Customer',
            'Status',
            'Payment Status',
            'Method',
            'Total (INR)',
          ],
          rows: ordRows.map((o) => [
            o.orderNumber,
            o.createdAt.toISOString().slice(0, 10),
            o.user.email,
            o.status,
            o.paymentStatus,
            o.paymentMethod,
            Number((o.totalPaise / 100).toFixed(2)),
          ]),
          raw: { month, rows: ordRows },
        };
      }
      case 'refunds': {
        const refRows = await this.drizzle.db.query.refunds.findMany({
          where: and(gte(refunds.createdAt, start), lte(refunds.createdAt, end)),
          orderBy: (r) => [desc(r.createdAt)],
          with: {
            order: { columns: { orderNumber: true } },
            processedBy: { columns: { email: true } },
          },
        });
        return {
          title: `Refunds Report (${month})`,
          month,
          headers: [
            'Refund ID',
            'Order No',
            'Date',
            'Amount (INR)',
            'Status',
            'Reason',
            'Processed By',
          ],
          rows: refRows.map((r) => [
            r.razorpayRefundId ?? r.id,
            r.order.orderNumber,
            r.createdAt.toISOString().slice(0, 10),
            Number((r.amountPaise / 100).toFixed(2)),
            r.status,
            r.reason,
            r.processedBy?.email ?? 'System',
          ]),
          raw: { month, rows: refRows },
        };
      }
      default:
        throw new BadRequestException(`Unsupported report type "${kind}"`);
    }
  }

  async exportReportFile(
    kind: ReportKind,
    monthStr?: string,
    format: 'csv' | 'xlsx' | 'pdf' = 'xlsx',
  ) {
    const rep = await this.getStructuredReport(kind, monthStr);

    if (format === 'csv') {
      const esc = (v: string | number) => {
        const s = String(v ?? '');
        return s.includes(',') || s.includes('"') || s.includes('\n')
          ? `"${s.replace(/"/g, '""')}"`
          : s;
      };
      const lines = [
        rep.headers.map(esc).join(','),
        ...rep.rows.map((r) => r.map(esc).join(',')),
      ];
      return {
        filename: `sm-sports-${kind}-${rep.month}.csv`,
        contentType: 'text/csv; charset=utf-8',
        buffer: Buffer.from(lines.join('\r\n'), 'utf8'),
      };
    }

    if (format === 'pdf') {
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      const pdfPromise = new Promise<Buffer>((resolve) => {
        doc.on('end', () => resolve(Buffer.concat(chunks)));
      });
      doc.fontSize(15).fillColor('#142E24').text(rep.title);
      doc.fontSize(8.5).fillColor('#555555').text(`Generated: ${new Date().toISOString()}`);
      doc.moveDown(0.75);
      doc.fontSize(8.5).fillColor('#142E24').text(rep.headers.join(' | '));
      doc.moveDown(0.3);
      for (const r of rep.rows.slice(0, 200)) {
        doc.fontSize(8).fillColor('#222222').text(r.map((cell) => String(cell ?? '')).join(' | '));
      }
      doc.end();
      return {
        filename: `sm-sports-${kind}-${rep.month}.pdf`,
        contentType: 'application/pdf',
        buffer: await pdfPromise,
      };
    }

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet(kind.slice(0, 31));
    sheet.addRow(rep.headers);
    for (const r of rep.rows) {
      sheet.addRow(r);
    }
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return {
      filename: `sm-sports-${kind}-${rep.month}.xlsx`,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    };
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
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'xlsx',
    @Res() reply: FastifyReply,
  ) {
    const file = await this.reportsService.exportReportFile('monthly-products', month, format);
    void reply
      .header('Content-Type', file.contentType)
      .header('Content-Disposition', `attachment; filename="${file.filename}"`)
      .send(file.buffer);
  }

  @Get('gst')
  getGstSummaryReport(@Query('month') month?: string) {
    return this.reportsService.getGstSummaryReport(month);
  }

  @Get(':kind')
  getStructuredReport(
    @Param('kind') kind: ReportKind,
    @Query('month') month?: string,
  ) {
    return this.reportsService.getStructuredReport(kind, month);
  }

  @Get(':kind/export')
  async exportStructuredReport(
    @Param('kind') kind: ReportKind,
    @Query('month') month: string | undefined,
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'xlsx',
    @Res() reply: FastifyReply,
  ) {
    const file = await this.reportsService.exportReportFile(kind, month, format);
    void reply
      .header('Content-Type', file.contentType)
      .header('Content-Disposition', `attachment; filename="${file.filename}"`)
      .send(file.buffer);
  }
}

@Module({
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
