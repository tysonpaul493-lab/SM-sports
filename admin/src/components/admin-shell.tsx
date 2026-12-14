'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Boxes,
  ExternalLink,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Megaphone,
  PackageCheck,
  Settings,
  ShoppingBag,
  Tag,
  Users,
  ChevronDown,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { PERMISSION_SLUGS } from '@sm-sports/shared';
import { MotionPage, SmLogo } from '@sm-sports/ui';
import { adminApi, refreshAdminSession } from '@/lib/admin-api';
import { getOptionalStorefrontUrl } from '@/lib/env';
import { useAdminAuthStore } from '@/store/admin-auth.store';

const primaryNav: Array<{ href: string; label: string; icon: typeof LayoutDashboard; permissions: string[] }> = [
  { href: '/', label: 'Overview', icon: LayoutDashboard, permissions: [PERMISSION_SLUGS.ANALYTICS_READ] },
  { href: '/products', label: 'Products', icon: ShoppingBag, permissions: [PERMISSION_SLUGS.PRODUCTS_READ] },
  { href: '/orders', label: 'Orders', icon: PackageCheck, permissions: [PERMISSION_SLUGS.ORDERS_READ] },
  { href: '/inventory', label: 'Inventory', icon: Boxes, permissions: [PERMISSION_SLUGS.INVENTORY_READ] },
  { href: '/reports', label: 'Reports', icon: FileSpreadsheet, permissions: [PERMISSION_SLUGS.REPORTS_EXPORT] },
];

const secondaryNav: Array<{ href: string; label: string; icon: typeof LayoutDashboard; permissions: string[] }> = [
  {
    href: '/categories',
    label: 'Categories & Brands',
    icon: FolderTree,
    permissions: [PERMISSION_SLUGS.CATEGORIES_WRITE, PERMISSION_SLUGS.BRANDS_WRITE],
  },
  {
    href: '/customers',
    label: 'Customers & Support',
    icon: Users,
    permissions: [PERMISSION_SLUGS.CUSTOMERS_READ],
  },
  {
    href: '/coupons',
    label: 'Coupons & Offers',
    icon: Tag,
    permissions: [PERMISSION_SLUGS.COUPONS_WRITE],
  },
  {
    href: '/marketing',
    label: 'Banners & Reviews',
    icon: Megaphone,
    permissions: [
      PERMISSION_SLUGS.MARKETING_WRITE,
      PERMISSION_SLUGS.REVIEWS_MODERATE,
      PERMISSION_SLUGS.SUPPORT_WRITE,
    ],
  },
  {
    href: '/settings',
    label: 'Settings & RBAC',
    icon: Settings,
    permissions: [
      PERMISSION_SLUGS.SETTINGS_WRITE,
      PERMISSION_SLUGS.ROLES_MANAGE,
      PERMISSION_SLUGS.AUDIT_READ,
    ],
  },
];

const allNavItems = [...primaryNav, ...secondaryNav];
const STOREFRONT_URL = getOptionalStorefrontUrl();

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const user = useAdminAuthStore((s) => s.user);
  const accessToken = useAdminAuthStore((s) => s.accessToken);
  const hasPermission = useAdminAuthStore((s) => s.hasPermission);
  const clearSession = useAdminAuthStore((s) => s.clearSession);
  const visiblePrimaryNav = primaryNav.filter((item) =>
    item.permissions.some((p) => hasPermission(p)),
  );
  const visibleSecondaryNav = secondaryNav.filter((item) =>
    item.permissions.some((p) => hasPermission(p)),
  );
  const visibleAllNavItems = [...visiblePrimaryNav, ...visibleSecondaryNav];
  const [hydrated, setHydrated] = useState(false);
  const [sessionRetryFailed, setSessionRetryFailed] = useState(false);
  const isSecondaryActive = visibleSecondaryNav.some((item) => pathname.startsWith(item.href));
  const [showMoreNav, setShowMoreNav] = useState(isSecondaryActive);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!accessToken) {
      let active = true;
      void refreshAdminSession().then((tok) => {
        if (active && !tok && useAdminAuthStore.getState().user) {
          setSessionRetryFailed(true);
        }
      });
      return () => {
        active = false;
      };
    }
    setSessionRetryFailed(false);
  }, [hydrated, user, accessToken, router]);

  if (!hydrated || !user || !accessToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F7F6F2] px-4 text-center text-sm font-semibold text-[#646C68]">
        {sessionRetryFailed ? (
          <>
            <p className="text-[#111815]">Could not verify your admin session with the API.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSessionRetryFailed(false);
                  void refreshAdminSession().then((tok) => {
                    if (!tok && useAdminAuthStore.getState().user) setSessionRetryFailed(true);
                  });
                }}
                className="rounded-full bg-[#142E24] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Retry Session
              </button>
              <button
                type="button"
                onClick={() => {
                  clearSession();
                  router.replace('/login');
                }}
                className="rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold text-[#111815] cursor-pointer"
              >
                Go to Sign In
              </button>
            </div>
          </>
        ) : (
          'Verifying admin session...'
        )}
      </div>
    );
  }

  async function handleLogout() {
    await qc.cancelQueries();
    qc.clear();
    clearSession();
    await adminApi.post('/auth/logout?portal=admin').catch(() => {});
    router.replace('/login');
  }

  return (
    <div className="flex min-h-screen bg-[#F7F6F2]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E2DFD7] bg-[#111815] text-white lg:flex">
        <div className="border-b border-white/10 px-5 py-5">
          <SmLogo variant="dark" subtitle="Admin Console" />
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#8A918D]">
            Daily Operations
          </p>
          {visiblePrimaryNav.map((item) => {
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-colors ${
                  active
                    ? 'text-white'
                    : 'text-[#C7CBC8] hover:bg-white/10 hover:text-white'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="admin-nav-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#D95D39]"
                  />
                ) : null}
                <item.icon className="relative z-10 h-4 w-4 shrink-0" />
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}

          {visibleSecondaryNav.length > 0 ? (
            <div className="pt-4">
              <button
                type="button"
                onClick={() => setShowMoreNav(!showMoreNav)}
                className="flex w-full items-center justify-between px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#8A918D] hover:text-white cursor-pointer"
              >
                Store Setup &amp; Tools
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showMoreNav ? 'rotate-180' : ''}`}
                />
              </button>
              <AnimatePresence initial={false}>
                {showMoreNav ? (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="mt-1 space-y-1 overflow-hidden"
                  >
                    {visibleSecondaryNav.map((item) => {
                      const active = pathname.startsWith(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`relative flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'text-white'
                              : 'text-[#A7ADA9] hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {active ? (
                            <motion.span
                              layoutId="admin-nav-active"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-xl bg-[#D95D39]"
                            />
                          ) : null}
                          <item.icon className="relative z-10 h-4 w-4 shrink-0" />
                          <span className="relative z-10">{item.label}</span>
                        </Link>
                      );
                    })}
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ) : null}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 rounded-xl bg-white/5 p-3">
            <p className="text-xs font-bold text-white">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-[11px] text-[#A7ADA9]">{user.email}</p>
            <span className="mt-1.5 inline-block rounded-full bg-[#142E24] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#FF9F7A]">
              {user.role}
            </span>
          </div>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 py-2 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </motion.button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            <h1 className="font-[var(--font-display)] text-xl font-extrabold text-[#111815]">
              {title}
            </h1>
            {subtitle ? <p className="text-xs text-[#646C68]">{subtitle}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {actions}
            {STOREFRONT_URL ? (
              <a
                href={STOREFRONT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4D0C7] bg-[#F7F6F2] px-3.5 py-2 text-xs font-bold text-[#142E24] transition-colors hover:border-[#142E24] hover:bg-[#EFECE6]"
              >
                View Live Store <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : null}
            <div className="flex items-center gap-2 lg:hidden">
              <div className="flex items-center gap-2 rounded-full bg-[#EFECE6] px-3 py-1.5 text-xs font-bold text-[#142E24]">
                <BarChart3 className="h-3.5 w-3.5" /> {user.role}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Mobile Sign Out"
                className="inline-flex items-center gap-1 rounded-full border border-[#D4D0C7] bg-white px-3 py-1.5 text-xs font-bold text-[#111815] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Horizontal Nav */}
        <div className="flex gap-2 overflow-x-auto border-b border-[#E2DFD7] bg-white px-4 py-2 lg:hidden">
          {visibleAllNavItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
                pathname === item.href ? 'bg-[#142E24] text-white' : 'bg-[#EFECE6] text-[#111815]'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <main className="min-w-0 flex-1 overflow-x-clip p-4 sm:p-6">
          <MotionPage key={pathname}>{children}</MotionPage>
        </main>
      </div>
    </div>
  );
}
