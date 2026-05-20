import { Skeleton } from '@weatherlyx/ui';

/**
 * HomeSkeleton — matches the new HomeDashboard layout exactly:
 *   - header row (logo + search)
 *   - hero card
 *   - 6-tile bento (responsive to sm:)
 *   - hourly chart strip
 *   - daily forecast block
 *
 * The shapes mirror real components so the hydration moment doesn't pop.
 */
export function HomeSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-32 rounded-pill" />
        <Skeleton className="h-9 w-28 rounded-pill" />
      </div>
      <Skeleton className="h-56 w-full rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-80 w-full rounded-2xl" />
    </div>
  );
}
