import Link from 'next/link';
import { SmLogo } from '@sm-sports/ui';

const ADMIN_PORTAL_URL = (
  process.env.NEXT_PUBLIC_ADMIN_URL?.trim() || 'http://localhost:3001'
).replace(/\/$/, '');

export function SiteFooter() {
  return (
    <footer className="border-t border-[#E2DFD7] bg-[#111815] text-[#EFECE6]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <SmLogo variant="dark" subtitle="Pro Athletics" size="lg" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#A7ADA9]">
              Engineered athletic hardware, match-grade cricket willow, carbon-plated distance footwear, and technical mountain gear — delivered across India with GST invoicing and verified warranty coverage.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 text-xs text-[#A7ADA9]">
              <span className="rounded-full border border-white/15 px-3 py-1">
                Razorpay Secured
              </span>
              <span className="rounded-full border border-white/15 px-3 py-1">
                UPI · Cards · NetBanking
              </span>
              <span className="rounded-full border border-white/15 px-3 py-1">
                14-Day Returns
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#FF9F7A]">
              Categories
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#C7CBC8]">
              <li><Link href="/category/cricket" className="hover:text-white">Cricket</Link></li>
              <li><Link href="/category/running" className="hover:text-white">Running</Link></li>
              <li><Link href="/category/football" className="hover:text-white">Football</Link></li>
              <li><Link href="/category/badminton" className="hover:text-white">Badminton</Link></li>
              <li><Link href="/category/outdoor" className="hover:text-white">Outdoor &amp; Packs</Link></li>
              <li><Link href="/category/gym" className="hover:text-white">Gym &amp; Strength</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#FF9F7A]">
              Customer Care
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#C7CBC8]">
              <li><Link href="/account" className="hover:text-white">My Account</Link></li>
              <li><Link href="/account/orders" className="hover:text-white">Track Orders</Link></li>
              <li><Link href="/account/returns" className="hover:text-white">Returns &amp; Refunds</Link></li>
              <li><Link href="/compare" className="hover:text-white">Compare Gear</Link></li>
              <li><Link href="/journal" className="hover:text-white">Training Journal</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#FF9F7A]">
              Headquarters
            </h3>
            <div className="mt-4 space-y-2 text-sm text-[#C7CBC8]">
              <p>Plot 42, Sports Complex Estate</p>
              <p>Lower Parel, Mumbai 400013</p>
              <p className="font-mono text-xs text-white">+91 22 4890 2211</p>
              <p className="text-xs text-[#A7ADA9]">support@smsports.in</p>
              <p className="pt-2 font-mono text-[11px] text-[#8A918D]">
                GSTIN: 27AABCS1429B1Z5
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#8A918D] sm:flex-row">
          <p>© {new Date().getFullYear()} SM Sports Retail Pvt. Ltd. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <p>All prices inclusive of applicable Indian GST.</p>
            <a
              href={ADMIN_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 font-semibold text-[#EFECE6] transition-colors hover:border-[#D95D39] hover:text-white"
            >
              Admin Portal ↗
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
