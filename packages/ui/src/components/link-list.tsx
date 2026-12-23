import { ChevronRightIcon, ExternalLinkIcon } from 'lucide-react';
import type * as React from 'react';

import { focusRingInsetClassName, rowHoverClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { PageLink } from './page-chrome';

interface LinkListProps extends React.ComponentProps<'ul'> {
  /**
   * Drops the list's own frame for a list that fills a `SectionCard flush`: only a top border
   * separates it from the card's header, and the card's corners clip the last row.
   */
  flush?: boolean;
}

function LinkList({ flush = false, className, ...props }: LinkListProps) {
  return (
    <ul
      data-slot="link-list"
      data-flush={flush || undefined}
      className={cn(
        'divide-y',
        flush ? 'border-t' : 'overflow-hidden rounded-lg border bg-card shadow-xs',
        className,
      )}
      {...props}
    />
  );
}

interface LinkListItemProps {
  href: string;
  title: React.ReactNode;
  /** A second, muted line below the title, cut off when it does not fit. */
  description?: React.ReactNode;
  /** A decorative icon before the text, drawn muted and hidden from screen readers. */
  icon?: React.ReactNode;
  /**
   * Content before the text that means something, such as a `StatusBadge`. It is part of the
   * link's name. Give `leadingWidth` so the titles of several rows line up;
   * in a narrow list it goes above the title instead.
   */
  leading?: React.ReactNode;
  /** A CSS length such as `7rem`, for `leading` beside the title. */
  leadingWidth?: string;
  /** Content after the text, before the arrow, such as a `StatusBadge` or a count. */
  trailing?: React.ReactNode;
  /** Opens in a new tab and shows an external-link icon. */
  external?: boolean;
  className?: string;
}

function LinkListItem({
  href,
  title,
  description,
  icon,
  leading,
  leadingWidth,
  trailing,
  external = false,
  className,
}: LinkListItemProps) {
  // px-5 lines the text up with the px-5 header of a SectionCard the list sits in.
  const linkClassName = cn(
    'group flex items-center gap-3 px-5 py-3',
    rowHoverClassName,
    focusRingInsetClassName,
    className,
  );
  const content = (
    <>
      {icon ? (
        <span aria-hidden className="shrink-0 text-muted-foreground [&_svg]:size-4">
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-1 @md:flex-row @md:items-center @md:gap-3">
        {leading ? (
          // The minimum lets a label longer than the given width push its title, not cover it.
          <span
            className={cn(
              'flex min-w-fit shrink-0 items-center',
              // Only beside the title: above it, a width would have nothing to line up.
              leadingWidth && '@md:w-(--oak-leading-width)',
            )}
            style={{ '--oak-leading-width': leadingWidth } as React.CSSProperties}
          >
            {leading}
          </span>
        ) : null}
        <span className="min-w-0 @md:flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          {description ? (
            <span className="block truncate text-xs leading-5 text-muted-foreground">
              {description}
            </span>
          ) : null}
        </span>
      </span>
      {trailing ? <span className="flex shrink-0 items-center gap-2">{trailing}</span> : null}
      {external ? (
        <>
          <ExternalLinkIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
          />
          <span className="sr-only"> (opens in a new tab)</span>
        </>
      ) : (
        <ChevronRightIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
        />
      )}
    </>
  );
  return (
    <li data-slot="link-list-item" className="@container">
      {external ? (
        <a href={href} target="_blank" rel="noreferrer" className={linkClassName}>
          {content}
        </a>
      ) : (
        <PageLink href={href} className={linkClassName}>
          {content}
        </PageLink>
      )}
    </li>
  );
}

export { LinkList, LinkListItem };
export type { LinkListItemProps, LinkListProps };
