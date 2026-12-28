import type * as React from 'react';
import { CHART_HEIGHT_VARIABLE } from '../lib/chart-height';
import { cn } from '../lib/utils';
import { Skeleton } from './skeleton';
import { WidgetFrame, type WidgetFrameProps } from './widget-frame';

interface ChartCardProps extends Omit<WidgetFrameProps, 'loading' | 'footer' | 'children'> {
  loading?: boolean;
  /** Shows `emptyLabel` instead of the chart. */
  empty?: boolean;
  emptyLabel?: React.ReactNode;
  /** Height of the chart area in px; loading and empty keep it, so the card does not jump. */
  height?: number;
  /** The chart. A `TimeSeriesChart` takes the given height, any other should fill it (`h-full`). */
  children?: React.ReactNode;
}

/** A `WidgetFrame` around a chart area with one height for loaded, loading and empty. */
function ChartCard({
  loading = false,
  empty = false,
  emptyLabel = 'No data yet',
  height = 240,
  className,
  children,
  ...props
}: ChartCardProps) {
  return (
    // The chart area has a fixed height, so the card needs no h-full to match its neighbours in a
    // grid row, and h-full in a page column would be the height of the whole page.
    <WidgetFrame aria-busy={loading || undefined} {...props} className={cn('h-auto', className)}>
      <div
        data-slot="chart-card-area"
        style={{ height, [CHART_HEIGHT_VARIABLE]: `${height}px` } as React.CSSProperties}
        className="w-full min-w-0"
      >
        {loading ? (
          <Skeleton className="size-full" />
        ) : empty ? (
          <div className="flex size-full items-center justify-center text-sm text-muted-foreground">
            {emptyLabel}
          </div>
        ) : (
          children
        )}
      </div>
    </WidgetFrame>
  );
}

export { ChartCard };
export type { ChartCardProps };
