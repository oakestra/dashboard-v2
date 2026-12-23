import type { Contributions } from '@oakestra/dashboard-sdk';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { linkedAddons } from '../app/modules';
import { addonSource } from '../core/addons/ui-addons';
import { mockStore } from '../test/msw';
import { renderApp } from '../test/render';

function activeCluster() {
  return mockStore.data.clusters.find((cluster) => cluster.active)!;
}

describe('infrastructure cluster page (linked addon)', () => {
  it('shows the stats, charts, capabilities and location of a cluster', async () => {
    const cluster = activeCluster();
    renderApp({
      linked: linkedAddons,
      route: `/infrastructure/clusters/${cluster._id}`,
    });

    expect(await screen.findByRole('heading', { name: cluster.cluster_name })).toBeVisible();
    const stats = screen.getByTestId('cluster-stats');
    expect(within(stats).getByText('CPU usage')).toBeVisible();
    expect(within(stats).getByText('Memory usage')).toBeVisible();
    expect(screen.getByRole('figure', { name: 'CPU usage' })).toHaveTextContent(/latest \d/);
    expect(screen.getByRole('figure', { name: 'Memory usage' })).toHaveTextContent(/latest \d/);
    expect(screen.getByText('Runtime')).toBeVisible();
    expect(screen.getByText('runc')).toBeVisible();
    expect(await screen.findByLabelText('Cluster location')).toBeInTheDocument();
    expect(screen.getByTestId('breadcrumbs')).toHaveTextContent(
      `HomeInfrastructure${cluster.cluster_name}`,
    );
  });

  it('lists what runs on the cluster', async () => {
    const cluster = activeCluster();
    renderApp({ linked: linkedAddons, route: `/infrastructure/clusters/${cluster._id}` });

    const card = await screen.findByRole('region', { name: 'Running here' });
    const [link] = await within(card).findAllByRole('link', { name: /webshop \/ frontend/ });
    expect(link).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/applications\/\w+\/services\/\w+\/instances\/0$/),
    );
  });

  it('does not show fake zeros for a silent cluster', async () => {
    const silent = mockStore.data.clusters.find((cluster) => !cluster.active)!;
    renderApp({
      linked: linkedAddons,
      route: `/infrastructure/clusters/${silent._id}`,
    });

    const notice = await screen.findByTestId('cluster-notice');
    expect(notice).toHaveTextContent('This cluster is not reporting');
    expect(screen.queryByTestId('cluster-stats')).not.toBeInTheDocument();
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
    expect(screen.queryByText('No history yet')).not.toBeInTheDocument();
  });

  it('labels non-zero values of a silent cluster as last known', async () => {
    const silent = mockStore.data.clusters.find((cluster) => !cluster.active)!;
    Object.assign(silent, { cpu_percent: 31, memory_percent: 46, memory_in_mb: 17_696 });
    renderApp({
      linked: linkedAddons,
      route: `/infrastructure/clusters/${silent._id}`,
    });

    const notice = await screen.findByTestId('cluster-notice');
    expect(notice).toHaveTextContent('last known, not current');
    const stats = screen.getByTestId('cluster-stats');
    expect(within(stats).getByText('CPU usage, last known')).toBeVisible();
    expect(within(stats).getByText('Memory usage, last known')).toBeVisible();
    expect(within(stats).getByText(/available/)).toBeVisible();
    expect(within(stats).queryByText('Active nodes, last known')).not.toBeInTheDocument();
  });

  it('shows no values for a cluster that never reported', async () => {
    const silent = mockStore.data.clusters.find((cluster) => !cluster.active)!;
    delete silent.last_modified_timestamp;
    Object.assign(silent, { cpu_percent: 31 });
    renderApp({
      linked: linkedAddons,
      route: `/infrastructure/clusters/${silent._id}`,
    });

    expect(await screen.findByTestId('cluster-notice')).toHaveTextContent('not reported yet');
    expect(screen.getAllByText('Never reported')).toHaveLength(2);
    expect(screen.queryByTestId('cluster-stats')).not.toBeInTheDocument();
  });

  it('renders widgets contributed to cluster.widgets with the cluster id', async () => {
    const cluster = activeCluster();
    const { services } = renderApp({
      linked: linkedAddons,
      route: `/infrastructure/clusters/${cluster._id}`,
    });
    services.contributions.getState().register(
      { kind: 'core', id: 'probe', label: 'Probe' },
      {
        'cluster.widgets': [
          {
            id: 'probe-widget',
            title: 'Probe widget',
            component: ({ clusterId }) => <p>widget for {clusterId}</p>,
          },
        ],
      },
    );

    expect(await screen.findByText('Probe widget')).toBeVisible();
    expect(await screen.findByText(`widget for ${cluster._id}`)).toBeVisible();
  });

  it('has a menu only for contributed cluster.detail.actions', async () => {
    const cluster = activeCluster();
    const { services, user, router } = renderApp({
      linked: linkedAddons,
      route: `/infrastructure/clusters/${cluster._id}`,
    });
    await screen.findByRole('heading', { name: cluster.cluster_name });
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();

    const run = vi.fn((ctx: { clusterId: string; navigate: (path: string) => void }) =>
      ctx.navigate(`/addons/flops/clusters/${ctx.clusterId}`),
    );
    act(() =>
      services.contributions
        .getState()
        .register(
          addonSource(
            { name: 'flops', version: '1.2.0', basePath: '/addons/flops', origin: 'manager' },
            'Flops',
          ),
          {
            'cluster.detail.actions': [
              { id: 'drain', label: 'Drain', destructive: true, run },
              { id: 'scan', label: 'Scan', run, disabledReason: () => 'A scan is running' },
            ],
          },
        ),
    );

    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    const drain = await screen.findByRole('menuitem', { name: /Drain/ });
    expect(drain).toHaveAttribute('data-variant', 'destructive');
    expect(drain).toHaveTextContent('DrainFlopsv1.2.0');
    const scan = screen.getByRole('menuitem', { name: /Scan/ });
    expect(scan).toHaveAttribute('aria-disabled', 'true');
    expect(scan).toHaveTextContent('A scan is running');
    await user.click(drain);

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/addons/flops/clusters/${cluster._id}`),
    );
  });

  it('marks cluster widgets of remote addons, not those of first-party packages', async () => {
    const { services } = renderApp({
      linked: linkedAddons,
      route: `/infrastructure/clusters/${activeCluster()._id}`,
    });
    const widget = (id: string, title: string): Contributions => ({
      'cluster.widgets': [{ id, title, component: () => <p>{id} body</p> }],
    });
    act(() => {
      const registry = services.contributions.getState();
      registry.register(
        addonSource(
          { name: 'flops', version: '1.2.0', basePath: '/addons/flops', origin: 'manager' },
          'Flops',
        ),
        widget('remote', 'Remote widget'),
      );
      registry.register(
        addonSource(
          { name: 'first-party', version: '0.1.0', basePath: '/first-party', origin: 'linked' },
          'First party',
        ),
        widget('linked', 'Linked widget'),
      );
    });

    expect(await screen.findByText('remote body')).toBeVisible();
    expect(screen.getByText('linked body')).toBeVisible();
    const tags = document.querySelectorAll('[data-slot="source-tag"]');
    expect(tags).toHaveLength(1);
    expect(tags[0]).toHaveTextContent('Flopsv1.2.0');
  });

  it('shows a not-found state for an unknown cluster', async () => {
    renderApp({ linked: linkedAddons, route: '/infrastructure/clusters/nope' });

    expect(await screen.findByText('Cluster not found')).toBeVisible();
    expect(screen.getByRole('link', { name: /All clusters/ })).toHaveAttribute(
      'href',
      '/infrastructure',
    );
  });

  it('refuses Application_Provider users', async () => {
    renderApp({
      linked: linkedAddons,
      route: '/infrastructure/clusters/nope',
      user: { username: 'alice' },
    });

    expect(await screen.findByText(/403|not allowed|permission/i)).toBeVisible();
    expect(screen.queryByText('Cluster not found')).not.toBeInTheDocument();
  });
});
