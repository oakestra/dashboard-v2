import type * as React from 'react';
import { focusRingInsetClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { PageLink, type PageLinkProps } from './page-chrome';

interface TabNavProps extends Omit<React.ComponentProps<'nav'>, 'aria-label'> {
  /** Names the navigation for screen readers: "Addon sections". */
  label: string;
}

/**
 * Tabs that are links: sibling pages below one header, each with its own URL. For views of one
 * page that live in its state or a search param, use `Tabs`.
 */
function TabNav({ label, className, ...props }: TabNavProps) {
  return (
    <nav
      data-slot="tab-nav"
      aria-label={label}
      // Same reason as TabsList: without overflow-y-hidden the links' -mb-px underline makes the
      // bar scroll vertically by a pixel.
      className={cn(
        'flex w-full items-center gap-1 overflow-x-auto overflow-y-hidden border-b text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

interface TabNavLinkProps extends PageLinkProps {
  /**
   * Marks the tab of the page on screen. The host's link sets `aria-current` from the path
   * itself; pass this where there is no router, or where tabs share a path and the path cannot
   * tell them apart. A given value, `false` included, wins over the host's link.
   */
  current?: boolean;
}

function TabNavLink({ current, className, ...props }: TabNavLinkProps) {
  return (
    <PageLink
      data-slot="tab-nav-link"
      aria-current={current === undefined ? undefined : current ? 'page' : 'false'}
      className={cn(
        // Inset ring: the bar scrolls sideways and would clip a ring drawn outside the link.
        focusRingInsetClassName,
        "-mb-px inline-flex h-9 items-center justify-center gap-1.5 rounded-t-md border-b-2 border-transparent px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export { TabNav, TabNavLink };
export type { TabNavLinkProps, TabNavProps };
