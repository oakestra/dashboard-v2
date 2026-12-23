import { useAddonBasePath, type NavItem } from '@oakestra/dashboard-sdk';
import { Page as UiPage } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { Link } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { setEntry, type AddonRegistry } from '../../core/addons/addon-registry';
import type { CoreModule } from '../../core/modules';
import { renderApp } from '../../test/render';
import type { AppServices } from '../services';
import type { ContributionSource } from '../../core/extensions/registry';

const modules: CoreModule[] = [
  {
    id: 'demo',
    label: 'Demo',
    routes: [
      {
        path: 'infra',
        element: <UiPage title="Infrastructure" />,
        handle: { crumb: 'Infrastructure' },
      },
      {
        path: 'notes',
        element: <UiPage title="Notes" width="readable" />,
        handle: { crumb: 'Notes' },
      },
    ],
    contributions: {
      'nav.items': [
        { id: 'apps', label: 'Applications', path: '/apps', group: 'main' },
        {
          id: 'infra',
          label: 'Infrastructure',
          path: '/infra',
          group: 'management',
          roles: ['Admin', 'Infrastructure_Provider'],
        },
        { id: 'support', label: 'Support', path: '/support', group: 'footer' },
      ],
    },
  },
];

const nestedModules: CoreModule[] = [
  {
    id: 'tools',
    label: 'Tools',
    routes: [
      { path: 'tools', element: <h1>Tools</h1> },
      { path: 'tools/logs', element: <h1>Logs</h1> },
      { path: 'tools/audit', element: <h1>Audit</h1> },
      { path: 'other', element: <h1>Other</h1> },
    ],
    contributions: {
      'nav.items': [
        {
          id: 'tools',
          label: 'Tools',
          path: '/tools',
          group: 'main',
          children: [
            { id: 'overview', label: 'Overview', path: '/tools' },
            { id: 'logs', label: 'Logs', path: '/tools/logs' },
            { id: 'audit', label: 'Audit', path: '/tools/audit', roles: ['Admin'] },
          ],
        },
        { id: 'other', label: 'Other', path: '/other', group: 'main' },
      ],
    },
  },
];

const linkModules: CoreModule[] = [
  {
    id: 'links',
    label: 'Links',
    routes: [
      { path: 'list', element: <Link to="/detail">Open it</Link> },
      { path: 'detail', element: <UiPage title="Detail" /> },
    ],
  },
];

describe('<AppLayout>', () => {
  it('filters nav items by role', async () => {
    renderApp({ modules, route: '/infra', user: { username: 'alice' } });
    expect(await screen.findByTestId('nav-demo-apps')).toBeVisible();
    expect(screen.queryByTestId('nav-demo-infra')).not.toBeInTheDocument();
  });

  it('honours role overrides of the mock session', async () => {
    renderApp({
      modules,
      route: '/infra',
      user: { username: 'alice', roles: ['Infrastructure_Provider'] },
    });
    expect(await screen.findByTestId('nav-demo-infra')).toBeVisible();
    expect(screen.getByText('Management')).toBeVisible();
  });

  it('applies the preset nav overrides and group labels', async () => {
    renderApp({
      modules,
      route: '/infra',
      preset: {
        modules: ['demo'],
        home: '/infra',
        nav: {
          groupLabels: { main: 'Workloads' },
          items: {
            'core:demo:apps': { label: 'Apps', group: 'management', order: 1 },
            'core:demo:support': { hidden: true },
          },
        },
      },
    });

    // Moved into "management" and renamed; the "main" group is empty, so its label is gone.
    expect(await screen.findByTestId('nav-demo-apps')).toHaveTextContent('Apps');
    expect(screen.queryByText('Workloads')).not.toBeInTheDocument();
    expect(screen.getByText('Management')).toBeVisible();
    expect(screen.queryByTestId('nav-demo-support')).not.toBeInTheDocument();
    const management = screen.getByText('Management').closest('[data-slot="sidebar-group"]')!;
    const links = within(management as HTMLElement).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Apps', 'Infrastructure']);
  });

  it('uses the preset label of a group that still has items', async () => {
    renderApp({
      modules,
      route: '/infra',
      preset: { modules: ['demo'], home: '/infra', nav: { groupLabels: { main: 'Workloads' } } },
    });
    expect(await screen.findByText('Workloads')).toBeVisible();
    expect(screen.queryByText('Platform')).not.toBeInTheDocument();
  });

  it('pins footer items to the bottom of the sidebar, outside the labelled groups', async () => {
    renderApp({ modules, route: '/infra' });
    const support = await screen.findByTestId('nav-demo-support');
    expect(support.closest('[data-sidebar="footer"]')).not.toBeNull();
    expect(support.closest('[data-sidebar="content"]')).toBeNull();
    expect(screen.getByTestId('nav-demo-apps').closest('[data-sidebar="content"]')).not.toBeNull();
  });

  it('opens a new page at the top and returns to the old offset on back', async () => {
    const { router } = renderApp({ modules, route: '/infra' });
    await screen.findByTestId('breadcrumbs');
    const panel = document.querySelector<HTMLElement>('[data-slot="sidebar-inset"]')!;

    panel.scrollTop = 300;
    panel.dispatchEvent(new Event('scroll'));
    await act(() => router.navigate('/infra?filter=a'));
    expect(panel.scrollTop).toBe(300);

    panel.dispatchEvent(new Event('scroll'));
    await act(() => router.navigate('/'));
    expect(panel.scrollTop).toBe(0);

    await act(() => router.navigate(-1));
    await waitFor(() => expect(panel.scrollTop).toBe(300));
  });

  const panelOf = () => document.querySelector<HTMLElement>('[data-slot="sidebar-inset"]')!;

  it('returns to the offset after a search param changed without scrolling', async () => {
    const { router } = renderApp({ modules, route: '/infra' });
    await screen.findByTestId('breadcrumbs');
    const panel = panelOf();
    panel.scrollTop = 300;
    panel.dispatchEvent(new Event('scroll'));
    // Selecting a node of a topology does this.
    await act(() => router.navigate('/infra?node=x', { replace: true }));
    await act(() => router.navigate('/notes'));
    expect(panel.scrollTop).toBe(0);
    await act(() => router.navigate(-1));
    expect(panel.scrollTop).toBe(300);
  });

  it('waits for a page that is still loading before it restores the offset', async () => {
    const observers = new Set<() => void>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly callback: () => void) {}
        observe = () => observers.add(this.callback);
        unobserve = () => {};
        disconnect = () => observers.delete(this.callback);
      },
    );
    const { router } = renderApp({ modules, route: '/infra' });
    await screen.findByTestId('breadcrumbs');
    const panel = panelOf();
    let offset = 0;
    let longest = 1000;
    Object.defineProperty(panel, 'scrollTop', {
      get: () => offset,
      set: (value: number) => {
        offset = Math.min(value, longest);
      },
    });
    panel.scrollTop = 300;
    panel.dispatchEvent(new Event('scroll'));
    await act(() => router.navigate('/notes'));

    longest = 50;
    await act(() => router.navigate(-1));
    // The clamped offset arrives as a scroll event, and the page writes a param of its own.
    panel.dispatchEvent(new Event('scroll'));
    await act(() => router.navigate('/infra?view=map', { replace: true }));
    expect(panel.scrollTop).toBe(50);

    longest = 1000;
    observers.forEach((resized) => resized());
    expect(panel.scrollTop).toBe(300);
    vi.unstubAllGlobals();
  });

  it('reads out the new page and leaves the focus in the sidebar', async () => {
    const { user } = renderApp({ modules: nestedModules, route: '/other' });
    const link = await screen.findByTestId('nav-tools-tools');
    const announcer = screen.getByTestId('route-announcer');
    expect(announcer).toHaveTextContent('');
    await user.click(link);

    await waitFor(() => expect(announcer).toHaveTextContent('Oakestra'));
    expect(link).toHaveFocus();
  });

  it('moves the focus into the page when the element that had it is gone', async () => {
    const { router } = renderApp({ modules: linkModules, route: '/list' });
    const link = await screen.findByRole('link', { name: 'Open it' });
    link.focus();
    await act(() => router.navigate('/detail'));
    expect(screen.getByTestId('page-content')).toHaveFocus();
    await waitFor(() =>
      expect(screen.getByTestId('route-announcer')).toHaveTextContent('Detail - Oakestra'),
    );
  });

  it('marks the sidebar as navigation', async () => {
    renderApp({ modules, route: '/infra' });
    const main = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(main).getByTestId('nav-demo-apps')).toBeVisible();
    const secondary = screen.getByRole('navigation', { name: 'Secondary' });
    expect(within(secondary).getByTestId('nav-demo-support')).toBeVisible();
  });

  it('shows breadcrumbs, the user menu and configured external links', async () => {
    renderApp({
      modules,
      route: '/infra',
      config: { grafanaUrl: 'https://grafana.example' },
    });

    expect(await screen.findByTestId('breadcrumbs')).toHaveTextContent('HomeInfrastructure');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(screen.getByTestId('user-menu')).toHaveTextContent('Admin');
    expect(screen.getByTestId('nav-external-grafana')).toHaveAttribute(
      'href',
      'https://grafana.example',
    );
    // Root organization: no badge.
    expect(screen.queryByTestId('organization-badge')).not.toBeInTheDocument();
  });

  it('spans the panel by default and leaves narrower widths to the page', async () => {
    const { router } = renderApp({ modules, route: '/infra' });
    const page = async (name: string) =>
      (await screen.findByRole('heading', { name })).closest('[data-slot=page]');
    expect(await page('Infrastructure')).toHaveAttribute('data-page-width', 'full');
    // jsdom computes no styles, so this checks the classes.
    expect(screen.getByTestId('page-content').className).not.toMatch(/max-w-/);

    await act(() => router.navigate('/notes'));
    expect(await page('Notes')).toHaveAttribute('data-page-width', 'readable');
  });

  it('lets the column shrink to the panel around a fill page', async () => {
    renderApp({ modules, route: '/infra' });
    // Classes only, the e2e suite measures the layout.
    expect(await screen.findByTestId('page-content')).toHaveClass(
      'md:has-data-[page-fill]:min-h-0',
    );
  });

  describe('nested nav items', () => {
    it('expands the parent on one of its pages and marks only the sub-item as current', async () => {
      renderApp({ modules: nestedModules, route: '/tools/logs', user: { username: 'alice' } });

      const logs = await screen.findByTestId('nav-tools-tools-logs');
      expect(logs).toHaveAttribute('href', '/tools/logs');
      expect(logs).toHaveAttribute('aria-current', 'page');
      expect(screen.getByTestId('nav-tools-tools')).not.toHaveAttribute('aria-current');
      expect(screen.getByTestId('nav-tools-tools-overview')).not.toHaveAttribute('aria-current');
      expect(screen.getByTestId('nav-toggle-tools-tools')).toHaveAttribute('aria-expanded', 'true');
      // Sub-items are filtered by role like top-level items.
      expect(screen.queryByTestId('nav-tools-tools-audit')).not.toBeInTheDocument();
    });

    it('shows role-restricted sub-items to users holding the role', async () => {
      renderApp({ modules: nestedModules, route: '/tools', user: { username: 'Admin' } });
      expect(await screen.findByTestId('nav-tools-tools-audit')).toBeVisible();
      // On the parent's own path the "Overview" sub-item is the current page, not the parent.
      expect(screen.getByTestId('nav-tools-tools-overview')).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    it('stays collapsed elsewhere and opens when the route enters it', async () => {
      const { user } = renderApp({ modules: nestedModules, route: '/other' });

      const toggle = await screen.findByTestId('nav-toggle-tools-tools');
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('nav-tools-tools-logs')).not.toBeInTheDocument();

      await user.click(screen.getByTestId('nav-tools-tools'));
      expect(await screen.findByRole('heading', { name: 'Tools' })).toBeVisible();
      expect(toggle).toHaveAttribute('aria-expanded', 'true');

      await user.click(screen.getByTestId('nav-tools-tools-logs'));
      expect(await screen.findByRole('heading', { name: 'Logs' })).toBeVisible();
    });

    it('marks the parent as current when the user collapses it on a sub-page', async () => {
      const { user } = renderApp({ modules: nestedModules, route: '/tools/logs' });

      const toggle = await screen.findByTestId('nav-toggle-tools-tools');
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('nav-tools-tools-logs')).not.toBeInTheDocument();
      expect(screen.getByTestId('nav-tools-tools')).toHaveAttribute('aria-current', 'page');

      // Navigating within the entry does not reopen what the user closed.
      await user.click(screen.getByTestId('nav-tools-tools'));
      expect(await screen.findByRole('heading', { name: 'Tools' })).toBeVisible();
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });

    it('renders sub-items as a list inside the parent item', async () => {
      renderApp({ modules: nestedModules, route: '/tools' });
      const parent = (await screen.findByTestId('nav-tools-tools')).closest('li');
      expect(parent).not.toBeNull();
      const links = within(parent as HTMLElement).getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(['Tools', 'Overview', 'Logs', 'Audit']);
    });
  });

  describe('nav badges', () => {
    const flopsSource = {
      kind: 'addon' as const,
      id: 'flops',
      label: 'addon "flops"',
      addon: { addonId: 'flops', version: '1.0.0', basePath: '/addons/flops' },
    };

    // Reads what an addon badge relies on: its own context and the shared query client.
    function QueuedJobs() {
      const basePath = useAddonBasePath();
      const jobs = useQuery({ queryKey: ['flops', 'queued'], queryFn: () => Promise.resolve(3) });
      return jobs.data ? <span title={basePath}>{jobs.data}</span> : null;
    }

    function register(services: AppServices, items: readonly NavItem[]) {
      act(() => services.contributions.getState().register(flopsSource, { 'nav.items': items }));
    }

    it('renders badges of items and sub-items inside the addon context', async () => {
      const { services } = renderApp({ modules, route: '/addons/flops/jobs' });
      register(services, [
        { id: 'alerts', label: 'Alerts', path: 'alerts', badge: () => <span>7</span> },
        {
          id: 'main',
          label: 'FLOps',
          path: '',
          badge: () => <span>!</span>,
          children: [
            { id: 'jobs', label: 'Jobs', path: 'jobs', badge: QueuedJobs },
            { id: 'quiet', label: 'Quiet', path: 'quiet', badge: () => null },
          ],
        },
      ]);

      expect(await screen.findByTestId('nav-badge-flops-alerts')).toHaveTextContent('7');
      expect(screen.getByTestId('nav-badge-flops-main')).toHaveTextContent('!');
      const jobs = await screen.findByTestId('nav-badge-flops-main-jobs');
      await waitFor(() => expect(jobs).toHaveTextContent('3'));
      expect(within(jobs).getByTitle('/addons/flops')).toBeInTheDocument();
      // jsdom ignores the `empty:hidden` class, so this only checks the box stays empty.
      expect(screen.getByTestId('nav-badge-flops-main-quiet')).toBeEmptyDOMElement();
      expect(screen.getByTestId('nav-flops-main-quiet')).toBeVisible();
    });

    it('hides a badge that throws and keeps the rest of the sidebar', async () => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const Broken = () => {
        throw new Error('kaputt');
      };
      const { services } = renderApp({ modules, route: '/addons/flops/jobs' });
      register(services, [
        { id: 'alerts', label: 'Alerts', path: 'alerts', badge: Broken },
        {
          id: 'main',
          label: 'FLOps',
          path: '',
          children: [{ id: 'jobs', label: 'Jobs', path: 'jobs', badge: Broken }],
        },
      ]);

      expect(await screen.findByTestId('nav-flops-alerts')).toBeVisible();
      expect(screen.getByTestId('nav-flops-main-jobs')).toBeVisible();
      expect(screen.getByTestId('nav-badge-flops-alerts')).toBeEmptyDOMElement();
      expect(screen.getByTestId('nav-badge-flops-main-jobs')).toBeEmptyDOMElement();
      expect(screen.queryByTestId('contribution-error')).not.toBeInTheDocument();
      expect(screen.getByTestId('nav-demo-apps')).toBeVisible();
      expect(errors).toHaveBeenCalledWith(
        '[addon:flops] Badge of Alerts crashed',
        expect.objectContaining({ message: 'kaputt' }),
      );
    });
  });

  describe('addon pages', () => {
    const Page = ({ name }: { name: string }) => <h1>{name}</h1>;

    function loadFlops(registry: AddonRegistry) {
      act(() =>
        setEntry(registry, {
          name: 'flops',
          version: '1.0.0',
          sdk: '^0.1.0',
          entry: 'http://x/mf-manifest.json',
          origin: 'manager',
          basePath: '/addons/flops',
          state: 'loaded',
          definition: {
            label: 'FLOps',
            routes: [
              { index: true, Component: () => <Page name="FLOps home" /> },
              {
                path: 'jobs',
                crumb: 'Jobs',
                children: [
                  { index: true, Component: () => <Page name="All jobs" /> },
                  { path: ':jobId', crumb: 'Job', Component: () => <Page name="One job" /> },
                ],
              },
              {
                path: 'settings',
                crumb: 'Settings',
                roles: ['Admin'],
                Component: () => <Page name="FLOps settings" />,
              },
            ],
          },
        }),
      );
    }

    it('shows the addon id until the addon is loaded, then its label and route crumbs', async () => {
      const { services, user } = renderApp({ modules, route: '/addons/flops/jobs/7' });

      const breadcrumbs = await screen.findByTestId('breadcrumbs');
      expect(breadcrumbs).toHaveTextContent(/^Homeflops$/);

      loadFlops(services.addons);
      expect(await screen.findByRole('heading', { name: 'One job' })).toBeVisible();
      expect(breadcrumbs).toHaveTextContent(/^HomeFLOpsJobsJob$/);
      expect(within(breadcrumbs).getByRole('link', { name: 'FLOps' })).toHaveAttribute(
        'href',
        '/addons/flops',
      );
      expect(within(breadcrumbs).getByRole('link', { name: 'Jobs' })).toHaveAttribute(
        'href',
        '/addons/flops/jobs',
      );

      // jsdom applies no container query, so the short form of the trail is there as well.
      await user.click(
        within(breadcrumbs).getByRole('button', { name: 'Show the levels in between' }),
      );
      const levels = await screen.findAllByRole('menuitem');
      expect(levels.map((level) => level.getAttribute('href'))).toEqual([
        '/addons/flops',
        '/addons/flops/jobs',
      ]);
      await user.keyboard('{Escape}');

      await user.click(within(breadcrumbs).getByRole('link', { name: 'Jobs' }));
      expect(await screen.findByRole('heading', { name: 'All jobs' })).toBeVisible();
      expect(screen.getByTestId('breadcrumbs')).toHaveTextContent(/^HomeFLOpsJobs$/);

      await user.click(
        within(screen.getByTestId('breadcrumbs')).getByRole('link', { name: 'FLOps' }),
      );
      expect(await screen.findByRole('heading', { name: 'FLOps home' })).toBeVisible();
      expect(screen.getByTestId('breadcrumbs')).toHaveTextContent(/^HomeFLOps$/);
    });

    it('denies a role-restricted addon route with the shell 403 page', async () => {
      const { services } = renderApp({
        modules,
        route: '/addons/flops/settings',
        user: { username: 'alice' },
      });
      loadFlops(services.addons);

      expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeVisible();
      expect(screen.getByTestId('route-error')).toHaveTextContent(
        'You do not have permission to view this page.',
      );
      expect(screen.queryByRole('heading', { name: 'FLOps settings' })).not.toBeInTheDocument();
      // The 403 replaces only the addon page: the layout and its breadcrumb trail stay.
      expect(screen.getByTestId('breadcrumbs')).toHaveTextContent(/^HomeFLOpsSettings$/);
    });

    it('opens a role-restricted addon route for users holding the role', async () => {
      const { services } = renderApp({ modules, route: '/addons/flops/settings' });
      loadFlops(services.addons);
      expect(await screen.findByRole('heading', { name: 'FLOps settings' })).toBeVisible();
    });
  });

  // The rail at the sidebar's edge has the same name; this is the button in the header.
  const sidebarTrigger = () =>
    document.querySelector<HTMLElement>('[data-slot="sidebar-trigger"]')!;

  describe('the Addons group', () => {
    const remoteSource = (id: string, displayName: string): ContributionSource => ({
      kind: 'addon',
      id,
      label: `addon "${id}"`,
      remote: true,
      displayName,
      version: '1.0.0',
      addon: { addonId: id, version: '1.0.0', basePath: `/addons/${id}` },
    });

    function registerRemote(
      services: AppServices,
      id: string,
      label: string,
      group?: NavItem['group'],
    ) {
      act(() =>
        services.contributions.getState().register(remoteSource(id, label), {
          'nav.items': [{ id: 'main', label, path: '', group, order: 1 }],
        }),
      );
    }

    function addonGroup() {
      return screen
        .getByTestId('nav-group-toggle-addons')
        .closest('[data-slot="sidebar-group"]') as HTMLElement;
    }

    function renderWithAddons(route = '/infra') {
      const result = renderApp({ modules, route });
      registerRemote(result.services, 'zebra', 'Zebra', 'main');
      registerRemote(result.services, 'flops', 'FLOps', 'management');
      return result;
    }

    it('takes every remote addon, whatever group it asks for, sorted A to Z', async () => {
      renderWithAddons();
      const toggle = await screen.findByTestId('nav-group-toggle-addons');
      expect(toggle).toHaveTextContent('Addons');
      const links = within(addonGroup()).getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(['FLOps', 'Zebra']);
      expect(screen.getByTestId('nav-zebra-main').closest('[data-tour]')).toHaveAttribute(
        'data-tour',
        'nav-group-addons',
      );
    });

    it('folds away with its label and remembers that across a reload', async () => {
      const { user, unmount } = renderWithAddons();
      const toggle = await screen.findByTestId('nav-group-toggle-addons');
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const controls = toggle.getAttribute('aria-controls');
      expect(controls).toBeTruthy();
      expect(document.getElementById(controls!)).toContainElement(
        screen.getByTestId('nav-flops-main'),
      );

      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('nav-flops-main')).not.toBeInTheDocument();

      unmount();
      renderWithAddons();
      const again = await screen.findByTestId('nav-group-toggle-addons');
      expect(again).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('nav-flops-main')).not.toBeInTheDocument();

      again.focus();
      await user.keyboard('{Enter}');
      expect(again).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByTestId('nav-flops-main')).toBeVisible();
    });

    it('opens on one of its pages without overwriting the remembered choice', async () => {
      const first = renderWithAddons();
      await first.user.click(await screen.findByTestId('nav-group-toggle-addons'));
      first.unmount();

      const { router } = renderWithAddons('/addons/flops');
      expect(await screen.findByTestId('nav-group-toggle-addons')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(screen.getByTestId('nav-flops-main')).toHaveAttribute('aria-current', 'page');
      // Leaving the group does not snap it shut under the user.
      await act(() => router.navigate('/infra'));
      expect(screen.getByTestId('nav-group-toggle-addons')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
    });

    it('lists its items in the icon rail even when folded away', async () => {
      const { user } = renderWithAddons();
      await user.click(await screen.findByTestId('nav-group-toggle-addons'));
      expect(screen.queryByTestId('nav-flops-main')).not.toBeInTheDocument();

      await user.click(sidebarTrigger());
      expect(screen.getByTestId('nav-flops-main')).toBeInTheDocument();
      expect(screen.getByTestId('nav-group-toggle-addons')).toBeDisabled();
    });

    it('holds the place of an addon that is still loading', async () => {
      const { services } = renderWithAddons();
      const loading = {
        name: 'mapper',
        version: '1.0.0',
        sdk: '^0.1.0',
        entry: 'http://x/mf-manifest.json',
        origin: 'manager' as const,
        basePath: '/addons/mapper',
      };
      act(() => setEntry(services.addons, { ...loading, state: 'loading' }));
      act(() =>
        setEntry(services.addons, {
          ...loading,
          name: 'broken',
          state: 'failed',
          reason: 'unreachable',
          error: 'x',
        }),
      );

      const placeholder = await screen.findByTestId('nav-loading-mapper');
      expect(placeholder).toHaveTextContent('Loading mapper');
      expect(screen.queryByTestId('nav-loading-broken')).not.toBeInTheDocument();
      const rows = within(addonGroup()).getAllByRole('listitem');
      expect(rows.map((row) => row.textContent)).toEqual(['FLOps', 'Loading mapper', 'Zebra']);

      act(() => setEntry(services.addons, { ...loading, state: 'loaded', definition: {} }));
      registerRemote(services, 'mapper', 'Mapper');
      expect(await screen.findByTestId('nav-mapper-main')).toBeVisible();
      expect(screen.queryByTestId('nav-loading-mapper')).not.toBeInTheDocument();
      expect(
        within(addonGroup())
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['FLOps', 'Mapper', 'Zebra']);
    });
  });

  describe('the sidebar', () => {
    const sidebar = () => document.querySelector('[data-slot="sidebar"]');

    it('remembers whether it was collapsed to the icon rail', async () => {
      const { user, unmount } = renderApp({ modules, route: '/infra' });
      await screen.findByTestId('nav-demo-apps');
      expect(sidebar()).toHaveAttribute('data-state', 'expanded');

      await user.click(sidebarTrigger());
      expect(sidebar()).toHaveAttribute('data-state', 'collapsed');

      unmount();
      const again = renderApp({ modules, route: '/infra' });
      await screen.findByTestId('nav-demo-apps');
      expect(sidebar()).toHaveAttribute('data-state', 'collapsed');

      // The keyboard shortcut goes through the same state.
      await again.user.keyboard('{Control>}b{/Control}');
      expect(sidebar()).toHaveAttribute('data-state', 'expanded');
      again.unmount();
      renderApp({ modules, route: '/infra' });
      await screen.findByTestId('nav-demo-apps');
      expect(sidebar()).toHaveAttribute('data-state', 'expanded');
    });
  });
});
