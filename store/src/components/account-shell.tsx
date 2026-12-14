'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Heart,
  LifeBuoy,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  User,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';

const navLinks = [
  { href: '/account', label: 'Profile & Security', icon: User },
  { href: '/account/orders', label: 'Orders', icon: Package },
  { href: '/account/addresses', label: 'Saved Addresses', icon: MapPin },
  { href: '/account/wishlist', label: 'Wishlist', icon: Heart },
  { href: '/account/returns', label: 'Returns', icon: RotateCcw },
  { href: '/account/refunds', label: 'Refunds', icon: RefreshCw },
  { href: '/account/notifications', label: 'Notifications', icon: Bell },
  { href: '/account/support', label: 'Support Tickets', icon: LifeBuoy },
];

export function AccountShell({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useCommerceStore((s) => s.user);
  const clearSession = useCommerceStore((s) => s.clearSession);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-[#646C68]">
        Loading account...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#E2DFD7] bg-white p-10">
          <h1 className="text-xl font-extrabold text-[#111815]">
            Sign in to view your account
          </h1>
          <Link
            href="/account/login"
            className="mt-5 inline-block rounded-full bg-[#142E24] px-7 py-3 text-xs font-bold text-white"
          >
            Go to Sign In
          </Link>
        </div>
      </div>
    );
  }

  async function handleLogout() {
    await queryClient.cancelQueries();
    queryClient.clear();
    clearSession();
    await api.post('/auth/logout?portal=store').catch(() => {});
    router.push('/');
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-[250px_1fr]">
        <aside className="h-fit rounded-2xl border border-[#E2DFD7] bg-white p-4">
          <div className="border-b border-[#EFECE6] px-2 pb-4">
            <p className="text-sm font-extrabold text-[#111815]">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-xs text-[#646C68]">{user.email}</p>
          </div>
          <nav className="mt-3 space-y-1">
            {navLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                    active
                      ? 'bg-[#142E24] text-white'
                      : 'text-[#111815] hover:bg-[#EFECE6]'
                  }`}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </nav>
        </aside>

        <div className="space-y-6">
          <h1 className="font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
            {title}
          </h1>
          {children}
        </div>
      </div>
    </div>
  );
}
