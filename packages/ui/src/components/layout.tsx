import type * as React from 'react';
import { cn } from '../lib/utils';

/** The spacing steps layouts use, so pages do not each pick their own gap. */
type LayoutGap = 'xs' | 'sm' | 'md' | 'lg';

const gapClassName: Record<LayoutGap, string> = {
  xs: 'gap-1.5',
  sm: 'gap-3',
  md: 'gap-4',
  lg: 'gap-6',
};

interface StackProps extends React.ComponentProps<'div'> {
  gap?: LayoutGap;
}

/** Children below each other with one of the standard gaps. */
function Stack({ gap = 'md', className, ...props }: StackProps) {
  return (
    <div
      data-slot="stack"
      className={cn('flex min-w-0 flex-col', gapClassName[gap], className)}
      {...props}
    />
  );
}

interface InlineProps extends React.ComponentProps<'div'> {
  gap?: LayoutGap;
  align?: 'start' | 'center' | 'end' | 'baseline';
  justify?: 'start' | 'center' | 'between' | 'end';
  /** Keep everything on one line instead of wrapping. */
  nowrap?: boolean;
}

const alignClassName = {
  start: 'items-start',
  center: 'items-center',
  end: 'items-end',
  baseline: 'items-baseline',
} as const;

const justifyClassName = {
  start: 'justify-start',
  center: 'justify-center',
  between: 'justify-between',
  end: 'justify-end',
} as const;

/** Children next to each other, wrapping when they run out of room. */
function Inline({
  gap = 'sm',
  align = 'center',
  justify = 'start',
  nowrap = false,
  className,
  ...props
}: InlineProps) {
  return (
    <div
      data-slot="inline"
      className={cn(
        'flex min-w-0',
        !nowrap && 'flex-wrap',
        gapClassName[gap],
        alignClassName[align],
        justifyClassName[justify],
        className,
      )}
      {...props}
    />
  );
}

interface CardGridProps extends React.ComponentProps<'div'> {
  /** Columns on wide screens; narrower screens get fewer. */
  columns?: 2 | 3;
}

/** Cards of equal weight side by side: paired charts, contributed widgets. */
function CardGrid({ columns = 2, className, ...props }: CardGridProps) {
  return (
    <div
      data-slot="card-grid"
      className={cn(
        'grid gap-4',
        columns === 2 ? 'lg:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3',
        className,
      )}
      {...props}
    />
  );
}

export { CardGrid, Inline, Stack };
export type { CardGridProps, InlineProps, LayoutGap, StackProps };
