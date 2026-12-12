import type * as React from 'react';
import { cn } from '../lib/utils';
import { MetaList } from './meta-list';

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
          {/* As tall as a default button: tabs of one header must not jump when only one of them
              has an action. */}
          <h1 className="flex min-h-9 items-center text-2xl leading-8 font-semibold tracking-tight">
            {title}
          </h1>
          {meta ? <MetaList data-slot="page-header-meta">{meta}</MetaList> : null}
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
