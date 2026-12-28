import { useId, useMemo } from 'react';

import type { TimeSeries, TimeSeriesRow, TimeSeriesUnit } from './time-series-chart';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  Line,
  LineChart,
  XAxis,
  YAxis,
  type ChartConfig,
} from './chart';
import { chartHeightClassName } from '../lib/chart-height';
import { cn } from '../lib/utils';
import { assignSeriesColors } from '../lib/series-colors';

type AxisDomain = readonly [number | 'auto', number | 'auto'];

export interface TimeSeriesPlotProps {
  label: string;
  rows: readonly TimeSeriesRow[];
  /** The caller's `unit`; only `percent` and `bytes` get an axis of their own. */
  unit: TimeSeriesUnit | ((value: number) => string);
  format: (value: number) => string;
  domain?: AxisDomain;
  variant: 'line' | 'area';
  color: string;
  series?: readonly TimeSeries[];
  stacked: boolean;
}

const secondFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const minuteFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const dayFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TICK_STEPS = [
  5 * SECOND,
  15 * SECOND,
  30 * SECOND,
  MINUTE,
  2 * MINUTE,
  5 * MINUTE,
  10 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
];
const MAX_TICKS = 5;

/**
 * Axis ticks for byte values on round binary multiples. Recharts rounds in decimal, which comes out
 * as 1.9 MB, 3.8 MB, 5.7 MB once the labels are formatted in units of 1024.
 */
export function byteTicks(max: number): number[] | undefined {
  if (max <= 0) return undefined;
  const unit = 1024 ** Math.floor(Math.log(max) / Math.log(1024));
  const scaled = max / unit;
  const step = [0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250].find((s) => scaled / s <= 4) ?? 250;
  const ticks = [0];
  while (ticks.at(-1)! < max) ticks.push(ticks.length * step * unit);
  return ticks;
}

/** Ticks from 0 to a round percentage of at least 10. Above 100% Recharts picks them. */
function percentTicks(max: number): number[] | undefined {
  const top = [10, 20, 40, 60, 80, 100].find((candidate) => max <= candidate);
  return top === undefined ? undefined : [0, 1, 2, 3, 4].map((quarter) => (quarter * top) / 4);
}

/** Domain and ticks of the value axis; what is left out is up to Recharts. */
export function valueAxis(
  unit: unknown,
  values: readonly number[],
  domain?: AxisDomain,
): { domain?: [number | 'auto', number | 'auto']; ticks?: number[] } {
  const max = values.reduce((a, b) => Math.max(a, b), 0);
  if (domain) {
    const [low, high] = domain;
    const ticks =
      unit === 'bytes' && low === 0 && high !== 'auto' && max <= high
        ? byteTicks(high)?.filter((tick) => tick <= high)
        : undefined;
    return { domain: [low, high], ...(ticks ? { ticks } : {}) };
  }
  if (values.some((value) => value < 0)) return {};
  const ticks =
    unit === 'bytes' ? byteTicks(max) : unit === 'percent' ? percentTicks(max) : undefined;
  return ticks ? { ticks, domain: [0, ticks.at(-1)!] } : {};
}

/**
 * Ticks on round multiples of one step, with a label precise enough for that step. Letting
 * Recharts pick ticks on a time scale and printing them as HH:MM repeats a label ("10:20, 10:20")
 * whenever the data spans only a few minutes.
 */
export function timeTicks(
  min: number,
  max: number,
): { ticks: number[]; format: (time: number) => string } {
  const span = max - min;
  const step =
    TICK_STEPS.find((candidate) => span / candidate <= MAX_TICKS) ??
    Math.ceil(span / MAX_TICKS / DAY) * DAY;
  const format =
    step < MINUTE
      ? (time: number) => secondFormat.format(time)
      : step < DAY
        ? (time: number) => minuteFormat.format(time)
        : (time: number) => dayFormat.format(time);
  if (span <= 0) return { ticks: [min], format };
  const ticks: number[] = [];
  for (let tick = Math.ceil(min / step) * step; tick <= max; tick += step) ticks.push(tick);
  return { ticks, format };
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'medium',
});

/** A sample between two gaps has no line to either side, so it needs a dot to be seen at all. */
function lonelyDot(rows: readonly TimeSeriesRow[], index: number) {
  return function LonelyDot({
    cx,
    cy,
    index: row = -1,
  }: {
    cx?: number;
    cy?: number;
    index?: number;
  }) {
    const at = (position: number) => rows[position]?.values[index] ?? null;
    const lonely = at(row) !== null && at(row - 1) === null && at(row + 1) === null;
    return lonely ? (
      <circle key={row} cx={cx} cy={cy} r={2.5} fill={`var(--color-s${index})`} />
    ) : (
      <g key={row} />
    );
  };
}

/** The drawing of a `TimeSeriesChart`, the only part of it that needs Recharts. */
export default function TimeSeriesPlot({
  label,
  rows,
  unit,
  format,
  domain,
  variant,
  color,
  series,
  stacked,
}: TimeSeriesPlotProps) {
  // SVG gradient ids are document-global, so every chart needs its own.
  const gradientId = `ts-fill-${useId().replace(/:/g, '')}`;
  const [low, high] = domain ?? [];
  const { axis, ticks, formatTick } = useMemo(() => {
    const values = rows.flatMap((row) => row.values.filter((value) => value !== null));
    // The axis has to reach the top of the stack, not of the largest series.
    const sums = stacked
      ? rows.map((row) => row.values.reduce<number>((sum, value) => sum + (value ?? 0), 0))
      : [];
    const { ticks, format: formatTick } = timeTicks(rows.at(0)?.time ?? 0, rows.at(-1)?.time ?? 0);
    const fixed = low === undefined || high === undefined ? undefined : ([low, high] as const);
    return { axis: valueAxis(unit, [...values, ...sums], fixed), ticks, formatTick };
  }, [rows, unit, low, high, stacked]);
  // Series are addressed by position (`s0`): a key may hold characters that mean something in a
  // Recharts data path or a CSS variable name.
  const config = useMemo(() => {
    if (!series) return { s0: { label, color } } satisfies ChartConfig;
    const colors = assignSeriesColors(series.map((entry) => entry.key));
    return Object.fromEntries(
      series.map((entry, index) => [
        `s${index}`,
        { label: entry.label, color: entry.color ?? colors[entry.key] },
      ]),
    ) satisfies ChartConfig;
  }, [series, label, color]);
  const drawn = Object.keys(config).map((id, index) => ({
    id,
    dataKey: `values.${index}`,
    dot: lonelyDot(rows, index),
  }));
  const labelled = drawn.length > 1;

  const parts = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis
        dataKey="time"
        type="number"
        scale="time"
        domain={['dataMin', 'dataMax']}
        tickLine={false}
        axisLine={false}
        tickMargin={8}
        ticks={ticks}
        minTickGap={24}
        tickFormatter={(value: number) => formatTick(value)}
      />
      <YAxis
        // Recharts wraps tick labels that do not fit; 72px keeps "976.6 KB" on one line.
        width={72}
        tickLine={false}
        axisLine={false}
        tickMargin={4}
        tickFormatter={(value: number) => format(value)}
        {...axis}
      />
      <ChartTooltip
        content={({ active, payload }) => (
          <ChartTooltipContent
            active={active}
            payload={payload
              .map(({ name, value, payload: row }) => ({
                name,
                value,
                payload: row as TimeSeriesRow,
              }))
              .filter((item) => item.payload.measured[Number(String(item.name).slice(1))])}
            labelFormatter={(_label, items) => {
              const time = items[0]?.payload?.time;
              return typeof time === 'number' ? dateTimeFormat.format(time) : '';
            }}
            formatter={(value, name) => (
              <div className="flex w-full items-center gap-2">
                {labelled ? (
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: `var(--color-${name})` }}
                  />
                ) : null}
                <span className="text-muted-foreground">
                  {(config as ChartConfig)[name]?.label ?? name}
                </span>
                <span className="ml-auto pl-2 font-mono font-medium tabular-nums">
                  {format(Number(value))}
                </span>
              </div>
            )}
          />
        )}
      />
      {labelled ? (
        <ChartLegend
          content={({ payload }) => (
            <ChartLegendContent
              className="flex-wrap gap-y-1"
              // Recharts puts the name of the line, the key of `config`, there.
              nameKey="value"
              payload={payload}
            />
          )}
        />
      ) : null}
    </>
  );

  return (
    <ChartContainer
      config={config}
      className={cn(chartHeightClassName, 'aspect-auto w-full')}
      initialDimension={{ width: 600, height: 240 }}
    >
      {variant === 'line' && !stacked ? (
        <LineChart data={rows} margin={{ left: 4, right: 8, top: 4 }}>
          {parts}
          {drawn.map(({ id, dataKey, dot }) => (
            <Line
              key={id}
              name={id}
              dataKey={dataKey}
              type="monotone"
              stroke={`var(--color-${id})`}
              strokeWidth={2}
              dot={dot}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      ) : (
        <AreaChart data={rows} margin={{ left: 4, right: 8, top: 4 }}>
          <defs>
            {drawn.map(({ id }) => (
              <linearGradient key={id} id={`${gradientId}-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={`var(--color-${id})`} stopOpacity={0.28} />
                <stop offset="100%" stopColor={`var(--color-${id})`} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          {parts}
          {drawn.map(({ id, dataKey, dot }) => (
            <Area
              key={id}
              name={id}
              dataKey={dataKey}
              type="monotone"
              stroke={`var(--color-${id})`}
              // A fill that fades out would leave the lower areas of a stack without a colour.
              {...(stacked
                ? { stackId: 'stack', fill: `var(--color-${id})`, fillOpacity: 0.35 }
                : { fill: `url(#${gradientId}-${id})` })}
              strokeWidth={stacked ? 1.5 : 2}
              dot={dot}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      )}
    </ChartContainer>
  );
}
