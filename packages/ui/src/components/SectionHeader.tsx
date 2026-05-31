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
      {/* A slim weather-accent rule anchors the heading block and ties section
          titles into the live palette (token-driven gradient, no hex). */}
      <div className="flex min-w-0 items-stretch gap-3">
        <span
          aria-hidden
          className="mt-0.5 w-0.5 shrink-0 rounded-pill bg-gradient-to-b from-weather/80 via-weather/40 to-transparent"
        />
        <div className="min-w-0">
          {eyebrow && (
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-weather/90">
              {eyebrow}
            </div>
          )}
          <h2 className="font-display text-fluid-lg font-semibold tracking-tight-x text-fg">
            {title}
          </h2>
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}
