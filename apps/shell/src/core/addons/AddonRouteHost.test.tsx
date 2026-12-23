import { useAddonBasePath, type AddonRoute, type CurrentUser } from '@oakestra/dashboard-sdk';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';

import { AuthSessionContext } from '../auth/auth-context';
import { PresetContext } from '../config/preset-context';
import { presetSchema } from '../config/preset';
import type { AuthSession } from '../auth/session';

import { createAddonRegistry, deleteEntries, setEntry, type AddonRegistry } from './addon-registry';
import { AddonRetryContext } from './addon-retry-context';
import { AddonRegistryContext } from './addon-registry-context';
import { AddonRouteHost } from './AddonRouteHost';

const base = {
  name: 'flops',
  version: '1.0.0',
  sdk: '^0.1.0',
  entry: 'http://x/mf-manifest.json',
  origin: 'manager' as const,
  basePath: '/addons/flops',
};

function Index() {
  return <p>flops home at {useAddonBasePath()}</p>;
}

function renderAt(path: string, registry: AddonRegistry, user: CurrentUser | null = null) {
  const router = createMemoryRouter(
    [
      {
        path: '/addons/:addonId/*',
        element: <AddonRouteHost forbidden={<p data-testid="forbidden">Access denied</p>} />,
      },
    ],
    { initialEntries: [path] },
  );
  // The host only reads the user from the session store.
  const session = { store: createStore(() => ({ user })) } as unknown as AuthSession;
  const view = render(
    <AuthSessionContext.Provider value={session}>
      <AddonRegistryContext.Provider value={registry}>
        <RouterProvider router={router} />
      </AddonRegistryContext.Provider>
    </AuthSessionContext.Provider>,
  );
  return { ...view, router };
}

const alice: CurrentUser = {
  username: 'alice',
  roles: ['Application_Provider'],
  organization: null,
};
const admin: CurrentUser = { username: 'Admin', roles: ['Admin'], organization: null };

function loaded(registry: AddonRegistry, routes: AddonRoute[], label?: string) {
  setEntry(registry, {
    ...base,
    state: 'loaded',
    definition: { ...(label ? { label } : {}), routes },
  });
}

function Admin() {
  return <p>admin page</p>;
}

function Layout() {
  return (
    <section>
      <p>layout</p>
      <Outlet />
    </section>
  );
}

describe('<AddonRouteHost>', () => {
  it('waits for the first /ui-addons response before declaring an addon unknown', () => {
    const registry = createAddonRegistry();
    renderAt('/addons/flops', registry);
    expect(screen.getByTestId('addon-loading')).toBeInTheDocument();

    act(() => registry.setState({ availability: 'available' }));
    expect(screen.getByTestId('addon-not-found')).toHaveTextContent('No dashboard UI for "flops"');
    expect(screen.getByRole('link', { name: 'Back to start' })).toHaveAttribute('href', '/');
    // Not signed in as an admin here, so no link into the admin-only addon manager.
    expect(screen.queryByRole('link', { name: 'Manage addons' })).toBeNull();
  });

  it('renders the addon routes with its base path', async () => {
    const registry = createAddonRegistry();
    setEntry(registry, {
      ...base,
      state: 'loaded',
      definition: { routes: [{ index: true, Component: Index }] },
    });
    renderAt('/addons/flops', registry);
    expect(await screen.findByText('flops home at /addons/flops')).toBeInTheDocument();
  });

  it('renders a fixed addon at its mount with the mount as base path', async () => {
    const registry = createAddonRegistry();
    setEntry(registry, {
      ...base,
      origin: 'preset',
      basePath: '/flops',
      state: 'loaded',
      definition: { routes: [{ index: true, Component: Index }] },
    });
    const router = createMemoryRouter(
      [{ path: '/flops/*', element: <AddonRouteHost addonId="flops" forbidden={null} /> }],
      { initialEntries: ['/flops'] },
    );
    render(
      <AddonRegistryContext.Provider value={registry}>
        <RouterProvider router={router} />
      </AddonRegistryContext.Provider>,
    );
    expect(await screen.findByText('flops home at /flops')).toBeInTheDocument();
  });

  it('redirects /addons/<name> to the mount, keeping the rest of the path and the search', async () => {
    const registry = createAddonRegistry();
    setEntry(registry, {
      ...base,
      origin: 'preset',
      basePath: '/flops',
      state: 'loaded',
      definition: { routes: [{ path: 'jobs/:id', Component: Index }] },
    });
    const router = createMemoryRouter(
      [
        { path: '/addons/:addonId/*', element: <AddonRouteHost forbidden={null} /> },
        { path: '/flops/*', element: <AddonRouteHost addonId="flops" forbidden={null} /> },
      ],
      { initialEntries: ['/addons/flops/jobs/7?tab=logs'] },
    );
    render(
      <AddonRegistryContext.Provider value={registry}>
        <RouterProvider router={router} />
      </AddonRegistryContext.Provider>,
    );
    expect(await screen.findByText('flops home at /flops')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/flops/jobs/7');
    expect(router.state.location.search).toBe('?tab=logs');
  });

  it('keeps encoded characters of the rest of the path when redirecting to the mount', async () => {
    const registry = createAddonRegistry();
    setEntry(registry, {
      ...base,
      origin: 'preset',
      basePath: '/flops',
      state: 'loaded',
      definition: { routes: [{ path: 'jobs/:id', Component: Index }] },
    });
    const router = createMemoryRouter(
      [
        { path: '/addons/:addonId/*', element: <AddonRouteHost forbidden={null} /> },
        { path: '/flops/*', element: <AddonRouteHost addonId="flops" forbidden={null} /> },
      ],
      { initialEntries: ['/addons/flops/jobs/a%3Fb%23c%2Fd?tab=1#top'] },
    );
    render(
      <AddonRegistryContext.Provider value={registry}>
        <RouterProvider router={router} />
      </AddonRegistryContext.Provider>,
    );
    await screen.findByText('flops home at /flops');
    expect(router.state.location.pathname).toBe('/flops/jobs/a%3Fb%23c%2Fd');
    expect(router.state.location.search).toBe('?tab=1');
    expect(router.state.location.hash).toBe('#top');
  });

  it('says an unknown addon is not found, not unreachable, when discovery is off', () => {
    const registry = createAddonRegistry();
    registry.setState({ availability: 'disabled' });
    renderAt('/addons/nope', registry);
    expect(screen.getByTestId('addon-not-found')).toBeVisible();
    expect(screen.queryByTestId('addons-unavailable')).toBeNull();
  });

  it('only links to the addon manager when the preset keeps it', () => {
    const registry = createAddonRegistry();
    registry.setState({ availability: 'available' });
    const { unmount } = renderAt('/addons/flops', registry, admin);
    expect(screen.getByRole('link', { name: 'Manage addons' })).toBeVisible();
    unmount();

    const preset = presetSchema.parse({ modules: ['overview'] });
    const router = createMemoryRouter(
      [{ path: '/addons/:addonId/*', element: <AddonRouteHost forbidden={null} /> }],
      { initialEntries: ['/addons/flops'] },
    );
    const session = { store: createStore(() => ({ user: admin })) } as unknown as AuthSession;
    render(
      <PresetContext.Provider value={preset}>
        <AuthSessionContext.Provider value={session}>
          <AddonRegistryContext.Provider value={registry}>
            <RouterProvider router={router} />
          </AddonRegistryContext.Provider>
        </AuthSessionContext.Provider>
      </PresetContext.Provider>,
    );
    expect(screen.getByTestId('addon-not-found')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Manage addons' })).toBeNull();
  });

  it('renders a known addon while the addons manager is unavailable', async () => {
    const registry = createAddonRegistry();
    registry.setState({ availability: 'unavailable' });
    loaded(registry, [{ index: true, Component: Index }]);
    renderAt('/addons/flops', registry);
    expect(await screen.findByText(/flops home/)).toBeInTheDocument();
    expect(screen.queryByTestId('addons-unavailable')).toBeNull();
  });

  it('shows a not-found page for unknown addon subpaths', async () => {
    const registry = createAddonRegistry();
    setEntry(registry, { ...base, state: 'loaded', definition: { routes: [] } });
    renderAt('/addons/flops/nope', registry);
    expect(await screen.findByTestId('addon-page-not-found')).toBeInTheDocument();
  });

  it('switches to "disabled" when the addon is removed while its page is open', async () => {
    const registry = createAddonRegistry();
    setEntry(registry, {
      ...base,
      state: 'loaded',
      definition: { routes: [{ index: true, Component: Index }] },
    });
    renderAt('/addons/flops', registry);
    await screen.findByText(/flops home/);

    act(() => deleteEntries(registry, ['flops']));
    expect(screen.getByTestId('addon-disabled')).toBeInTheDocument();
  });

  it('shows why an addon failed or is incompatible', () => {
    const registry = createAddonRegistry();
    setEntry(registry, { ...base, state: 'failed', reason: 'unreachable', error: 'manifest 502' });
    const { unmount } = renderAt('/addons/flops', registry);
    expect(screen.getByTestId('addon-failed')).toHaveTextContent('manifest 502');
    unmount();

    setEntry(registry, { ...base, state: 'incompatible', error: 'needs SDK ^2.0.0' });
    renderAt('/addons/flops', registry);
    expect(screen.getByTestId('addon-incompatible')).toHaveTextContent('needs SDK ^2.0.0');
  });

  // entries.constructor is Object's constructor, which used to redirect to itself forever.
  it.each(['constructor', 'toString', '__proto__'])('knows no addon called %s', (name) => {
    const registry = createAddonRegistry();
    registry.setState({ availability: 'available' });
    const { router } = renderAt(`/addons/${name}`, registry);
    expect(screen.getByTestId('addon-not-found')).toBeVisible();
    expect(router.state.location.pathname).toBe(`/addons/${name}`);
  });

  describe('recovering from a failure', () => {
    const renderFailed = (extra: { reloadRequired?: boolean; origin?: 'linked' }) => {
      const registry = createAddonRegistry();
      setEntry(registry, { ...base, state: 'failed', reason: 'timeout', error: 'x', ...extra });
      const retry = vi.fn();
      const router = createMemoryRouter(
        [{ path: '/addons/:addonId/*', element: <AddonRouteHost forbidden={null} /> }],
        { initialEntries: ['/addons/flops'] },
      );
      render(
        <AddonRegistryContext.Provider value={registry}>
          <AddonRetryContext.Provider value={retry}>
            <RouterProvider router={router} />
          </AddonRetryContext.Provider>
        </AddonRegistryContext.Provider>,
      );
      return retry;
    };

    it('tries again on request', () => {
      const retry = renderFailed({});
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(retry).toHaveBeenCalledWith('flops');
    });

    it('offers a reload when this page cannot run the code again', () => {
      renderFailed({ reloadRequired: true });
      expect(screen.getByRole('button', { name: 'Reload page' })).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    });

    it('offers nothing for a linked addon', () => {
      renderFailed({ origin: 'linked' });
      expect(screen.queryByRole('button')).toBeNull();
    });
  });

  describe('roles', () => {
    const routes: AddonRoute[] = [
      { index: true, Component: Index },
      { path: 'settings', roles: ['Admin'], Component: Admin },
      {
        path: 'admin',
        roles: ['Admin'],
        children: [{ path: 'jobs', Component: Admin }],
      },
      {
        path: 'tools',
        Component: Layout,
        children: [{ path: 'secret', roles: ['Admin', 'Organization_Admin'], Component: Admin }],
      },
      { path: 'public', roles: [], Component: Admin },
    ];

    it('shows the forbidden page to users without one of the roles', async () => {
      const registry = createAddonRegistry();
      loaded(registry, routes);
      renderAt('/addons/flops/settings', registry, alice);
      expect(await screen.findByTestId('forbidden')).toBeInTheDocument();
      expect(screen.queryByText('admin page')).toBeNull();
    });

    it('denies anonymous users and lets users with a role in', async () => {
      const registry = createAddonRegistry();
      loaded(registry, routes);
      const { unmount } = renderAt('/addons/flops/settings', registry, null);
      expect(await screen.findByTestId('forbidden')).toBeInTheDocument();
      unmount();

      renderAt('/addons/flops/settings', registry, admin);
      expect(await screen.findByText('admin page')).toBeInTheDocument();
      expect(screen.queryByTestId('forbidden')).toBeNull();
    });

    it("guards child routes with the parent's roles", async () => {
      const registry = createAddonRegistry();
      loaded(registry, routes);
      renderAt('/addons/flops/admin/jobs', registry, alice);
      expect(await screen.findByTestId('forbidden')).toBeInTheDocument();
      expect(screen.queryByText('admin page')).toBeNull();
    });

    it('denies a child route inside the layout of an open parent', async () => {
      const registry = createAddonRegistry();
      loaded(registry, routes);
      renderAt('/addons/flops/tools/secret', registry, alice);
      expect(await screen.findByTestId('forbidden')).toBeInTheDocument();
      expect(screen.getByText('layout')).toBeInTheDocument();
    });

    it('treats an empty role list as public', async () => {
      const registry = createAddonRegistry();
      loaded(registry, routes);
      renderAt('/addons/flops/public', registry, null);
      expect(await screen.findByText('admin page')).toBeInTheDocument();
    });
  });

  it('names the addon by its label once it is loaded', async () => {
    const registry = createAddonRegistry();
    loaded(registry, [], 'FLOps');
    renderAt('/addons/flops/nope', registry);
    expect(await screen.findByTestId('addon-page-not-found')).toHaveTextContent(
      'FLOps has no page at this address.',
    );
  });

  it('leaves a crashed page behind when the URL changes to another route of the addon', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Broken(): never {
      throw new Error('kaputt');
    }
    const registry = createAddonRegistry();
    registry.setState({ availability: 'available' });
    loaded(registry, [
      { index: true, Component: Index },
      { path: 'broken', Component: Broken },
    ]);
    const router = renderAt('/addons/flops/broken', registry).router;

    expect(screen.getByTestId('contribution-error')).toHaveTextContent(
      'Page from flops failed to render.',
    );

    await act(() => router.navigate('/addons/flops'));
    expect(screen.queryByTestId('contribution-error')).toBeNull();
    expect(screen.getByText('flops home at /addons/flops')).toBeInTheDocument();
  });
});
