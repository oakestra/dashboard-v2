import { createContext, useContext, useEffect, useId, useMemo } from 'react';
import type * as React from 'react';

interface PageLinkProps extends Omit<React.ComponentProps<'a'>, 'href'> {
  href: string;
  /** Only an exact path match counts as the current page (for links that mark themselves). */
  end?: boolean;
}

interface PageChrome {
  /**
   * Registers what the browser tab should say for the page on screen. `owner` identifies the
   * caller, so a page that unmounts after its successor mounted does not clear the new title.
   * With `loading` the title is a stand-in ("Application") until the page knows its own, so
   * the host may show it but should not announce it.
   */
  setTitle?: (owner: string, title: string | null, state?: { loading: boolean }) => void;
  /** In-app navigation without a full page load. Marks the current page with `aria-current`. */
  Link?: React.ComponentType<PageLinkProps>;
  /**
   * Asks before the user leaves while `when` is true. The host owns it because a router allows
   * one navigation blocker, however many forms are on screen.
   */
  UnsavedChangesGuard?: React.ComponentType<{ when: boolean }>;
  /**
   * Takes the focus when an overlay closes and what opened it is gone, such as the menu of a row
   * that was just deleted. Usually the page's content element (with `tabIndex={-1}`).
   */
  focusFallback?: () => HTMLElement | null;
}

const PageChromeContext = createContext<PageChrome>({});

interface PageChromeProviderProps extends PageChrome {
  children: React.ReactNode;
}

/**
 * Host only. What the host application lends to page components: the document title and its
 * router's link. This package has no router and does not own `document.title`, so without a
 * provider links are plain anchors and titles go nowhere (Storybook, unit tests).
 */
function PageChromeProvider({
  setTitle,
  Link,
  UnsavedChangesGuard: Guard,
  focusFallback,
  children,
}: PageChromeProviderProps) {
  const value = useMemo(
    () => ({ setTitle, Link, UnsavedChangesGuard: Guard, focusFallback }),
    [setTitle, Link, Guard, focusFallback],
  );
  return <PageChromeContext.Provider value={value}>{children}</PageChromeContext.Provider>;
}

/**
 * Names the browser tab after the page. `Page` calls this; use it directly only in a route that
 * renders below a layout owning the header. `loading` marks a title that stands in for one that is
 * still loading.
 */
function useDocumentTitle(
  title: string | undefined,
  { loading = false }: { loading?: boolean } = {},
): void {
  const { setTitle } = useContext(PageChromeContext);
  const owner = useId();
  useEffect(() => {
    if (!setTitle || !title) return;
    setTitle(owner, title, { loading });
    return () => setTitle(owner, null);
  }, [setTitle, owner, title, loading]);
}

/** An anchor that navigates through the host's router when there is one. */
function PageLink({ end, children, ...props }: PageLinkProps) {
  const { Link } = useContext(PageChromeContext);
  if (Link) {
    return (
      <Link end={end} {...props}>
        {children}
      </Link>
    );
  }
  return <a {...props}>{children}</a>;
}

/**
 * Keeps unsaved work from being lost: while `when` is true, leaving the page asks first. Renders
 * nothing; outside a host that provides the guard it does nothing.
 */
function UnsavedChangesGuard({ when }: { when: boolean }) {
  const { UnsavedChangesGuard: Guard } = useContext(PageChromeContext);
  return Guard ? <Guard when={when} /> : null;
}

export { PageChromeContext, PageChromeProvider, PageLink, UnsavedChangesGuard, useDocumentTitle };
export type { PageChrome, PageChromeProviderProps, PageLinkProps };
