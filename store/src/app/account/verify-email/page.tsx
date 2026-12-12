'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api } from '@/lib/api';

function VerifyContent() {
  const sp = useSearchParams();
  const token = sp.get('token');
  const [status, setStatus] = useState<'verifying' | 'ok' | 'err'>('verifying');

  useEffect(() => {
    if (!token) {
      setStatus('err');
      return;
    }
    api
      .post('/auth/verify-email', { token })
      .then(() => setStatus('ok'))
      .catch(() => setStatus('err'));
  }, [token]);

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-8">
        {status === 'verifying' ? <p className="text-sm">Verifying email...</p> : null}
        {status === 'ok' ? (
          <>
            <h1 className="text-xl font-extrabold text-[#142E24]">Email Verified!</h1>
            <p className="mt-2 text-xs text-[#646C68]">
              Your SM Sports account is now verified.
            </p>
            <Link
              href="/account"
              className="mt-5 inline-block rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white"
            >
              Go to Account
            </Link>
          </>
        ) : null}
        {status === 'err' ? (
          <p className="text-sm font-semibold text-red-600">
            Invalid or expired verification link.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading...</div>}>
      <VerifyContent />
    </Suspense>
  );
}
