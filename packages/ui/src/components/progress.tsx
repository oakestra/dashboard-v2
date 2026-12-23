import type * as React from 'react';
import { cn } from '../lib/utils';
import { Progress as ProgressPrimitive } from 'radix-ui';

interface ProgressProps extends React.ComponentProps<typeof ProgressPrimitive.Root> {
  /** How much is done, from 0 to `max` (100). `null`: running, but nobody knows how far. */
  value?: number | null;
  /** Only for something abnormal. The text next to the bar has to say it too. */
  tone?: 'warning' | 'destructive';
}

const TONES = { warning: 'bg-warning', destructive: 'bg-destructive' };

function Progress({ className, value, max, tone, ...props }: ProgressProps) {
  const end = max !== undefined && max > 0 ? max : 100;
  // Radix takes a value outside of the range for "unknown".
  const done = typeof value === 'number' && !Number.isNaN(value) ? clamp(value, end) : null;
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      data-tone={tone}
      className={cn('relative h-1.5 w-full overflow-hidden rounded-sm bg-foreground/10', className)}
      value={done}
      max={end}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          'h-full w-full flex-1',
          tone ? TONES[tone] : 'bg-primary',
          done === null
            ? // With reduced motion the animation does not run, and what is left is a pale full
              // bar: a still piece of a bar would read as a share that is done.
              'origin-left animate-[oak-progress_1.6s_ease-in-out_infinite] opacity-40'
            : 'transition-transform',
        )}
        style={
          done === null ? undefined : { transform: `translateX(-${100 - (done / end) * 100}%)` }
        }
      />
    </ProgressPrimitive.Root>
  );
}

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

export { Progress };
export type { ProgressProps };
