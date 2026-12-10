import { ExternalLinkIcon } from 'lucide-react';
import type * as React from 'react';

import { cn } from '../lib/utils';
import { PageLink } from './page-chrome';

function LinkList({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="link-list"
      className={cn('divide-y overflow-hidden rounded-lg border', className)}
      {...props}
    />
  );
}

interface LinkListItemProps {
  href: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  /** Opens in a new tab and shows an external-link icon. */
  external?: boolean;
  className?: string;
}

function LinkListItem({
  href,
  title,
  description,
  icon,
  external = false,
  className,
}: LinkListItemProps) {
  const linkClassName = cn(
    'group hover:bg-muted/60 focus-visible:bg-muted/60 flex items-center gap-3 px-4 py-2.5 outline-none',
    className,
  );
  const content = (
    <>
      {icon ? (
        <span aria-hidden className="text-muted-foreground shrink-0 [&_svg]:size-4">
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        {description ? (
          <span className="text-muted-foreground block text-xs">{description}</span>
        ) : null}
      </span>
      {external ? (
        <>
          <ExternalLinkIcon
            aria-hidden
            className="text-muted-foreground/60 group-hover:text-foreground size-4 shrink-0"
          />
          <span className="sr-only"> (opens in a new tab)</span>
        </>
      ) : null}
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
export type { LinkListItemProps };
