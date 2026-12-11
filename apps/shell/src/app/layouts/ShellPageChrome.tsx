import { ConfirmDialog, PageChromeProvider, type PageLinkProps } from '@oakestra/ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Link, NavLink, useBlocker, useMatches } from 'react-router';

import { crumbOf } from '../../core/router/route-handle';

const APP_NAME = 'Oakestra';

/**
 * `aria-current` comes from NavLink, so tab rows and link lists mark themselves. A caller that
 * sets it knows better than the path (tabs that differ only in a search param), and NavLink
 * would overwrite it, so those get a plain Link.
 */
function RouterLink({ href, end, ...props }: PageLinkProps) {
  if (props['aria-current'] !== undefined) return <Link to={href} {...props} />;
  return <NavLink to={href} end={end} {...props} />;
}

/**
 * The tab title: what the page on screen registered, else the deepest text breadcrumb, so pages
 * that render no `Page` still get a name. Addon crumbs can be components and are skipped.
 */
function useTitleSink(): (owner: string, title: string | null) => void {
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(() => new Map());
  const matches = useMatches();
  const fallback = matches.map(crumbOf).findLast((crumb) => crumb !== null) ?? null;
  // Insertion order: a page inside a layout registers after it, and the innermost title wins.
  const title = [...titles.values()].at(-1) ?? fallback;

  useEffect(() => {
    document.title = title ? `${title} - ${APP_NAME}` : APP_NAME;
  }, [title]);
  useEffect(() => () => void (document.title = APP_NAME), []);

  return useCallback((owner, next) => {
    setTitles((current) => {
      if (next === null ? !current.has(owner) : current.get(owner) === next) return current;
      const updated = new Map(current);
      updated.delete(owner);
      if (next !== null) updated.set(owner, next);
      return updated;
    });
  }, []);
}

const GuardContext = createContext<((active: boolean) => () => void) | null>(null);

/** Registered through PageChromeProvider; every form with unsaved changes mounts one. */
function GuardRegistration({ when }: { when: boolean }) {
  const register = useContext(GuardContext);
  useEffect(() => (when && register ? register(true) : undefined), [when, register]);
  return null;
}

/**
 * The one navigation blocker of the app (react-router allows a single `useBlocker`), counting the
 * forms that currently hold unsaved changes. Search params are page state (tabs, filters), so
 * only a change of path asks.
 */
function useUnsavedChangesGuard() {
  const [count, setCount] = useState(0);

  const register = useCallback(() => {
    setCount((current) => current + 1);
    return () => setCount((current) => current - 1);
  }, []);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      count > 0 && currentLocation.pathname !== nextLocation.pathname,
  );

  // A form that saved and navigated in one go has let go by the time the blocker reports.
  useEffect(() => {
    if (blocker.state === 'blocked' && count === 0) blocker.proceed();
  }, [blocker, count]);

  // Closing the tab or reloading: the browser shows its own prompt, the text is not ours to set.
  useEffect(() => {
    if (count === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [count]);

  const dialog = (
    <ConfirmDialog
      open={blocker.state === 'blocked' && count > 0}
      onOpenChange={(open) => {
        if (!open && blocker.state === 'blocked') blocker.reset();
      }}
      title="Discard unsaved changes?"
      description="You have changes on this page that are not saved. Leaving now discards them."
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      destructive
      onConfirm={() => {
        if (blocker.state === 'blocked') blocker.proceed();
      }}
    />
  );
  return { register, dialog };
}

/**
 * Lends the router and the document to `@oakestra/ui` page components (`Page`, `PageLink`,
 * `TabNav`, forms), for core pages and addons alike.
 */
export function ShellPageChrome({ children }: { children: ReactNode }) {
  const setTitle = useTitleSink();
  const { register, dialog } = useUnsavedChangesGuard();
  const registerGuard = useMemo(() => () => register(), [register]);
  return (
    <GuardContext.Provider value={registerGuard}>
      <PageChromeProvider
        setTitle={setTitle}
        Link={RouterLink}
        UnsavedChangesGuard={GuardRegistration}
      >
        {children}
      </PageChromeProvider>
      {dialog}
    </GuardContext.Provider>
  );
}
