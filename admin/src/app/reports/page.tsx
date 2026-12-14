'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { motion } from 'motion/react';
import { formatInr, type MonthlyProductReportRow } from '@sm-sports/shared';
import {
  TableEmptyRow,
  TableErrorRow,
  TableSkeletonRows,
  useAdminFeedback,
} from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi, extractAdminErrorMessage } from '@/lib/admin-api';

type ReportKind =
  | 'monthly-products'
  | 'gst'
  | 'sales'
  | 'categories'
  | 'brands'
  | 'inventory'
  | 'customers'
  | 'orders'
  | 'refunds';

const REPORT_TABS: Array<{ id: ReportKind; label: string }> = [
  { id: 'monthly-products', label: 'Products' },
  { id: 'gst', label: 'GST Tax' },
  { id: 'sales', label: 'Sales' },
  { id: 'categories', label: 'Categories' },
  { id: 'brands', label: 'Brands' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'customers', label: 'Customers' },
  { id: 'orders', label: 'Orders' },
  { id: 'refunds', label: 'Refunds' },
];

interface MonthlyReportResponse {
  month: string;
  rows: MonthlyProductReportRow[];
  totals: {
    unitsSold: number;
    returnedUnits: number;
    grossSalesPaise: number;
    discountsPaise: number;
    netSalesPaise: number;
    costOfGoodsPaise: number;
    estimatedProfitPaise: number;
  };
}

interface GstReportResponse {
  month: string;
  summary: {
    invoiceCount: number;
    taxablePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    totalTaxPaise: number;
    totalGrossPaise: number;
  };
}

interface GenericReportResponse {
  title: string;
  month: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export default function ReportsPage() {
  const { showToast } = useAdminFeedback();
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [month, setMonth] = useState(defaultMonth);
  const [kind, setKind] = useState<ReportKind>('monthly-products');

  const {
    data: monthlyReport,
    isLoading: loadingMonthly,
    isError: errorMonthly,
    refetch: refetchMonthly,
  } = useQuery<MonthlyReportResponse>({
    queryKey: ['monthly-product-report', month],
    enabled: kind === 'monthly-products',
    queryFn: async () =>
      (await adminApi.get(`/admin/reports/monthly-products?month=${month}`)).data,
  });

  const { data: gstReport } = useQuery<GstReportResponse>({
    queryKey: ['gst-report', month],
    queryFn: async () => (await adminApi.get(`/admin/reports/gst?month=${month}`)).data,
  });

  const {
    data: structuredReport,
    isLoading: loadingStructured,
    isError: errorStructured,
    refetch: refetchStructured,
  } = useQuery<GenericReportResponse>({
    queryKey: ['structured-report', kind, month],
    enabled: kind !== 'monthly-products',
    queryFn: async () => (await adminApi.get(`/admin/reports/${kind}?month=${month}`)).data,
  });

  async function exportReport(format: 'csv' | 'xlsx' | 'pdf') {
    try {
      const res = await adminApi.get(
        `/admin/reports/${kind}/export?month=${month}&format=${format}`,
        { responseType: 'blob' },
      );
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sm-sports-${kind}-${month}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${kind} (${format.toUpperCase()})`, 'info');
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Failed to export report'), 'error');
    }
  }

  const structuredCols = Math.max(4, structuredReport?.headers?.length ?? 5);

  return (
    <AdminShell
      title="Financial, GST & Operational Reports"
      subtitle="Monthly reconciliation, GST summaries, sales, category/brand performance, inventory, customers, orders & refunds"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-9 rounded-full border border-[#D4D0C7] bg-white px-3 text-xs font-bold"
          />
          {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.95 }}
              key={fmt}
              type="button"
              onClick={() => exportReport(fmt)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold uppercase cursor-pointer ${
                fmt === 'xlsx'
                  ? 'bg-[#142E24] text-white'
                  : 'border border-[#D4D0C7] bg-white text-[#111815]'
              }`}
            >
              <Download className="h-3.5 w-3.5" /> {fmt}
            </motion.button>
          ))}
        </div>
      }
    >
      {/* Report Type Tabs */}
      <div className="mb-5 flex flex-wrap gap-1.5">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setKind(t.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
              kind === t.id
                ? 'bg-[#E85D2A] text-white'
                : 'border border-[#D4D0C7] bg-white text-[#111815]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* GST Summary Cards */}
      {gstReport && (kind === 'monthly-products' || kind === 'gst') ? (
        <div className="mb-6 grid grid-cols-2 gap-3.5 sm:grid-cols-5">
          {[
            { label: 'GST Invoices', val: String(gstReport.summary.invoiceCount) },
            { label: 'Taxable Value', val: formatInr(gstReport.summary.taxablePaise) },
            { label: 'CGST', val: formatInr(gstReport.summary.cgstPaise) },
            { label: 'SGST', val: formatInr(gstReport.summary.sgstPaise) },
            { label: 'IGST', val: formatInr(gstReport.summary.igstPaise) },
          ].map((c) => (
            <div key={c.label} className="rounded-2xl border border-[#E2DFD7] bg-white p-4">
              <p className="text-[11px] font-bold uppercase text-[#646C68]">{c.label}</p>
              <p className="mt-1 font-mono text-base font-extrabold text-[#142E24]">{c.val}</p>
            </div>
          ))}
        </div>
      ) : null}

      {kind === 'monthly-products' ? (
        <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
          <table className="w-full min-w-[1100px] text-left text-xs">
            <thead className="border-b border-[#E2DFD7] bg-[#F7F6F2] text-[11px] uppercase text-[#646C68]">
              <tr>
                <th className="p-3.5">Product Name</th>
                <th className="p-3.5">SKU</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5 text-right">Opening</th>
                <th className="p-3.5 text-right">Sold</th>
                <th className="p-3.5 text-right">Returned</th>
                <th className="p-3.5 text-right">Closing</th>
                <th className="p-3.5 text-right">Gross Sales</th>
                <th className="p-3.5 text-right">Discounts</th>
                <th className="p-3.5 text-right">Net Sales</th>
                <th className="p-3.5 text-right">COGS</th>
                <th className="p-3.5 text-right">Est. Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {loadingMonthly ? <TableSkeletonRows cols={12} rows={5} /> : null}
              {errorMonthly ? (
                <TableErrorRow cols={12} message="Could not fetch monthly product report." onRetry={() => refetchMonthly()} />
              ) : null}
              {!loadingMonthly && !errorMonthly && (monthlyReport?.rows ?? []).length === 0 ? (
                <TableEmptyRow cols={12} message={`No product sales or movements found for ${month}.`} />
              ) : null}
              {(monthlyReport?.rows ?? []).map((r) => (
                <tr key={r.sku} className="hover:bg-[#F7F6F2]/60">
                  <td className="p-3.5 font-bold text-[#111815]">{r.productName}</td>
                  <td className="p-3.5 font-mono text-[11px] text-[#646C68]">{r.sku}</td>
                  <td className="p-3.5">{r.categoryName}</td>
                  <td className="p-3.5 text-right font-mono">{r.openingStock}</td>
                  <td className="p-3.5 text-right font-mono font-bold text-[#142E24]">{r.unitsSold}</td>
                  <td className="p-3.5 text-right font-mono text-amber-700">{r.returnedUnits}</td>
                  <td className="p-3.5 text-right font-mono font-bold">{r.closingStock}</td>
                  <td className="p-3.5 text-right font-mono">{formatInr(r.grossSalesPaise)}</td>
                  <td className="p-3.5 text-right font-mono">{formatInr(r.discountsPaise)}</td>
                  <td className="p-3.5 text-right font-mono font-bold">{formatInr(r.netSalesPaise)}</td>
                  <td className="p-3.5 text-right font-mono">{formatInr(r.costOfGoodsPaise)}</td>
                  <td className="p-3.5 text-right font-mono font-extrabold text-emerald-700">
                    {formatInr(r.estimatedProfitPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
            {monthlyReport ? (
              <tfoot className="border-t-2 border-[#142E24] bg-[#EFECE6] font-mono font-extrabold text-[#111815]">
                <tr>
                  <td colSpan={4} className="p-3.5">TOTALS ({monthlyReport.month})</td>
                  <td className="p-3.5 text-right">{monthlyReport.totals.unitsSold}</td>
                  <td className="p-3.5 text-right">{monthlyReport.totals.returnedUnits}</td>
                  <td className="p-3.5 text-right">—</td>
                  <td className="p-3.5 text-right">{formatInr(monthlyReport.totals.grossSalesPaise)}</td>
                  <td className="p-3.5 text-right">{formatInr(monthlyReport.totals.discountsPaise)}</td>
                  <td className="p-3.5 text-right">{formatInr(monthlyReport.totals.netSalesPaise)}</td>
                  <td className="p-3.5 text-right">{formatInr(monthlyReport.totals.costOfGoodsPaise)}</td>
                  <td className="p-3.5 text-right text-emerald-800">
                    {formatInr(monthlyReport.totals.estimatedProfitPaise)}
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
          <div className="border-b border-[#E2DFD7] bg-[#F7F6F2] px-4 py-3 text-xs font-extrabold text-[#142E24]">
            {structuredReport?.title ?? `${kind.toUpperCase()} Report`}
          </div>
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-[#E2DFD7] bg-[#F7F6F2] text-[11px] uppercase text-[#646C68]">
              <tr>
                {(structuredReport?.headers ?? []).map((h) => (
                  <th key={h} className="p-3.5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {loadingStructured ? <TableSkeletonRows cols={structuredCols} rows={5} /> : null}
              {errorStructured ? (
                <TableErrorRow cols={structuredCols} message="Could not load report data." onRetry={() => refetchStructured()} />
              ) : null}
              {!loadingStructured && !errorStructured && (structuredReport?.rows ?? []).length === 0 ? (
                <TableEmptyRow cols={structuredCols} message={`No records found for ${kind} in ${month}.`} />
              ) : null}
              {(structuredReport?.rows ?? []).map((row, idx) => (
                <tr key={idx} className="hover:bg-[#F7F6F2]/60">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="p-3.5 font-mono text-[11px]">
                      {String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}
