import type * as React from 'react';
import { cn } from '../lib/utils';
import { StatusDot } from './status-badge';

interface TabCountProps extends Omit<React.ComponentProps<'span'>, 'children'> {
  /** The number of things behind the tab. Leave it out to show only the warning marker. */
  count?: number;
  /** `warning` adds a marker that something behind the tab needs attention. */
  tone?: 'neutral' | 'warning';
  /** What the marker says to screen readers. Default "Needs attention". */
  toneLabel?: string;
}

/**
 * The count next to a tab label, for `TabNavLink` and `TabsTrigger` alike. It stays quiet (a
 * plain muted number in a small chip) so that the label leads; a problem behind the tab gets
 * the warning marker, never a coloured number.
 */
function TabCount({
  count,
  tone = 'neutral',
  toneLabel = 'Needs attention',
  className,
  ...props
}: TabCountProps) {
  return (
    <span
      data-slot="tab-count"
      className={cn('inline-flex items-center gap-1', className)}
      {...props}
    >
      {count === undefined ? null : (
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-muted px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
          {count}
        </span>
      )}
      {tone === 'warning' ? (
        <span className="inline-flex">
          <StatusDot tone="warning" />
          <span className="sr-only">{toneLabel}</span>
        </span>
      ) : null}
    </span>
  );
}

export { TabCount };
export type { TabCountProps };
