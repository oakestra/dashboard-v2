import * as React from 'react';
import { HeadingLevelProvider, useHeadingLevel } from '../lib/heading-level';
import { sectionTitleClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { useDocumentTitle } from './page-chrome';
import { PageHeader } from './page-header';
import { Skeleton } from './skeleton';

/**
 * `default` is the shared page width. `readable` is for prose and settings, `form` for a single
 * form; both stay left-aligned inside the default frame so the left edge never moves between
 * pages. `full` uses the whole panel (boards, canvases, wide tables).
 */
type PageWidth = 'default' | 'full' | 'readable' | 'form';

interface PageProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  /** `undefined` while the data that names the page is loading. */
  title: React.ReactNode | undefined;
  /**
   * Plain text standing in for `title` while it is loading, missing (error, not found) or markup:
   * it names the browser tab and is what the heading says when there is no title.
   */
  fallbackTitle?: string;
  /** Overrides the browser tab title derived from `title` and `fallbackTitle`. */
  documentTitle?: string;
  description?: React.ReactNode;
  /** Status badges, ids and counts, on one line below the title. */
  meta?: React.ReactNode;
  /** Header buttons and menus. Hidden while `pending`. */
  actions?: React.ReactNode;
  /** Route tabs (`TabNav`) that belong to the header. */
  tabs?: React.ReactNode;
  /** The title's data is still loading: shows a placeholder where the title will be. */
  pending?: boolean;
  width?: PageWidth;
  /**
   * For chat and canvas pages: the page takes the height left in the viewport and its last child
   * fills it, so that child scrolls instead of the page.
   */
  fill?: boolean;
}

/**
 * The frame of every page: header, then the sections with one vertical rhythm. The header stays
 * in place while the content loads or fails, so wrap the content (not the page) in `QueryState`.
 */
function Page({
  title,
  fallbackTitle,
  documentTitle,
  description,
  meta,
  actions,
  tabs,
  pending = false,
  width = 'default',
  fill = false,
  className,
  children,
  ...props
}: PageProps) {
  useDocumentTitle(documentTitle ?? (typeof title === 'string' ? title : fallbackTitle));

  const waiting = pending && title === undefined;
  const heading = waiting ? (
    <>
      <span className="sr-only">{fallbackTitle ?? 'Loading'}</span>
      <Skeleton aria-hidden className="h-8 w-64 max-w-full" />
    </>
  ) : (
    (title ?? fallbackTitle)
  );

  return (
    <div
      data-slot="page"
      data-page-width={width}
      data-page-fill={fill ? '' : undefined}
      className={cn(
        'mx-auto flex w-full min-w-0 flex-col',
        width !== 'full' && 'max-w-page',
        // Below md the window scrolls, so the remaining height has to be computed.
        fill &&
          'min-h-0 flex-1 max-md:h-[calc(100svh-var(--oak-header-height)-2*var(--oak-gutter-y))] max-md:min-h-[32rem]',
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          'flex w-full min-w-0 flex-col gap-6',
          width === 'readable' && 'max-w-readable',
          width === 'form' && 'max-w-form',
          fill && 'min-h-0 flex-1 [&>*:last-child]:min-h-0 [&>*:last-child]:flex-1',
        )}
      >
        <PageHeader
          title={heading}
          description={description}
          meta={waiting ? undefined : meta}
          actions={pending ? undefined : actions}
          tabs={tabs}
        />
        <HeadingLevelProvider level={1}>{children}</HeadingLevelProvider>
      </div>
    </div>
  );
}

interface SectionHeadingProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons or links aligned right of the title. */
  actions?: React.ReactNode;
  /** Overrides the level derived from the surrounding page and sections. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
}

interface PageSectionProps
  extends Omit<React.ComponentProps<'section'>, 'title'>, SectionHeadingProps {}

/**
 * A titled part of a page without a frame, for content that already draws one (a list, a grid of
 * cards). `SectionCard` is the framed counterpart.
 */
function PageSection({
  title,
  description,
  actions,
  headingLevel,
  className,
  children,
  ...props
}: PageSectionProps) {
  const titleId = React.useId();
  const level = useHeadingLevel(headingLevel, 2);
  const Heading = `h${level}` as const;
  return (
    <section
      data-slot="page-section"
      aria-labelledby={titleId}
      className={cn('flex min-w-0 flex-col gap-3', className)}
      {...props}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 space-y-1">
          <Heading id={titleId} className={sectionTitleClassName}>
            {title}
          </Heading>
          {description ? (
            <p className="max-w-prose text-sm text-pretty text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <HeadingLevelProvider level={level}>{children}</HeadingLevelProvider>
    </section>
  );
}

interface SubsectionProps extends Omit<React.ComponentProps<'div'>, 'title'>, SectionHeadingProps {}

/** A titled group inside a section or card, one heading level below it. */
function Subsection({
  title,
  description,
  actions,
  headingLevel,
  className,
  children,
  ...props
}: SubsectionProps) {
  const level = useHeadingLevel(headingLevel, 3);
  const Heading = `h${level}` as const;
  return (
    <div data-slot="subsection" className={cn('flex min-w-0 flex-col gap-2', className)} {...props}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 space-y-0.5">
          <Heading className="text-sm leading-snug font-medium">{title}</Heading>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <HeadingLevelProvider level={level}>{children}</HeadingLevelProvider>
    </div>
  );
}

export { Page, PageSection, Subsection };
export type { PageProps, PageSectionProps, PageWidth, SubsectionProps };
