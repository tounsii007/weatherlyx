'use client';

import { cn } from '../cn';

export interface SectionHeaderProps {
  title: string;
  /** Optional tiny eyebrow above the title — uppercase tracked */
  eyebrow?: string;
  /** Right-aligned content (e.g. "See all" link or filter) */
  action?: React.ReactNode;
  className?: string;
}

/**
 * SectionHeader — unifies the title/action row used between each card group
 * in the home + city dashboards.  The eyebrow is rendered as the tracked
 * label that used to be the title (e.g. "HOURLY"), and the title becomes
 * a readable display-font heading.
 */
export function SectionHeader({ title, eyebrow, action, className }: SectionHeaderProps) {
  return (
    <div className={cn('mb-3 flex items-end justify-between gap-3', className)}>
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-fg">
            {eyebrow}
          </div>
        )}
        <h2 className="font-display text-fluid-lg font-semibold tracking-tight-x text-fg">
          {title}
        </h2>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}
