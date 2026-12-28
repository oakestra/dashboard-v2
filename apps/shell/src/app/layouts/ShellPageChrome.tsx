import { ConfirmDialog, PageChromeProvider, type PageLinkProps } from '@oakestra/ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link, NavLink, useBlocker, useLocation, useMatches } from 'react-router';

import { crumbOf } from '../../core/router/route-handle';

const APP_NAME = 'Oakestra';

/** How long a title has to stay the same before it is read out. */
const ANNOUNCE_DELAY_MS = 500;
/** The same while the page has no name of its own yet, which usually means that it is loading. */
const ANNOUNCE_UNNAMED_DELAY_MS = 3000;

const PAGE_CONTENT_ID = 'page-content';

/** The element the pages render into, which takes the focus when its owner is gone. */
export function pageContent(): HTMLElement | null {
  return document.getElementById(PAGE_CONTENT_ID);
}

/**
 * `aria-current` comes from NavLink, so tab rows and link lists mark themselves. A caller that
 * sets it knows better than the path (tabs that differ only in a search param), and NavLink
 * would overwrite it, so those get a plain Link.
 */
function RouterLink({ href, end, ...props }: PageLinkProps) {
  if (props['aria-current'] !== undefined) return <Link to={href} {...props} />;
  return <NavLink to={href} end={end} {...props} />;
}

interface RegisteredTitle {
  title: string;
  /** A stand-in ("Application") until the page knows its own title. */
  loading: boolean;
}

/**
 * The tab title: what the page on screen registered, else the deepest text breadcrumb, so pages
 * that render no `Page` still get a name. Addon crumbs can be components and are skipped.
 */
function useTitleSink() {
  const [titles, setTitles] = useState<ReadonlyMap<string, RegisteredTitle>>(() => new Map());
  const matches = useMatches();
  const fallback = matches.map(crumbOf).findLast((crumb) => crumb !== null) ?? null;
  // Insertion order: a page inside a layout registers after it, and the innermost title wins.
  const registered = [...titles.values()].at(-1);
  const title = registered?.title ?? fallback;
  const documentTitle = title ? `${title} - ${APP_NAME}` : APP_NAME;

  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);
  useEffect(() => () => void (document.title = APP_NAME), []);

  const setTitle = useCallback(
    (owner: string, title: string | null, { loading } = { loading: false }) => {
      setTitles((current) => {
        const known = current.get(owner);
        if (title === null ? !known : known?.title === title && known.loading === loading) {
          return current;
        }
        const updated = new Map(current);
        updated.delete(owner);
        if (title !== null) updated.set(owner, { title, loading });
        return updated;
      });
    },
    [],
  );
  return { setTitle, documentTitle, named: registered?.loading === false };
}

/**
 * Reads out the browser tab's title after a change of page. Screen readers only do that by
 * themselves on a full page load.
 */
function RouteAnnouncer({ documentTitle, named }: { documentTitle: string; named: boolean }) {
  const { pathname } = useLocation();
  // The browser announced the page the app was opened on.
  const announced = useRef<{ pathname: string; title: string | null }>({ pathname, title: null });
  const [message, setMessage] = useState({ id: 0, text: '' });

  useEffect(() => {
    const last = announced.current;
    const unchanged = last.title === null || last.title === documentTitle;
    if (last.pathname === pathname && unchanged) return;
    const timer = setTimeout(
      () => {
        announced.current = { pathname, title: documentTitle };
        setMessage((current) => ({ id: current.id + 1, text: documentTitle }));
      },
      named ? ANNOUNCE_DELAY_MS : ANNOUNCE_UNNAMED_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [pathname, documentTitle, named]);

  return (
    <div aria-live="polite" className="sr-only" data-testid="route-announcer">
      {/* A new element each time: two pages may share a title, and unchanged text is not read. */}
      <span key={message.id}>{message.text}</span>
    </div>
  );
}

interface UnsavedChanges {
  register: () => () => void;
  confirmLeave: () => Promise<boolean>;
}

const UnsavedChangesContext = createContext<UnsavedChanges | null>(null);

/**
 * Asks about unsaved changes before something that leaves the page without a navigation, such as
 * logging out. Resolves at once when there are none; `true` means that the caller goes ahead.
 */
export function useConfirmLeave(): () => Promise<boolean> {
  const context = useContext(UnsavedChangesContext);
  if (!context) throw new Error('useConfirmLeave() must be used below <ShellPageChrome>');
  return context.confirmLeave;
}

/** Registered through PageChromeProvider; every form with unsaved changes mounts one. */
function GuardRegistration({ when }: { when: boolean }) {
  const register = useContext(UnsavedChangesContext)?.register;
  useEffect(() => (when && register ? register() : undefined), [when, register]);
  return null;
}

/**
 * The one navigation blocker of the app (react-router allows a single `useBlocker`), counting the
 * forms that currently hold unsaved changes. Search params are page state (tabs, filters), so
 * only a change of path asks.
 */
function useUnsavedChangesGuard() {
  const [count, setCount] = useState(0);
  // Set while `confirmLeave` waits for an answer.
  const [answer, setAnswer] = useState<((leave: boolean) => void) | null>(null);
  // Once the user agreed, the caller's own navigation must not ask a second time.
  const agreed = useRef(false);

  const register = useCallback(() => {
    setCount((current) => current + 1);
    return () => setCount((current) => current - 1);
  }, []);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      count > 0 && !agreed.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (count === 0) agreed.current = false;
  }, [count]);

  const confirmLeave = useCallback(
    () =>
      count === 0
        ? Promise.resolve(true)
        : new Promise<boolean>((resolve) => setAnswer(() => resolve)),
    [count],
  );
  const settle = (leave: boolean) => {
    agreed.current = leave;
    answer?.(leave);
    setAnswer(null);
  };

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
      open={(blocker.state === 'blocked' && count > 0) || answer !== null}
      onOpenChange={(open) => {
        if (open) return;
        if (blocker.state === 'blocked') blocker.reset();
        settle(false);
      }}
      title="Discard unsaved changes?"
      description="You have changes on this page that are not saved. Leaving now discards them."
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      destructive
      onConfirm={() => {
        if (blocker.state === 'blocked') blocker.proceed();
        else settle(true);
      }}
    />
  );
  const unsavedChanges = useMemo(() => ({ register, confirmLeave }), [register, confirmLeave]);
  return { unsavedChanges, dialog };
}

/**
 * Lends the router and the document to `@oakestra/ui` page components (`Page`, `PageLink`,
 * `TabNav`, forms), for core pages and addons alike. It sits around the whole layout, because the
 * account menu and the command palette need `useConfirmLeave` too.
 */
export function ShellPageChrome({ children }: { children: ReactNode }) {
  const { setTitle, ...title } = useTitleSink();
  const { unsavedChanges, dialog } = useUnsavedChangesGuard();
  return (
    <UnsavedChangesContext.Provider value={unsavedChanges}>
      <RouteAnnouncer {...title} />
      <PageChromeProvider
        setTitle={setTitle}
        Link={RouterLink}
        UnsavedChangesGuard={GuardRegistration}
        focusFallback={pageContent}
      >
        {children}
        {dialog}
      </PageChromeProvider>
    </UnsavedChangesContext.Provider>
  );
}
