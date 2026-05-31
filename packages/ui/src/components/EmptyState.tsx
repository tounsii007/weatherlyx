'use client';

import { useReducedMotion } from 'framer-motion';

import { cn } from '../cn';
import { MotionDiv } from '../motion';

import { Surface } from './Surface';

/** Spring used for the icon-halo pop (Aurora Deep motion language). */
const haloSpring = { type: 'spring', stiffness: 360, damping: 18, mass: 0.6 } as const;

export interface EmptyStateProps {
  /** Icon rendered in the rounded glyph at the top */
  icon: React.ReactNode;
  title: string;
  description?: string;
  /** Optional CTA — typically a `<Button>` */
  action?: React.ReactNode;
  /** Tone of the icon halo */
  tone?: 'weather' | 'info' | 'success' | 'warning' | 'danger';
  className?: string;
}

/**
 * EmptyState — unified empty/zero-data card.
 *
 * Used by Compare (no favourites yet), Search (no results), AI Summary
 * (waiting for first generation), and any future feature that needs a
 * "nothing here, do something" message.
 *
 * Composes the Surface primitive with a centred glyph and copy block.
 * Animates in with a quick fade + scale so the empty state doesn't feel
 * like a blank screen the user has to mentally parse.
 */
export function EmptyState({
  icon, title, description, action, tone = 'weather', className,
}: EmptyStateProps) {
  const reduce = useReducedMotion() ?? false;
  const haloTone =
    tone === 'info' ? 'bg-info/15 text-info'
      : tone === 'success' ? 'bg-success/15 text-success'
      : tone === 'warning' ? 'bg-warning/15 text-warning'
      : tone === 'danger'  ? 'bg-danger/15 text-danger'
      : 'bg-weather/15 text-weather';

  return (
    <MotionDiv
      initial={reduce ? false : { opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      <Surface tier="2" radius="2xl" className="px-6 py-12 text-center">
        <MotionDiv
          initial={reduce ? false : { opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={reduce ? { duration: 0 } : { ...haloSpring, delay: 0.12 }}
          className={cn('mx-auto grid h-14 w-14 place-items-center rounded-full', haloTone)}
        >
          {icon}
        </MotionDiv>
        <h2 className="mt-4 font-display text-fluid-xl font-semibold tracking-tight-x">
          {title}
        </h2>
        {description && (
          <p className="mx-auto mt-2 max-w-sm text-fluid-sm text-muted-fg">
            {description}
          </p>
        )}
        {action && <div className="mt-6 flex justify-center">{action}</div>}
      </Surface>
    </MotionDiv>
  );
}
