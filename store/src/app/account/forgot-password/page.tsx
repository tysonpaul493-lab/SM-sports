'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, extractStoreErrorMessage } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api.post('/auth/forgot-password', { email });
      setDone(true);
    } catch (err: unknown) {
      setErrorMsg(extractStoreErrorMessage(err, 'Could not send reset link.'));
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-8">
        <h1 className="font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
          Reset Password
        </h1>
        {done ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-[#454D49]">
              If an account exists for <strong>{email}</strong>, a reset link has been sent.
            </p>
            <Link href="/account/login" className="inline-block text-xs font-bold text-[#E85D2A]">
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter registered email"
              className="h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
            />
            {errorMsg ? <p className="text-xs text-red-600">{errorMsg}</p> : null}
            <button
              type="submit"
              className="h-11 w-full rounded-full bg-[#142E24] text-sm font-bold text-white cursor-pointer"
            >
              Send Reset Link
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
