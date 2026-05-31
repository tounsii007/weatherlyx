'use client';

import { MotionDiv, Skeleton } from '@weatherlyx/ui';
import { useReducedMotion } from 'framer-motion';

/**
 * HomeSkeleton — matches the new HomeDashboard layout exactly:
 *   - header row (logo + search)
 *   - hero card
 *   - 6-tile bento (responsive to sm:)
 *   - hourly chart strip
 *   - daily forecast block
 *
 * The shapes mirror real components so the hydration moment doesn't pop. Each
 * block fades up in a soft top-to-bottom stagger so the loading state arrives
 * with the same cadence as the real dashboard; the Skeleton blocks themselves
 * carry the travelling shimmer. Collapses to a plain static layout under
 * prefers-reduced-motion.
 */
export function HomeSkeleton() {
  const reduce = useReducedMotion() ?? false;

  // Per-block reveal — absent props (not `undefined`) when reduced, as required
  // under exactOptionalPropertyTypes. `i` drives a small downward stagger.
  const reveal = (i: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.4, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <div className="space-y-6">
      <MotionDiv {...reveal(0)} className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-32 rounded-pill" />
        <Skeleton className="h-9 w-28 rounded-pill" />
      </MotionDiv>
      <MotionDiv {...reveal(1)}>
        <Skeleton className="h-56 w-full rounded-3xl" />
      </MotionDiv>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <MotionDiv key={i} {...reveal(2 + i * 0.5)}>
            <Skeleton className="h-24 rounded-2xl" />
          </MotionDiv>
        ))}
      </div>
      <MotionDiv {...reveal(5)}>
        <Skeleton className="h-36 w-full rounded-2xl" />
      </MotionDiv>
      <MotionDiv {...reveal(6)}>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </MotionDiv>
    </div>
  );
}
