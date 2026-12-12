'use client';

import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';

export function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus('loading');
    try {
      await api.post('/notifications/newsletter', { email: email.trim() });
      setStatus('done');
      setMessage('Subscribed! Watch your inbox for member-only drop access.');
      setEmail('');
    } catch {
      setStatus('error');
      setMessage('Please enter a valid email address.');
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex max-w-md flex-col gap-3 sm:flex-row">
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Enter your email address"
        className="h-12 flex-1 rounded-full border border-white/25 bg-white/10 px-5 text-sm text-white placeholder:text-white/60 focus:border-[#E85D2A] focus:outline-none"
      />
      <motion.button
        type="submit"
        whileHover={{ scale: 1.04, y: -1 }}
        whileTap={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
        disabled={status === 'loading'}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#E85D2A] px-7 text-sm font-bold text-white transition-colors hover:bg-[#C94A1C] disabled:opacity-60 cursor-pointer"
      >
        {status === 'done' ? (
          <>
            <CheckCircle2 className="h-4 w-4" /> Joined
          </>
        ) : (
          <>
            Subscribe <ArrowRight className="h-4 w-4" />
          </>
        )}
      </motion.button>
      {message ? (
        <p
          className={`text-xs sm:hidden ${
            status === 'error' ? 'text-red-300' : 'text-emerald-300'
          }`}
        >
          {message}
        </p>
      ) : null}
    </form>
  );
}
