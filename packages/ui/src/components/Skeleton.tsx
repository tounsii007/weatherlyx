import { cn } from '../cn';

export interface SkeletonProps {
  className?: string;
}

/**
 * Skeleton — placeholder block with a moving gradient sweep.
 *
 * The sweep is a wide (200%) horizontal gradient whose `background-position`
 * is animated by the shared `shimmer` keyframes (-200% → 200%), producing a
 * highlight that travels across the block rather than a flat opacity pulse.
 * The base tint sits underneath so the shape stays visible between sweeps.
 *
 * Motion is CSS-only (no framer-motion) so this stays usable in server
 * components; `motion-reduce:` collapses it to a soft static tint for users
 * who prefer reduced motion.
 */
export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden
      className={cn(
        'relative overflow-hidden rounded-xl bg-white/5',
        // Travelling highlight: a wide gradient panned by the shimmer keyframes.
        'bg-[linear-gradient(100deg,transparent_35%,hsl(var(--fg)/0.10)_50%,transparent_65%)]',
        'bg-[length:200%_100%] bg-[position:-200%_0] animate-shimmer',
        // Reduced motion: drop the sweep, keep a calm static tint.
        'motion-reduce:animate-none motion-reduce:bg-none motion-reduce:bg-white/[0.07]',
        className,
      )}
    />
  );
}
