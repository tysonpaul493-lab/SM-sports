'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { MotionPage } from '@sm-sports/ui';
import { adminApi } from '@/lib/admin-api';
import { useAdminAuthStore } from '@/store/admin-auth.store';

export default function AdminLoginPage() {
  const router = useRouter();
  const setSession = useAdminAuthStore((s) => s.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needs2Fa, setNeeds2Fa] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await adminApi.post('/auth/admin/login', {
        email,
        password,
        totpCode: needs2Fa ? totpCode : undefined,
      });

      if (data.requiresTwoFactor) {
        setNeeds2Fa(true);
        setLoading(false);
        return;
      }

      setSession({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
      router.replace('/');
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? 'Admin authentication failed',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#111815] px-4">
      <MotionPage className="w-full max-w-md rounded-3xl border border-white/10 bg-white p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <motion.div
            whileHover={{ rotate: -5, scale: 1.07 }}
            transition={{ type: 'spring', stiffness: 420, damping: 20 }}
            className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[#264D3E]/40 bg-[#142E24] shadow-sm"
          >
            <img
              src="/images/sm-logo.png"
              alt="SM Sports Crest"
              className="h-full w-full object-cover"
            />
          </motion.div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#D95D39]">
              Restricted Portal
            </p>
            <h1 className="font-[var(--font-display)] text-xl font-extrabold text-[#111815]">
              SM Sports Admin Sign In
            </h1>
          </div>
        </div>

        {error ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-bold uppercase text-[#454D49]">
              Staff Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="superadmin@smsports.in"
              className="mt-1 h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-bold uppercase text-[#454D49]">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
            />
          </div>

          {needs2Fa ? (
            <div>
              <label className="text-xs font-bold uppercase text-[#E85D2A]">
                2FA Authenticator Code
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="6-digit OTP"
                className="mt-1 h-11 w-full rounded-xl border border-[#E85D2A] px-3.5 font-mono text-sm tracking-widest"
              />
            </div>
          ) : null}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="submit"
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#142E24] text-sm font-bold text-white hover:bg-[#E85D2A] cursor-pointer"
          >
            <Lock className="h-4 w-4" />
            {loading ? 'Authenticating...' : needs2Fa ? 'Verify 2FA & Enter' : 'Sign In'}
          </motion.button>

          <button
            type="button"
            onClick={() => {
              setEmail('superadmin@smsports.in');
              setPassword('Admin@12345');
            }}
            className="h-10 w-full rounded-full border border-[#D4D0C7] bg-[#F7F6F2] text-xs font-bold text-[#142E24] transition hover:bg-[#EFECE6] cursor-pointer"
          >
            Fill Demo Super Admin (superadmin@smsports.in)
          </button>
        </form>
      </MotionPage>
    </div>
  );
}
