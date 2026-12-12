'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion } from 'motion/react';
import { cn } from '../utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#142E24] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        primary:
          'btn-sheen bg-[#D95D39] text-white hover:bg-[#B84727] shadow-sm hover:shadow-md',
        pine:
          'btn-sheen bg-[#142E24] text-white hover:bg-[#1E4335] shadow-sm hover:shadow-md',
        ivory:
          'btn-sheen bg-[#F7F6F2] text-[#142E24] hover:bg-white shadow-sm hover:shadow-md',
        secondary: 'btn-sheen bg-[#EFECE6] text-[#142E24] hover:bg-[#E2DFD7]',
        outline:
          'border border-[#D4D0C7] bg-white text-[#111815] hover:bg-[#F7F6F2] hover:border-[#142E24]',
        ghost: 'text-[#111815] hover:bg-[#EFECE6]',
        destructive: 'bg-red-600 text-white hover:bg-red-700',
      },
      size: {
        sm: 'h-9 px-4 text-xs',
        md: 'h-11 px-6 text-sm',
        lg: 'h-12 px-8 text-base',
        icon: 'h-10 w-10 rounded-full p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const MotionSlot = motion.create(Slot);

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    if (asChild) {
      return (
        <MotionSlot
          ref={ref}
          whileHover={{ scale: 1.025, y: -1 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 460, damping: 24 }}
          className={cn(buttonVariants({ variant, size, className }))}
          {...(props as Record<string, unknown>)}
        />
      );
    }

    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: 1.025, y: -1 }}
        whileTap={{ scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
        className={cn(buttonVariants({ variant, size, className }))}
        {...(props as Record<string, unknown>)}
      />
    );
  },
);
Button.displayName = 'Button';
