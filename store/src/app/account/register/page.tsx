'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { motion } from 'motion/react';
import { MotionPage } from '@sm-sports/ui';
import { registerSchema, type RegisterInput } from '@sm-sports/validation';
import { api } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';

function RegisterForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const nextPath = sp.get('next') ?? '/account';
  const setSession = useCommerceStore((s) => s.setSession);
  const guestSessionId = useCommerceStore((s) => s.guestSessionId);
  const [error, setError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  async function onSubmit(values: RegisterInput) {
    setError('');
    try {
      const { data } = await api.post('/auth/register', { ...values, guestSessionId });
      setSession({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
      router.push(nextPath);
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? 'Could not create account',
      );
    }
  }

  return (
    <MotionPage className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-3xl border border-[#E2DFD7] bg-white p-8 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
          Join SM Sports
        </p>
        <h1 className="mt-1 font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
          Create Athlete Account
        </h1>

        {error ? (
          <p className="mt-4 rounded-xl bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
            {error}
          </p>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <input
                {...register('firstName')}
                placeholder="First Name"
                className="h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
              />
              {errors.firstName ? (
                <p className="mt-1 text-[11px] text-red-600">{errors.firstName.message}</p>
              ) : null}
            </div>
            <div>
              <input
                {...register('lastName')}
                placeholder="Last Name"
                className="h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
              />
              {errors.lastName ? (
                <p className="mt-1 text-[11px] text-red-600">{errors.lastName.message}</p>
              ) : null}
            </div>
          </div>

          <div>
            <input
              type="email"
              {...register('email')}
              placeholder="Email Address"
              className="h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
            />
            {errors.email ? (
              <p className="mt-1 text-[11px] text-red-600">{errors.email.message}</p>
            ) : null}
          </div>

          <div>
            <input
              {...register('phone')}
              placeholder="10-digit Mobile (optional)"
              className="h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
            />
            {errors.phone ? (
              <p className="mt-1 text-[11px] text-red-600">{errors.phone.message}</p>
            ) : null}
          </div>

          <div>
            <input
              type="password"
              {...register('password')}
              placeholder="Password (8+ chars, uppercase & number)"
              className="h-11 w-full rounded-xl border border-[#D4D0C7] px-3.5 text-sm"
            />
            {errors.password ? (
              <p className="mt-1 text-[11px] text-red-600">{errors.password.message}</p>
            ) : null}
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="submit"
            disabled={isSubmitting}
            className="h-11 w-full rounded-full bg-[#E85D2A] text-sm font-bold text-white hover:bg-[#C94A1C] cursor-pointer"
          >
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </motion.button>
        </form>

        <p className="mt-6 text-center text-xs text-[#646C68]">
          Already registered?{' '}
          <Link href="/account/login" className="font-bold text-[#142E24] underline">
            Sign in
          </Link>
        </p>
      </div>
    </MotionPage>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
