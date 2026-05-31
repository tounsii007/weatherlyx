import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type HTMLAttributes } from 'react';

import { cn } from '../cn';

const glass = cva(
  [
    'relative overflow-hidden rounded-2xl',
    'bg-white/[0.06] backdrop-blur-glass shadow-glass',
    // inner tone sheen (top-light → transparent), tinted per `tone`
    'before:pointer-events-none before:absolute before:inset-0 before:rounded-2xl',
    'before:bg-gradient-to-b before:from-white/10 before:to-transparent',
    // luminous 1px rounded rim (top-bright → bottom-dim), token-driven, survives radius
    'after:pointer-events-none after:absolute after:inset-0 after:rounded-2xl after:p-px',
    'after:[background:linear-gradient(160deg,hsl(0_0%_100%/0.22),hsl(0_0%_100%/0.05)_30%,hsl(var(--fg)/0.05))]',
    'after:[-webkit-mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)] after:[-webkit-mask-composite:xor] after:[mask-composite:exclude]',
  ],
  {
    variants: {
      tone: {
        neutral: '',
        warm:    'before:from-amber-200/10 before:to-rose-300/5',
        cool:    'before:from-sky-200/15 before:to-indigo-400/5',
        storm:   'before:from-violet-300/10 before:to-slate-700/0',
      },
      size: {
        sm: 'p-4',
        md: 'p-5',
        lg: 'p-7',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md' },
  },
);

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof glass> {}

export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(
  ({ className, tone, size, children, ...rest }, ref) => (
    <div ref={ref} className={cn(glass({ tone, size }), className)} {...rest}>
      <div className="relative z-10">{children}</div>
    </div>
  ),
);
GlassCard.displayName = 'GlassCard';
