import type * as React from 'react';
import { cn } from '../lib/utils';
import { SectionCard } from './section-card';
import { Skeleton } from './skeleton';

interface WidgetFrameProps extends Omit<React.ComponentProps<'section'>, 'title'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons or links aligned right of the title. */
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  /** Shows a skeleton instead of the children. */
  loading?: boolean;
  /** Defaults to one level below the surrounding section, or h2 on its own. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  contentClassName?: string;
}

/**
 * The card of a dashboard widget: a `SectionCard` that fills its grid cell, so neighbours in a row
 * share a height and the footer stays at the bottom.
 */
function WidgetFrame({
  loading = false,
  actions,
  className,
  contentClassName,
  children,
  ...props
}: WidgetFrameProps) {
  return (
    <SectionCard
      data-slot="widget-frame"
      actions={actions}
      className={cn('h-full', className)}
      contentClassName={cn('flex-1', contentClassName)}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <div data-slot="widget-frame-skeleton" className="flex flex-col gap-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : (
        children
      )}
    </SectionCard>
  );
}

export { WidgetFrame };
export type { WidgetFrameProps };
