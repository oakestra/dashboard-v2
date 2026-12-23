import { lazy, Suspense, useMemo } from 'react';
import type * as React from 'react';

import { formatBytes, formatPercent } from '../lib/format';
import { chartHeightClassName } from '../lib/chart-height';
import { cn } from '../lib/utils';
import { Skeleton } from './skeleton';

// Recharts is about 460 KB. This module belongs to an entry that the shell loads with its first
// page, so the import has to stay dynamic. It is relative, not `@oakestra/ui/chart-primitives`:
// Module Federation loads every shared module at startup that the host imports by name, even
// from a lazy chunk.
const TimeSeriesPlot = lazy(() => import('./time-series-plot'));

export interface TimeSeriesPoint {
  timestamp: Date | number;
  /** `null` (or a value that is not finite) is a known gap: the line breaks there. */
  value: number | null;
}

export interface TimeSeries {
  /** Stable id; the default color follows from it. */
  key: string;
  label: string;
  color?: string;
  data: readonly TimeSeriesPoint[];
}

export type TimeSeriesUnit = 'percent' | 'bytes' | 'number';

const formatters: Record<TimeSeriesUnit, (value: number) => string> = {
  percent: (value) => formatPercent(value, 1),
  bytes: (value) => formatBytes(value, 1),
  number: (value) => value.toLocaleString(),
};

interface TimeSeriesChartBaseProps {
  /** The accessible name and, with `showLabel`, a visible caption. */
  label: string;
  /** Picks tick and tooltip formatting. A function overrides it. */
  unit?: TimeSeriesUnit | ((value: number) => string);
  /**
   * Ends of the value axis, `'auto'` for one that follows the data. By default it follows the
   * data, except that `percent` starts at 0 and spans at least 10%, so noise does not look like
   * load. Values beyond a fixed end still widen it.
   */
  domain?: readonly [number | 'auto', number | 'auto'];
  variant?: 'line' | 'area';
  /** Shown instead of the axes when no series has a value. */
  emptyLabel?: React.ReactNode;
  showLabel?: boolean;
  className?: string;
}

interface SingleSeriesProps {
  /** The samples of one series, in any order. */
  data: readonly TimeSeriesPoint[];
  /** Series color; defaults to the theme's first chart color. */
  color?: string;
  series?: never;
  stacked?: never;
}

interface MultiSeriesProps {
  /** Several series on one time axis, with a legend. They need not be sampled at the same times. */
  series: readonly TimeSeries[];
  /**
   * Draws areas on top of each other, so the upper edge is the sum; `variant` is not used then. A
   * series without a value at a time that another one has counts as 0 there, so give all of them
   * the same timestamps.
   */
  stacked?: boolean;
  data?: never;
  color?: never;
}

type TimeSeriesChartProps = TimeSeriesChartBaseProps & (SingleSeriesProps | MultiSeriesProps);

/** The values of all series at one point in time. */
export type TimeSeriesRow = {
  time: number;
  /** What each series draws here, by its position. `null` breaks the line. */
  values: (number | null)[];
  /** Whether the value was measured at this time, not only drawn through it. */
  measured: boolean[];
};

/**
 * One row per point in time over all series, oldest first. A series without a sample at a time
 * that another one has gets a point on its own line there: Recharts would otherwise take the
 * missing value for a gap. In a stack every missing value is 0 instead, or the sum would be wrong.
 */
export function toRows(
  allSeries: readonly (readonly TimeSeriesPoint[])[],
  stacked = false,
): TimeSeriesRow[] {
  const samples = allSeries.map((data) => {
    const byTime = new Map<number, number | null>();
    for (const { timestamp, value } of data) {
      const time = Number(timestamp);
      if (Number.isFinite(time)) byTime.set(time, Number.isFinite(value) ? value : null);
    }
    return byTime;
  });
  const times = [...new Set(samples.flatMap((byTime) => [...byTime.keys()]))].sort((a, b) => a - b);
  const columns = samples.map((byTime) => {
    if (stacked) return times.map((time) => byTime.get(time) ?? 0);
    const own = times.filter((time) => byTime.has(time));
    let next = 0;
    return times.map((time) => {
      if (byTime.has(time)) {
        next += 1;
        return byTime.get(time) ?? null;
      }
      const before = own[next - 1];
      const after = own[next];
      if (before === undefined || after === undefined) return null;
      const from = byTime.get(before) ?? null;
      const to = byTime.get(after) ?? null;
      if (from === null || to === null) return null;
      return from + ((to - from) * (time - before)) / (after - before);
    });
  });
  return times.map((time, row) => ({
    time,
    values: columns.map((column) => column[row] ?? null),
    measured: samples.map((byTime) => typeof byTime.get(time) === 'number'),
  }));
}

/** The numbers a sighted reader takes from the picture. */
function summarize(
  rows: readonly TimeSeriesRow[],
  index: number,
  format: (value: number) => string,
) {
  const values = rows.flatMap((row) => (row.measured[index] ? [row.values[index]!] : []));
  if (values.length === 0) return 'no data';
  const low = values.reduce((a, b) => Math.min(a, b));
  const high = values.reduce((a, b) => Math.max(a, b));
  return `latest ${format(values.at(-1)!)}, lowest ${format(low)}, highest ${format(high)}`;
}

export function TimeSeriesChart({
  data,
  series,
  stacked = false,
  label: chartLabel,
  unit = 'number',
  domain,
  variant = 'area',
  color = 'var(--chart-1)',
  emptyLabel = 'No data yet',
  showLabel = false,
  className,
}: TimeSeriesChartProps) {
  const format = typeof unit === 'function' ? unit : formatters[unit];
  // Pages with a chart re-render on every poll, but `data` keeps its identity until the samples
  // change, so the rows are memoized on it.
  const rows = useMemo(
    () => toRows(series ? series.map((entry) => entry.data) : [data ?? []], stacked),
    [series, data, stacked],
  );
  const empty = !rows.some((row) => row.measured.includes(true));
  const named = series ?? [{ key: 'data', label: chartLabel }];

  return (
    <figure className={cn('space-y-2', className)} aria-label={chartLabel}>
      {showLabel ? <figcaption className="text-sm font-medium">{chartLabel}</figcaption> : null}
      <ul className="sr-only">
        {named.map(({ key, label }, index) => (
          <li key={key}>
            {named.length > 1 ? <>{label}: </> : null}
            {summarize(rows, index, format)}
          </li>
        ))}
      </ul>
      {empty ? (
        <div
          className={cn(
            chartHeightClassName,
            'flex w-full items-center justify-center text-sm text-muted-foreground',
          )}
        >
          {emptyLabel}
        </div>
      ) : (
        <Suspense fallback={<Skeleton className={cn(chartHeightClassName, 'w-full')} />}>
          <TimeSeriesPlot
            label={chartLabel}
            rows={rows}
            unit={unit}
            format={format}
            domain={domain}
            variant={variant}
            color={color}
            series={series}
            stacked={stacked}
          />
        </Suspense>
      )}
    </figure>
  );
}
export type { TimeSeriesChartProps };
