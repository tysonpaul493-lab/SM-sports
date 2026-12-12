'use client';

import { motion } from 'motion/react';
import { cn } from '../utils';

export interface SmLogoProps {
  subtitle?: string;
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** Shared SM Sports alpine-crest brand mark used across Storefront and Admin. */
export function SmLogo({
  subtitle,
  variant = 'light',
  size = 'md',
  className,
}: SmLogoProps) {
  const iconSizes = {
    sm: 'h-8 w-8 rounded-lg',
    md: 'h-9 w-9 rounded-xl',
    lg: 'h-11 w-11 rounded-xl',
  };

  return (
    <div className={cn('group flex shrink-0 items-center gap-2.5', className)}>
      <motion.div
        whileHover={{ rotate: -5, scale: 1.07 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 420, damping: 20 }}
        className={cn(
          'relative shrink-0 overflow-hidden border border-[#264D3E]/45 bg-[#142E24] shadow-sm transition-shadow group-hover:shadow-md',
          iconSizes[size],
        )}
      >
        <img
          src="/images/sm-logo.png"
          alt="SM Sports Crest"
          className="h-full w-full object-cover"
        />
      </motion.div>
      <div className="leading-none">
        <span
          className={cn(
            'block font-[var(--font-display)] text-base font-extrabold tracking-tight',
            variant === 'dark' ? 'text-[#F7F6F2]' : 'text-[#111815]',
          )}
        >
          SM SPORTS
        </span>
        {subtitle ? (
          <span
            className={cn(
              'mt-0.5 block text-[10px] font-bold uppercase tracking-[0.2em]',
              variant === 'dark' ? 'text-[#F28C6B]' : 'text-[#D95D39]',
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </div>
    </div>
  );
}
