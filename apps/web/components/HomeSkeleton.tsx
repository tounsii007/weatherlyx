import { Skeleton } from '@weatherlyx/ui';

export function HomeSkeleton() {
  return (
    <div className="space-y-5 pt-12">
      <Skeleton className="h-44 w-full" />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-16 shrink-0" />
        ))}
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}
