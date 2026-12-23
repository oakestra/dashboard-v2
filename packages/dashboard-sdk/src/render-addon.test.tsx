import '@testing-library/jest-dom/vitest';
import { useQuery } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { lazy } from 'react';
import { Link, Outlet, useParams } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useAddonClient } from './addon-client';
import type { AddonCrumbProps, AddonDefinition } from './define-addon';
import { useAddonContext, useAddonPath, useAddonQueryKey } from './hooks';
import { Slot } from './slot';
import { createFakeBackend, json, renderAddon } from './testing';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Pools() {
  const addonPath = useAddonPath();
  const key = useAddonQueryKey();
  const client = useAddonClient();
  const { data } = useQuery({
    queryKey: key('pools'),
    queryFn: () => client.get<string[]>('/pools'),
  });
  return (
    <>
      <h1>Pools</h1>
      <p>{data?.join(', ') ?? 'loading'}</p>
      <Link to={addonPath('pools', 'a/b')}>open</Link>
      <Link to="/applications?new=1">leave</Link>
      <Slot point="home.widgets" empty="no widgets" />
    </>
  );
}

const Pool = () => <h1>Pool {useParams().poolId}</h1>;
const PoolCrumb = ({ params }: AddonCrumbProps) => (
  <>
    Pool {params.poolId} of {useAddonContext().addonId}
  </>
);
const Settings = lazy(() => Promise.resolve({ default: () => <h1>Settings</h1> }));
const Broken = (): never => {
  throw new Error('boom');
};
const Fine = () => <p>fine</p>;

const addon: AddonDefinition = {
  label: 'Node pools',
  routes: [
    { index: true, Component: Pools },
    { path: 'pools/:poolId', Component: Pool, crumb: PoolCrumb },
    {
      path: 'admin',
      roles: ['Admin'],
      crumb: 'Admin',
      Component: () => (
        <section aria-label="Admin area">
          <Outlet />
        </section>
      ),
      children: [{ path: 'settings', crumb: 'Settings', Component: Settings }],
    },
    { path: 'broken', Component: Broken },
    { path: 'broken-crumb/:id', Component: Fine, crumb: Broken },
  ],
};

const backend = () => createFakeBackend({ 'GET /pools': () => json(['edge', 'core']) });
const crumbs = () =>
  within(screen.getByRole('navigation', { name: 'breadcrumb' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('renderAddon', () => {
  it('opens the index route with the backend of the test, without naming the addon', async () => {
    const { addon: context } = renderAddon(addon, { backend: backend() });
    expect(await screen.findByText('edge, core')).toBeVisible();
    expect(crumbs()).toEqual(['Node pools']);
    expect(context).toMatchObject({ addonId: 'test-addon', basePath: '/addons/test-addon' });
  });

  it('follows links between pages, with params and crumbs', async () => {
    renderAddon(addon, { backend: backend() });
    fireEvent.click(screen.getByRole('link', { name: 'open' }));
    expect(await screen.findByRole('heading', { name: 'Pool a/b' })).toBeVisible();
    expect(crumbs()).toEqual(['Node pools', 'Pool a/b of test-addon']);
    fireEvent.click(screen.getByRole('link', { name: 'Node pools' }));
    expect(await screen.findByRole('heading', { name: 'Pools' })).toBeVisible();
  });

  it('shows where a link out of the addon leads', async () => {
    renderAddon(addon, { backend: backend() });
    fireEvent.click(screen.getByRole('link', { name: 'leave' }));
    expect(await screen.findByText('Outside the addon: /applications?new=1')).toBeVisible();
  });

  it('opens lazy pages below their layout for a user with the role', async () => {
    renderAddon(addon, {
      route: 'admin/settings?tab=1',
      user: { username: 'alice', roles: ['Admin'] },
    });
    expect(screen.getByTestId('addon-loading')).toBeInTheDocument();
    const area = await screen.findByRole('region', { name: 'Admin area' });
    expect(within(area).getByRole('heading', { name: 'Settings' })).toBeVisible();
    expect(crumbs()).toEqual(['Node pools', 'Admin', 'Settings']);
  });

  it.each([undefined, null])('guards child routes with the roles of the parent (%s)', (user) => {
    renderAddon(addon, { route: 'admin/settings', user });
    expect(screen.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Admin area' })).toBeNull();
    expect(crumbs()).toEqual(['Node pools', 'Admin']);
  });

  it('says when no route matches', () => {
    renderAddon(addon, { route: 'nope' });
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });

  it('mounts at another base path and takes absolute routes', () => {
    renderAddon(addon, {
      addon: { addonId: 'local--pools', basePath: '/pools' },
      route: '/pools/pools/7',
    });
    expect(screen.getByRole('heading', { name: 'Pool 7' })).toBeVisible();
    expect(crumbs()).toEqual(['Node pools', 'Pool 7 of local--pools']);
  });

  it('rejects a definition the dashboard rejects', () => {
    expect(() => renderAddon({ routes: [{ path: '/abs', Component: Fine }] })).toThrow(
      /relative to the addon base path/,
    );
  });

  it('serves the contributions of the addon itself and of other addons', () => {
    const Where = () => <p>widget of {useAddonContext().addonId}</p>;
    renderAddon(
      {
        ...addon,
        contributions: { 'home.widgets': [{ id: 'w', title: 'Own', component: Where }] },
      },
      {
        backend: backend(),
        contributions: { 'home.widgets': [{ id: 'w', title: 'Other', component: Where }] },
      },
    );
    expect(screen.getByText('widget of test-addon')).toBeVisible();
    expect(screen.getByText('widget of other-addon')).toBeVisible();
  });

  it('hands a crash of a page or a crumb to the test', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderAddon(addon, { route: 'broken' })).toThrow(/"Page" crashed.*boom/);
    cleanup();
    expect(() => renderAddon(addon, { route: 'broken-crumb/7' })).toThrow(/Breadcrumb.*boom/);
  });

  it('isolates crashes like the dashboard when asked to, and clears them on another page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { crashes } = renderAddon(addon, {
      route: 'broken',
      onCrash: 'isolate',
      backend: backend(),
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Page from Node pools failed to render.');
    expect(crashes).toEqual([
      { label: 'Page', error: expect.objectContaining({ message: 'boom' }) as unknown },
    ]);
    cleanup();

    renderAddon(addon, { route: 'broken-crumb/a%20b', onCrash: 'isolate' });
    expect(crumbs()).toEqual(['Node pools', 'a b']);
    expect(screen.getByText('fine')).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'Node pools' }));
    await waitFor(() => expect(crumbs()).toEqual(['Node pools']));
  });
});
