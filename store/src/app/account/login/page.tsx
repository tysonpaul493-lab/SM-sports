'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'motion/react';
import { MotionPage } from '@sm-sports/ui';
import { loginSchema, type LoginInput } from '@sm-sports/validation';
import { api } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';

function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const nextPath = sp.get('next') ?? '/account';
  const setSession = useCommerceStore((s) => s.setSession);
  const guestSessionId = useCommerceStore((s) => s.guestSessionId);
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginInput) {
    setError('');
    try {
      const { data } = await api.post('/auth/login', {
        ...values,
        guestSessionId,
      });
      setSession({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
      router.push(nextPath);
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? 'Invalid email or password',
      );
    }
  }

  return (
    <MotionPage className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-8 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
          Athlete Account
        </p>
        <h1 className="mt-1 font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
          Sign In to SM Sports
        </h1>

        {error ? (
          <p className="mt-4 rounded-xl bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
            {error}
          </p>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-bold uppercase text-[#454D49]">Email</label>
            <input
              type="email"
              {...register('email')}
              placeholder="you@example.com"
              className="mt-1 h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
            ) : null}
          </div>

          <div>
            <div className="flex justify-between">
              <label className="text-xs font-bold uppercase text-[#454D49]">Password</label>
              <Link
                href="/account/forgot-password"
                className="text-xs font-semibold text-[#E85D2A]"
              >
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              {...register('password')}
              placeholder="••••••••"
              className="mt-1 h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
            />
            {errors.password ? (
              <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
            ) : null}
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="submit"
            disabled={isSubmitting}
            className="h-11 w-full rounded-full bg-[#142E24] text-sm font-bold text-white hover:bg-[#E85D2A] cursor-pointer"
          >
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </motion.button>

          <button
            type="button"
            onClick={() => {
              setValue('email', 'arjun.mehta@example.com');
              setValue('password', 'Customer@12345');
            }}
            className="h-10 w-full rounded-full border border-[#D4D0C7] bg-[#F7F6F2] text-xs font-bold text-[#142E24] transition hover:bg-[#EFECE6] cursor-pointer"
          >
            Fill Demo Customer (arjun.mehta@example.com)
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#646C68]">
          New to SM Sports?{' '}
          <Link href="/account/register" className="font-bold text-[#142E24] underline">
            Create an account
          </Link>
        </p>
      </div>
    </MotionPage>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
