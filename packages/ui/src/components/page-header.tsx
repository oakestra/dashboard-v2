import type * as React from 'react';
import { cn } from '../lib/utils';

interface PageHeaderProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  /**
   * One line below the title for status badges, ids and counts. Status goes here and never into
   * `title`: inside the h1 it would become part of the page's accessible name.
   */
  meta?: React.ReactNode;
  /** Buttons and menus aligned to the right of the title (wrapping below it on small screens). */
  actions?: React.ReactNode;
  /** Route tabs (`TabNav`) of pages that share this header. */
  tabs?: React.ReactNode;
}

function PageHeader({
  title,
  description,
  meta,
  actions,
  tabs,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <div data-slot="page-header" className={cn('flex flex-col gap-4', className)} {...props}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl leading-8 font-semibold tracking-tight">{title}</h1>
          {meta ? (
            <div
              data-slot="page-header-meta"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground"
            >
              {meta}
            </div>
          ) : null}
          {description ? (
            <p className="max-w-prose text-sm text-pretty text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {tabs}
    </div>
  );
}

export { PageHeader };
export type { PageHeaderProps };
