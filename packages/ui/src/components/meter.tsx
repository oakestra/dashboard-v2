import type * as React from 'react';
import { formatPercent } from '../lib/format';
import { cn } from '../lib/utils';

interface MeterProps extends Omit<React.ComponentProps<'div'>, 'children' | 'role'> {
  /** What is used: "Memory", "Tokens this month". */
  label: string;
  value: number;
  /** The limit. Defaults to 100. */
  max?: number;
  /** The value in words, "12 of 16 GB". Defaults to the percentage. */
  valueText?: string;
  /** Set it once the value needs attention; where that starts is up to you. */
  tone?: 'warning' | 'destructive';
}

const FILL = { warning: 'bg-warning', destructive: 'bg-destructive' };
const TEXT = { warning: 'text-warning', destructive: 'text-destructive' };

/**
 * How much of a limit is used: label and value on one line, the bar below. For work that gets
 * done use `Progress`, for a value with a normal range `PointerGauge`.
 */
function Meter({
  label,
  value,
  max = 100,
  valueText: valueTextProp,
  tone,
  className,
  ...props
}: MeterProps) {
  // A limit of 0 is used up from the start.
  const percent = max > 0 ? (value / max) * 100 : 100;
  // 99.6% must not read as a limit that is reached.
  const rounded = percent < 100 ? Math.min(99, Math.round(percent)) : percent;
  const valueText = valueTextProp ?? formatPercent(rounded, 0);
  const shown = Math.min(100, Math.max(0, percent)) || 0;
  return (
    // The role is on the whole block because it hides its children from screen readers, which
    // would otherwise read label and value twice.
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.max(0, Math.min(100, rounded)) || 0}
      aria-valuetext={valueText}
      data-slot="meter"
      data-tone={tone}
      className={cn('flex min-w-0 flex-col gap-1.5 text-sm', className)}
      {...props}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0 wrap-anywhere">{label}</span>
        <span
          className={cn(
            'tabular-nums',
            tone ? [TEXT[tone], 'font-medium'] : 'text-muted-foreground',
          )}
        >
          {valueText}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-sm bg-foreground/10">
        <div
          data-slot="meter-fill"
          className={cn(
            'h-full transition-[width] duration-200 ease-out',
            tone ? FILL[tone] : 'bg-foreground/60',
          )}
          style={{ width: `${shown}%` }}
        />
      </div>
    </div>
  );
}

export { Meter };
export type { MeterProps };
