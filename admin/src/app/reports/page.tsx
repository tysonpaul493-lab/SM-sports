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
import { adminApi } from '@/lib/admin-api';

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
  invoices: Array<{
    id: string;
    orderNumber: string;
    invoiceNumber: string | null;
    createdAt: string;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    totalPaise: number;
  }>;
}

export default function ReportsPage() {
  const { showToast } = useAdminFeedback();
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [month, setMonth] = useState(defaultMonth);

  const {
    data: report,
    isLoading,
    isError,
    refetch,
  } = useQuery<MonthlyReportResponse>({
    queryKey: ['monthly-product-report', month],
    queryFn: async () =>
      (await adminApi.get(`/admin/reports/monthly-products?month=${month}`)).data,
  });

  const { data: gstReport } = useQuery<GstReportResponse>({
    queryKey: ['gst-report', month],
    queryFn: async () => (await adminApi.get(`/admin/reports/gst?month=${month}`)).data,
  });

  async function exportMonthly(format: 'csv' | 'xlsx') {
    try {
      const res = await adminApi.get(
        `/admin/reports/monthly-products/export?month=${month}&format=${format}`,
        { responseType: 'blob' },
      );
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `monthly-product-report-${month}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${month} report (${format.toUpperCase()})`, 'info');
    } catch {
      showToast('Failed to export monthly report', 'error');
    }
  }

  return (
    <AdminShell
      title="Monthly Product & GST Reports"
      subtitle="Opening/closing inventory reconciliation, COGS, profit, and GST filing summary"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-9 rounded-full border border-[#D4D0C7] bg-white px-4 text-xs font-bold"
          />
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={() => exportMonthly('csv')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={() => exportMonthly('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#142E24] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Excel (.xlsx)
          </motion.button>
        </div>
      }
    >
      {/* GST Summary Cards */}
      {gstReport ? (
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

      {/* Monthly Product Report Table */}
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
            {isLoading ? <TableSkeletonRows cols={12} rows={5} /> : null}
            {isError ? (
              <TableErrorRow
                cols={12}
                message="Could not fetch monthly product report."
                onRetry={() => refetch()}
              />
            ) : null}
            {!isLoading && !isError && (report?.rows ?? []).length === 0 ? (
              <TableEmptyRow cols={12} message={`No product sales or movements found for ${month}.`} />
            ) : null}
            {(report?.rows ?? []).map((r) => (
              <tr key={r.sku} className="hover:bg-[#F7F6F2]/60">
                <td className="p-3.5 font-bold text-[#111815]">{r.productName}</td>
                <td className="p-3.5 font-mono text-[11px] text-[#646C68]">{r.sku}</td>
                <td className="p-3.5">{r.categoryName}</td>
                <td className="p-3.5 text-right font-mono">{r.openingStock}</td>
                <td className="p-3.5 text-right font-mono font-bold text-[#142E24]">
                  {r.unitsSold}
                </td>
                <td className="p-3.5 text-right font-mono text-amber-700">
                  {r.returnedUnits}
                </td>
                <td className="p-3.5 text-right font-mono font-bold">{r.closingStock}</td>
                <td className="p-3.5 text-right font-mono">{formatInr(r.grossSalesPaise)}</td>
                <td className="p-3.5 text-right font-mono">{formatInr(r.discountsPaise)}</td>
                <td className="p-3.5 text-right font-mono font-bold">
                  {formatInr(r.netSalesPaise)}
                </td>
                <td className="p-3.5 text-right font-mono">{formatInr(r.costOfGoodsPaise)}</td>
                <td className="p-3.5 text-right font-mono font-extrabold text-emerald-700">
                  {formatInr(r.estimatedProfitPaise)}
                </td>
              </tr>
            ))}
          </tbody>
          {report ? (
            <tfoot className="border-t-2 border-[#142E24] bg-[#EFECE6] font-mono font-extrabold text-[#111815]">
              <tr>
                <td colSpan={4} className="p-3.5">TOTALS ({report.month})</td>
                <td className="p-3.5 text-right">{report.totals.unitsSold}</td>
                <td className="p-3.5 text-right">{report.totals.returnedUnits}</td>
                <td className="p-3.5 text-right">—</td>
                <td className="p-3.5 text-right">{formatInr(report.totals.grossSalesPaise)}</td>
                <td className="p-3.5 text-right">{formatInr(report.totals.discountsPaise)}</td>
                <td className="p-3.5 text-right">{formatInr(report.totals.netSalesPaise)}</td>
                <td className="p-3.5 text-right">{formatInr(report.totals.costOfGoodsPaise)}</td>
                <td className="p-3.5 text-right text-emerald-800">
                  {formatInr(report.totals.estimatedProfitPaise)}
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </AdminShell>
  );
}
