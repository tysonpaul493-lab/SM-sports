'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, Download, IndianRupee, PackageCheck, TrendingUp, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { MotionItem, MotionStagger } from '@sm-sports/ui';
import { formatInr, type AnalyticsOverviewDto } from '@sm-sports/shared';
import { AdminShell } from '@/components/admin-shell';
import { useAdminFeedback } from '@/components/admin-feedback';
import { adminApi, extractAdminErrorMessage } from '@/lib/admin-api';

interface RevenueAnalyticsResponse {
  granularity: string;
  series: Array<{
    period: string;
    revenuePaise: number;
    profitPaise: number;
    ordersCount: number;
  }>;
  productRevenue: Array<{
    productId: string;
    productName: string;
    unitsSold: number;
    revenuePaise: number;
  }>;
  categoryRevenue: Array<{
    categoryName: string;
    revenuePaise: number;
    unitsSold: number;
  }>;
  brandRevenue: Array<{
    brandName: string;
    revenuePaise: number;
    unitsSold: number;
  }>;
  paymentMethods: Array<{
    method: string;
    revenuePaise: number;
    ordersCount: number;
  }>;
  customerAnalysis: {
    topCustomers: Array<{
      userId: string;
      name: string;
      email: string;
      ordersCount: number;
      totalSpentPaise: number;
    }>;
    repeatCustomersCount: number;
    singleOrderCustomersCount: number;
  };
}

const PIE_COLORS = ['#142E24', '#E85D2A', '#3B6E5C', '#D97706', '#646C68'];

export default function AdminDashboardPage() {
  const { showToast } = useAdminFeedback();
  const [granularity, setGranularity] = useState<
    'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
  >('monthly');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showAllMetrics, setShowAllMetrics] = useState(false);
  const [activeTab, setActiveTab] = useState<'revenue' | 'breakdown'>('revenue');

  const { data: overview, isLoading: loadingOverview } = useQuery<
    AnalyticsOverviewDto & { actualProfitPaise?: number; grossMarginPercent?: number }
  >({
    queryKey: ['admin-overview', from, to],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const q = qs.toString();
      return (await adminApi.get(`/admin/analytics/overview${q ? `?${q}` : ''}`)).data;
    },
  });

  const { data: revenue } = useQuery<RevenueAnalyticsResponse>({
    queryKey: ['admin-revenue', granularity, from, to],
    queryFn: async () => {
      const qs = new URLSearchParams({ granularity });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      return (await adminApi.get(`/admin/analytics/revenue?${qs.toString()}`)).data;
    },
  });

  async function downloadExport(format: 'csv' | 'xlsx' | 'pdf') {
    try {
      const qs = new URLSearchParams({ granularity, format });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const res = await adminApi.get(`/admin/analytics/export?${qs.toString()}`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sm-sports-revenue-${granularity}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported revenue report (${format.toUpperCase()})`, 'info');
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Failed to export analytics report'), 'error');
    }
  }

  const primaryKpis = overview
    ? [
        { label: 'Total Revenue', val: formatInr(overview.totalRevenuePaise), sub: `${formatInr(overview.monthlyRevenuePaise)} this month`, icon: IndianRupee, accent: 'text-[#142E24]' },
        {
          label: 'Actual / Est. Profit',
          val: formatInr(overview.actualProfitPaise ?? 0),
          sub: `Est. (all paid): ${formatInr(overview.estimatedProfitPaise)}`,
          icon: TrendingUp,
          accent: 'text-emerald-700',
        },
        { label: 'Total Orders', val: String(overview.totalOrders), sub: `${overview.completedOrders} completed · ${overview.pendingOrders} pending`, icon: PackageCheck, accent: 'text-[#111815]' },
        { label: 'Total Customers', val: String(overview.totalCustomers), sub: `+${overview.newCustomersThisMonth} new · ${overview.totalProducts} products`, icon: Users, accent: 'text-[#D95D39]' },
      ]
    : [];

  const detailedKpis = overview
    ? [
        { label: 'Daily Revenue', val: formatInr(overview.dailyRevenuePaise), accent: 'text-[#142E24]' },
        { label: 'Monthly Revenue', val: formatInr(overview.monthlyRevenuePaise), accent: 'text-[#142E24]' },
        { label: 'Yearly Revenue', val: formatInr(overview.yearlyRevenuePaise), accent: 'text-[#142E24]' },
        { label: 'Actual Profit (Delivered)', val: formatInr(overview.actualProfitPaise ?? 0), accent: 'text-emerald-700' },
        { label: 'Estimated Profit (Paid)', val: formatInr(overview.estimatedProfitPaise), accent: 'text-emerald-600' },
        { label: 'Avg Order Value', val: formatInr(overview.averageOrderValuePaise), accent: 'text-[#111815]' },
        { label: 'Completed Orders', val: String(overview.completedOrders), accent: 'text-emerald-700' },
        { label: 'Pending Orders', val: String(overview.pendingOrders), accent: 'text-amber-700' },
        { label: 'Cancelled Orders', val: String(overview.cancelledOrders), accent: 'text-red-600' },
        { label: 'New Customers (Mo)', val: String(overview.newCustomersThisMonth), accent: 'text-[#142E24]' },
        { label: 'Total Products', val: String(overview.totalProducts), accent: 'text-[#111815]' },
        { label: 'Units Sold', val: String(overview.totalUnitsSold), accent: 'text-[#142E24]' },
        { label: 'Low Stock SKUs', val: String(overview.lowStockCount), accent: 'text-amber-700' },
        { label: 'Out of Stock SKUs', val: String(overview.outOfStockCount), accent: 'text-red-600' },
        { label: 'Refunds Issued', val: formatInr(overview.refundAmountPaise), accent: 'text-red-600' },
      ]
    : [];

  const seriesData = (revenue?.series ?? []).map((s) => ({
    period: s.period,
    revenueInr: Math.round(s.revenuePaise / 100),
    profitInr: Math.round(s.profitPaise / 100),
    orders: s.ordersCount,
  }));

  const categoryData = (revenue?.categoryRevenue ?? []).map((c) => ({
    name: c.categoryName,
    revenueInr: Math.round(c.revenuePaise / 100),
  }));

  const brandData = (revenue?.brandRevenue ?? []).map((b) => ({
    name: b.brandName,
    revenueInr: Math.round(b.revenuePaise / 100),
  }));

  const paymentData = (revenue?.paymentMethods ?? []).map((m) => ({
    name: m.method.replace('RAZORPAY_', ''),
    value: Math.round(m.revenuePaise / 100),
  }));

  return (
    <AdminShell
      title="Executive Analytics"
      subtitle="Live interactive revenue, order fulfillment, stock risk, and profit metrics"
      actions={
        <div className="flex flex-wrap gap-2">
          <motion.button
            whileHover={{ scale: 1.03, y: -1 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => downloadExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold text-[#111815] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.03, y: -1 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => downloadExport('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#142E24] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Excel
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.03, y: -1 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => downloadExport('pdf')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold text-[#142E24] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </motion.button>
        </div>
      }
    >
      {/* Clean 4 Primary KPIs + Optional Detail Expand */}
      {loadingOverview ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#646C68]">
          Loading store metrics...
        </div>
      ) : (
        <div className="space-y-4">
          <MotionStagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {primaryKpis.map((k) => (
              <MotionItem
                key={k.label}
                className="flex items-start justify-between rounded-2xl border border-[#E2DFD7] bg-white p-5 transition-shadow hover:shadow-md"
              >
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#646C68]">
                    {k.label}
                  </p>
                  <p className={`mt-2 font-mono text-2xl font-extrabold ${k.accent}`}>
                    {k.val}
                  </p>
                  <p className="mt-1 text-xs text-[#646C68]">{k.sub}</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFECE6] text-[#142E24]">
                  <k.icon className="h-5 w-5" />
                </span>
              </MotionItem>
            ))}
          </MotionStagger>

          <div>
            <button
              type="button"
              onClick={() => setShowAllMetrics(!showAllMetrics)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D4D0C7] bg-white px-4 py-1.5 text-xs font-bold text-[#142E24] hover:bg-[#EFECE6] cursor-pointer"
            >
              {showAllMetrics ? 'Hide Detailed Metrics' : 'View All 17 Store Metrics'}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showAllMetrics ? 'rotate-180' : ''}`}
              />
            </button>
            <AnimatePresence>
              {showAllMetrics ? (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6"
                >
                  {detailedKpis.map((k) => (
                    <div
                      key={k.label}
                      className="rounded-xl border border-[#E2DFD7] bg-white p-3.5"
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#646C68]">
                        {k.label}
                      </p>
                      <p className={`mt-1.5 font-mono text-base font-extrabold ${k.accent}`}>
                        {k.val}
                      </p>
                    </div>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Simple Tab Switcher + Filters */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2DFD7] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-[#EFECE6] p-1">
            {[
              { id: 'revenue', label: 'Revenue & Top Products' },
              { id: 'breakdown', label: 'Categories, Brands & Buyers' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as 'revenue' | 'breakdown')}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-[#142E24] text-white'
                    : 'text-[#646C68] hover:text-[#111815]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1">
            {(['daily', 'weekly', 'monthly', 'quarterly', 'yearly'] as const).map((g) => (
              <motion.button
                whileTap={{ scale: 0.94 }}
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold capitalize cursor-pointer ${
                  granularity === g
                    ? 'bg-[#D95D39] text-white'
                    : 'bg-[#F7F6F2] text-[#111815]'
                }`}
              >
                {g}
              </motion.button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-9 rounded-xl border border-[#D4D0C7] px-3"
          />
          <span className="text-[#646C68]">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-9 rounded-xl border border-[#D4D0C7] px-3"
          />
        </div>
      </div>

      {activeTab === 'revenue' ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6 lg:col-span-2">
            <h2 className="text-sm font-extrabold text-[#111815]">
              Revenue &amp; Estimated Profit ({granularity.toUpperCase()})
            </h2>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                <AreaChart data={seriesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="revenueInr"
                    name="Revenue (₹)"
                    stroke="#142E24"
                    fill="#142E24"
                    fillOpacity={0.15}
                  />
                  <Area
                    type="monotone"
                    dataKey="profitInr"
                    name="Est. Profit (₹)"
                    stroke="#D95D39"
                    fill="#D95D39"
                    fillOpacity={0.2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6">
            <h2 className="text-sm font-extrabold text-[#111815]">Top Products</h2>
            <div className="mt-4 divide-y divide-[#EFECE6] text-xs">
              {(revenue?.productRevenue ?? []).slice(0, 6).map((p) => (
                <div key={p.productId} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold text-[#111815]">{p.productName}</p>
                    <p className="text-[#646C68]">{p.unitsSold} units sold</p>
                  </div>
                  <span className="font-mono font-bold text-[#142E24]">
                    {formatInr(p.revenuePaise)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6">
              <h2 className="text-sm font-extrabold text-[#111815]">Category Revenue (₹)</h2>
              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <BarChart data={categoryData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="revenueInr" name="Revenue (₹)" fill="#142E24" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6">
              <h2 className="text-sm font-extrabold text-[#111815]">Brand Revenue (₹)</h2>
              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <BarChart data={brandData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="revenueInr" name="Revenue (₹)" fill="#D95D39" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6">
              <h2 className="text-sm font-extrabold text-[#111815]">Payment Mix</h2>
              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={200}>
                  <PieChart>
                    <Pie data={paymentData} dataKey="value" nameKey="name" outerRadius={75} label>
                      {paymentData.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]!} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#111815]">Top Repeat Customers</h2>
              <span className="rounded-full bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#142E24]">
                Repeat Buyers: {revenue?.customerAnalysis.repeatCustomersCount ?? 0}
              </span>
            </div>
            <div className="mt-4 divide-y divide-[#EFECE6] text-xs">
              {(revenue?.customerAnalysis.topCustomers ?? []).map((c) => (
                <div key={c.userId} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold text-[#111815]">{c.name}</p>
                    <p className="text-[#646C68]">{c.email} · {c.ordersCount} order(s)</p>
                  </div>
                  <span className="font-mono font-bold text-[#142E24]">
                    {formatInr(c.totalSpentPaise)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
