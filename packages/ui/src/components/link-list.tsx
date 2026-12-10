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
   * link's name. Give `leadingClassName` a width (`w-28`) so the titles of several rows line up.
   */
  leading?: React.ReactNode;
  leadingClassName?: string;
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
  leadingClassName,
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
      {leading ? (
        <span className={cn('flex shrink-0 items-center', leadingClassName)}>{leading}</span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        {description ? (
          <span className="block truncate text-xs leading-5 text-muted-foreground">
            {description}
          </span>
        ) : null}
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
    <li data-slot="link-list-item">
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
