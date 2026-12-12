'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { api } from '@/lib/api';

function ResetForm() {
  const sp = useSearchParams();
  const token = sp.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/auth/reset-password', { token, password });
      setOk(true);
      setMsg('Password updated! You can now sign in.');
    } catch {
      setMsg('Invalid or expired reset token.');
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-8">
        <h1 className="text-xl font-extrabold text-[#111815]">Set New Password</h1>
        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="New strong password"
            className="h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
          />
          <button
            type="submit"
            className="h-11 w-full rounded-full bg-[#E85D2A] text-sm font-bold text-white cursor-pointer"
          >
            Update Password
          </button>
        </form>
        {msg ? <p className="mt-4 text-xs font-semibold text-[#142E24]">{msg}</p> : null}
        {ok ? (
          <Link href="/account/login" className="mt-3 inline-block text-xs font-bold underline">
            Sign In Now
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading...</div>}>
      <ResetForm />
    </Suspense>
  );
}
