import {
  Separator,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  PageSkeleton,
  SidebarTrigger,
  cn,
  focusRingClassName,
} from '@oakestra/ui';
import { useCurrentUser, usePreference } from '@oakestra/dashboard-sdk';
import { lazy, Suspense } from 'react';
import { Link, Outlet } from 'react-router';

import { OakestraLogo } from '../../components/OakestraLogo';
import { AddonWatcher } from '../../features/addon-manager';
import { AddonIssuesNotice } from './AddonIssuesNotice';
import { AppNav, AppNavFooter } from './AppNav';
import { Breadcrumbs } from './Breadcrumbs';
import { CommandPalette } from './CommandPalette';
import { OrganizationBadge } from './OrganizationBadge';
import { pageContent, ShellPageChrome } from './ShellPageChrome';
import { modKeyHint } from './shortcuts';
import { usePageScroll } from './use-page-scroll';
import { useRouteFocus } from './use-route-focus';
import { UserMenu } from './UserMenu';

// Static demo only (`vite build --mode demo`). The mode check must stay inline, see
// bootstrap.tsx: only then does the production build drop the chunk.
const DemoBar =
  import.meta.env.MODE === 'demo'
    ? lazy(() => import('../../demo/DemoBar').then((m) => ({ default: m.DemoBar })))
    : null;

export function AppLayout() {
  // requireAuth guarantees a user when the layout mounts. When the session ends, the page is
  // unmounted right away instead of re-rendering without a user until the redirect to /login
  // lands, so pages below can rely on useCurrentUser() being set.
  const signedIn = useCurrentUser() !== null;
  const panel = usePageScroll();
  useRouteFocus();
  // Controlled so the choice survives a reload: SidebarProvider only writes a cookie, which nothing
  // reads back without server rendering.
  const [sidebarOpen, setSidebarOpen] = usePreference('sidebar.open', true, {
    isValid: (value): value is boolean => typeof value === 'boolean',
  });

  return (
    <ShellPageChrome>
      <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
        {/* The sidebar is about ten tab stops long, a keyboard user should not walk it on every page. */}
        <a
          href="#page-content"
          onClick={(event) => {
            event.preventDefault();
            pageContent()?.focus();
          }}
          className={cn(
            'bg-card sr-only z-50 rounded-md border px-3 py-1.5 text-sm font-medium shadow-md focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2',
            focusRingClassName,
          )}
        >
          Skip to content
        </a>
        <Sidebar collapsible="icon" variant="inset">
          {/* 55px: the app header is --oak-header-height tall including its 1px bottom border, so its
              row is centred 27.5px below the panel's top. The panel's m-2 and this container's p-2
              are both 8px, so the logo shares that centre when this header is 55px tall. */}
          <SidebarHeader className="h-[calc(var(--oak-header-height)-1px)] justify-center">
            <Link
              to="/"
              aria-label="Oakestra home"
              className="flex h-9 items-center rounded-md px-2 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
            >
              {/* The collapsed icon rail is too narrow for the lettering, so it shows only the tree. */}
              <span className="group-data-[collapsible=icon]:hidden">
                <OakestraLogo className="h-[1.375rem]" />
              </span>
              <span className="hidden group-data-[collapsible=icon]:block">
                <OakestraLogo variant="mark" className="size-6" />
              </span>
            </Link>
          </SidebarHeader>
          <SidebarContent>
            <nav aria-label="Main" className="flex flex-col gap-2">
              <AppNav />
            </nav>
          </SidebarContent>
          <SidebarFooter>
            <AppNavFooter />
            <UserMenu />
          </SidebarFooter>
          <SidebarRail />
        </Sidebar>
        {/* Scrolls inside the panel: with the page scrolling, content would slide past its rounded
            corners and the gap above it. */}
        <SidebarInset ref={panel} className="md:h-[calc(100svh-1rem)] md:overflow-y-auto">
          {DemoBar && signedIn ? (
            <Suspense fallback={null}>
              <DemoBar />
            </Suspense>
          ) : null}
          {/* z-20: rows put their controls on z-10 above the stretched link (stretchedLinkClassName), and
              the page column below isolates its stacking context, so nothing in a page can paint
              over this header while scrolling. */}
          <header className="@container/header bg-background/85 h-app-header sticky top-0 z-20 flex shrink-0 items-center gap-2 border-b px-(--oak-gutter-x) backdrop-blur">
            {/* -ml-1.5: the 16px icon sits 6px inside the 28px button, this puts it on the gutter,
                in line with the page title below. */}
            <SidebarTrigger
              className="-ml-1.5"
              shortcutHint={modKeyHint('b')}
              aria-keyshortcuts="Meta+B Control+B"
            />
            <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
            <Breadcrumbs />
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {signedIn ? <CommandPalette /> : null}
              <OrganizationBadge />
            </div>
          </header>
          {/* SidebarInset already is the <main> landmark. Pages share one gutter and span the panel;
              a `Page` that wants a narrower column (`readable`, `form`) narrows itself. */}
          <div
            id="page-content"
            tabIndex={-1}
            data-testid="page-content"
            className={cn(
              // The gutters are variables so page parts can reach the panel edge or stick below the
              // header (`--oak-gutter-x`, `--oak-header-height`) without repeating numbers.
              'isolate flex w-full min-w-0 flex-1 flex-col px-(--oak-gutter-x) py-(--oak-gutter-y) outline-none',
              // A flex item is at least as tall as its content, so a `fill` page would never have to
              // scroll inside. Other pages need that height, it is what the panel scrolls.
              'md:has-data-[page-fill]:min-h-0',
            )}
          >
            <AddonIssuesNotice />
            {/* A skeleton of a page instead of nothing: the chunk of a lazy route takes a moment,
                and an empty panel reads as broken. */}
            <Suspense fallback={<PageSkeleton />}>{signedIn ? <Outlet /> : null}</Suspense>
          </div>
        </SidebarInset>
      </SidebarProvider>
      {signedIn ? <AddonWatcher /> : null}
    </ShellPageChrome>
  );
}
