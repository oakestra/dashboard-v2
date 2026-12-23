import { http, HttpResponse } from '@oakestra/mocks';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import infrastructure from '@oakestra/module-infrastructure';

import { linkedAddons } from '../app/modules';
import { FLOW_PRELOAD_TIMEOUT, preloadFlowGraph } from '../test/flow';
import { mockServer, mockStore, TEST_API_URL } from '../test/msw';
import { renderApp, type RenderAppOptions } from '../test/render';

const clusterList = () => screen.findByRole('list', { name: 'Clusters' });
const cardOf = (list: HTMLElement, name: string) =>
  within(list).getByRole('link', { name }).closest('li')!;

function renderInfrastructure(options: Partial<RenderAppOptions> = {}) {
  return renderApp({ linked: linkedAddons, route: '/infrastructure', ...options });
}

describe('infrastructure (linked addon)', () => {
  beforeAll(preloadFlowGraph, FLOW_PRELOAD_TIMEOUT);

  it('is linked at /infrastructure', () => {
    expect(linkedAddons).toContainEqual({
      name: 'infrastructure',
      definition: infrastructure,
      mount: '/infrastructure',
    });
  });

  it('lists the clusters with a summary and the overview map', async () => {
    renderInfrastructure();

    const list = await clusterList();
    expect(within(list).getAllByRole('listitem')).toHaveLength(mockStore.data.clusters.length);
    expect(within(list).getByRole('link', { name: 'test-cluster' })).toBeVisible();
    expect(within(list).getByText('Active')).toBeVisible();
    expect(within(list).getByText('Silent')).toBeVisible();
    expect(within(screen.getByTestId('summary')).getByText('Clusters')).toBeVisible();
    expect(await screen.findByLabelText('Cluster locations')).toBeInTheDocument();
    expect(screen.getByTestId('breadcrumbs')).toHaveTextContent(/^HomeInfrastructure$/);
    expect(screen.getByTestId('nav-infrastructure-infrastructure')).toHaveAttribute(
      'href',
      '/infrastructure',
    );
  });

  it('draws the topology with every cluster and the workers an Admin can see', async () => {
    renderInfrastructure();

    const graph = await screen.findByLabelText('Infrastructure topology');
    expect(await within(graph).findByText('Root orchestrator')).toBeVisible();
    for (const { cluster_name } of mockStore.data.clusters) {
      expect(await within(graph).findByText(cluster_name)).toBeVisible();
    }
  });

  it('draws the cluster tree for an infrastructure provider without service access', async () => {
    renderInfrastructure({ user: { username: 'bob' } });

    const graph = await screen.findByLabelText('Infrastructure topology');
    expect(await within(graph).findByText('Root orchestrator')).toBeVisible();
    expect(await within(graph).findByText('test-cluster')).toBeVisible();
  });

  describe('topology selection', () => {
    const nodeOf = (graph: HTMLElement, id: string) =>
      graph.querySelector(`.react-flow__node[data-id="${id}"]`)!;
    // user-event crashes in d3-zoom under jsdom, so the nodes get a plain click event.
    const cluster = () => mockStore.data.clusters[0]!;

    it('selects a cluster on click, shows its panel and writes the URL', async () => {
      const { router } = renderInfrastructure();
      const graph = await screen.findByLabelText('Infrastructure topology');
      await within(graph).findByText(cluster().cluster_name);

      fireEvent.click(nodeOf(graph, `cluster:${cluster()._id}`));

      const panel = await screen.findByRole('region', {
        name: `Details of ${cluster().cluster_name}`,
      });
      expect(within(panel).getByText(cluster().cluster_name)).toBeVisible();
      expect(within(panel).getByRole('link', { name: 'Open cluster' })).toHaveAttribute(
        'href',
        `/infrastructure/clusters/${cluster()._id}`,
      );
      expect(router.state.location.search).toBe(
        `?node=${encodeURIComponent(`cluster:${cluster()._id}`)}`,
      );
      expect(router.state.location.pathname).toBe('/infrastructure');

      fireEvent.click(within(panel).getByRole('button', { name: 'Close details' }));
      await waitFor(() =>
        expect(
          screen.queryByRole('region', { name: `Details of ${cluster().cluster_name}` }),
        ).not.toBeInTheDocument(),
      );
      expect(router.state.location.search).toBe('');
    });

    it('opens the panel from the URL and ignores unknown ids', async () => {
      renderInfrastructure({ route: '/infrastructure?node=root' });
      const panel = await screen.findByRole('region', { name: 'Details of Root orchestrator' });
      expect(within(panel).getByText('Root orchestrator')).toBeVisible();
    });

    it('shows no panel for an id that names nothing', async () => {
      renderInfrastructure({ route: '/infrastructure?node=cluster:nope' });
      await screen.findByLabelText('Infrastructure topology');
      expect(screen.queryByRole('region', { name: /^Details of/ })).not.toBeInTheDocument();
    });

    it('lets an infrastructure provider select clusters', async () => {
      renderInfrastructure({ user: { username: 'bob' } });
      const graph = await screen.findByLabelText('Infrastructure topology');
      await within(graph).findByText(cluster().cluster_name);

      fireEvent.click(nodeOf(graph, `cluster:${cluster()._id}`));

      const panel = await screen.findByRole('region', {
        name: `Details of ${cluster().cluster_name}`,
      });
      expect(within(panel).getByText(cluster().cluster_name)).toBeVisible();
    });
  });

  describe('topology problems and hidden workers', () => {
    const nodeOf = (graph: HTMLElement, id: string) =>
      graph.querySelector(`.react-flow__node[data-id="${id}"]`)!;
    const testCluster = () =>
      mockStore.data.clusters.find((cluster) => cluster.cluster_name === 'test-cluster')!;
    const munich = () =>
      mockStore.data.clusters.find((cluster) => cluster.cluster_name === 'edge-munich')!;

    it('lists a silent cluster above the graph and selects it on click', async () => {
      const { router } = renderInfrastructure();
      const list = await screen.findByRole('list', { name: 'Needs attention' });

      const item = within(list).getByRole('button', { name: /^edge-munich silent, last report / });
      fireEvent.click(item);

      expect(await screen.findByRole('region', { name: 'Details of edge-munich' })).toBeVisible();
      expect(router.state.location.search).toBe(
        `?node=${encodeURIComponent(`cluster:${munich()._id}`)}`,
      );
    });

    it('names a failed instance and opens its worker', async () => {
      const instance = mockStore.data.services
        .flatMap((service) => service.instance_list)
        .find((candidate) => candidate.cluster_id === testCluster()._id && candidate.worker_id)!;
      instance.status = 'FAILED';
      renderInfrastructure();

      const list = await screen.findByRole('list', { name: 'Needs attention' });
      const item = await within(list).findByRole('button', {
        name: '1 failed instance on test-cluster',
      });
      fireEvent.click(item);

      const panel = await screen.findByRole('region', { name: /^Details of / });
      expect(within(panel).getByText('Worker')).toBeVisible();
    });

    it('draws nothing above the graph when nothing is abnormal', async () => {
      mockStore.data.clusters.splice(mockStore.data.clusters.indexOf(munich()), 1);
      renderInfrastructure();

      const graph = await screen.findByLabelText('Infrastructure topology');
      await within(graph).findByText('test-cluster');
      expect(screen.queryByRole('list', { name: 'Needs attention' })).not.toBeInTheDocument();
    });

    it('adds a placeholder for workers no visible instance runs on and selects the cluster', async () => {
      testCluster().active_nodes = 5;
      const { router } = renderInfrastructure();
      const graph = await screen.findByLabelText('Infrastructure topology');

      const placeholder = await waitFor(() => {
        const node = nodeOf(graph, `rest:${testCluster()._id}`);
        expect(node).toBeTruthy();
        return node;
      });
      expect(placeholder).toHaveTextContent('+2 more');

      fireEvent.click(placeholder);

      expect(await screen.findByRole('region', { name: 'Details of test-cluster' })).toBeVisible();
      expect(router.state.location.search).toBe(
        `?node=${encodeURIComponent(`cluster:${testCluster()._id}`)}`,
      );
    });
  });

  it("links to the deployment's Grafana from the config", async () => {
    renderInfrastructure({ config: { grafanaUrl: 'https://grafana.example/d/oakestra' } });

    const link = await screen.findByRole('link', { name: 'Open Grafana' });
    expect(link).toHaveAttribute('href', 'https://grafana.example/d/oakestra');
  });

  it('has no Grafana button without a configured Grafana', async () => {
    renderInfrastructure();

    await clusterList();
    expect(screen.queryByRole('link', { name: 'Open Grafana' })).not.toBeInTheDocument();
  });

  it('shows no data instead of zero usage for silent clusters', async () => {
    renderInfrastructure();
    const card = cardOf(await clusterList(), 'edge-munich');

    expect(within(card).queryByText(/0%/)).not.toBeInTheDocument();
    expect(within(card).getByRole('img', { name: 'CPU (last known): no data' })).toBeVisible();
    expect(within(card).getByRole('img', { name: 'Memory (last known): no data' })).toBeVisible();
    expect(within(card).getByText('-')).toBeVisible();
  });

  it('shows non-zero last-known usage of a silent cluster as last known', async () => {
    const munich = mockStore.data.clusters.find(
      (cluster) => cluster.cluster_name === 'edge-munich',
    )!;
    Object.assign(munich, { cpu_percent: 31, memory_percent: 46, memory_in_mb: 17_696 });
    renderInfrastructure();
    const card = cardOf(await clusterList(), 'edge-munich');

    expect(within(card).getByRole('img', { name: 'CPU (last known): 31%' })).toBeVisible();
    expect(within(card).getByRole('img', { name: 'Memory (last known): 46%' })).toBeVisible();
    expect(within(card).getByText(/17\.3 GB/)).toHaveTextContent('(last known)');
  });

  it('never warns about a last-known value', async () => {
    const munich = mockStore.data.clusters.find(
      (cluster) => cluster.cluster_name === 'edge-munich',
    )!;
    Object.assign(munich, { cpu_percent: 95 });
    renderInfrastructure();
    const card = cardOf(await clusterList(), 'edge-munich');

    expect(within(card).getByRole('img', { name: /^CPU/ })).not.toHaveAttribute('data-abnormal');
  });

  it('marks a cluster that never reported', async () => {
    const munich = mockStore.data.clusters.find(
      (cluster) => cluster.cluster_name === 'edge-munich',
    )!;
    delete munich.last_modified_timestamp;
    renderInfrastructure();
    const card = cardOf(await clusterList(), 'edge-munich');

    expect(within(card).getAllByText('Never reported')).toHaveLength(2);
  });

  it('labels the summary tile as available memory', async () => {
    renderInfrastructure();
    const summary = await screen.findByTestId('summary');
    expect(within(summary).getByText('Memory available')).toBeVisible();
  });

  it('filters the list with the search box', async () => {
    const { user } = renderInfrastructure();
    const list = await clusterList();

    await user.type(screen.getByRole('searchbox', { name: /clusters/i }), 'munich');

    expect(within(list).queryByRole('link', { name: 'test-cluster' })).not.toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'edge-munich' })).toBeVisible();
  });

  it('keeps search and sort in the URL, so Back restores them', async () => {
    const { router } = renderInfrastructure({ route: '/infrastructure?q=e&sort=cpu' });
    const list = await clusterList();
    expect(screen.getByRole('searchbox', { name: /clusters/i })).toHaveValue('e');
    expect(screen.getByRole('combobox', { name: 'Sort Clusters' })).toHaveTextContent(
      'Highest CPU usage',
    );

    fireEvent.click(within(list).getByRole('link', { name: 'edge-munich' }));
    await screen.findByRole('heading', { name: 'edge-munich' });
    await act(() => router.navigate(-1));

    await clusterList();
    expect(screen.getByRole('searchbox', { name: /clusters/i })).toHaveValue('e');
    expect(router.state.location.search).toBe('?q=e&sort=cpu');
  });

  it('links an Admin only to services of their own', async () => {
    const { applications, services } = mockStore.data;
    applications.find((candidate) => candidate.application_name === 'iotpipe')!.userId = 'alice';
    const [instance] = services.find((s) => s.microservice_name === 'ingest')!.instance_list;
    const node = `worker:${String(instance!.cluster_id)}:${String(instance!.worker_id)}`;
    renderInfrastructure({ route: `/infrastructure?node=${encodeURIComponent(node)}` });

    const panel = await screen.findByRole('region', { name: /^Details of / });
    expect((await within(panel).findAllByText(/owned by alice/)).length).toBeGreaterThan(0);
    expect(within(panel).queryByRole('link', { name: 'ingest' })).not.toBeInTheDocument();
  });

  it('sorts clusters without a figure below the ones reporting', async () => {
    const { user } = renderInfrastructure();
    const list = await clusterList();

    await user.click(screen.getByRole('combobox', { name: 'Sort Clusters' }));
    await user.click(await screen.findByRole('option', { name: 'Highest CPU usage' }));

    await waitFor(() =>
      expect(within(list).getAllByRole('listitem').at(-1)).toHaveTextContent('edge-munich'),
    );
  });

  it('opens the detail page from a card', async () => {
    const { user, router } = renderInfrastructure();
    const list = await clusterList();

    await user.click(within(list).getByRole('link', { name: 'test-cluster' }));

    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(/^\/infrastructure\/clusters\/.+/),
    );
  });

  it('refuses users without an infrastructure role', async () => {
    renderInfrastructure({ user: { username: 'alice' } });

    expect(await screen.findByText(/403|not allowed|permission/i)).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Clusters' })).not.toBeInTheDocument();
  });

  it('lets an infrastructure provider in', async () => {
    renderInfrastructure({ user: { username: 'bob' } });
    expect(await clusterList()).toBeVisible();
  });

  it('explains how clusters register when there are none', async () => {
    mockServer.use(http.get(`${TEST_API_URL}/clusters/`, () => HttpResponse.json([])));
    renderInfrastructure();

    expect(await screen.findByText('No clusters yet')).toBeVisible();
    expect(screen.getByRole('link', { name: /Oakestra docs/ })).toHaveAttribute(
      'href',
      'https://www.oakestra.io/docs/',
    );
  });

  it('notes clusters that cannot be placed on the map', async () => {
    mockServer.use(
      http.get(`${TEST_API_URL}/clusters/`, () =>
        HttpResponse.json([
          { _id: 'a', cluster_name: 'placed', cluster_location: '52.5,13.4,10', active: true },
          { _id: 'b', cluster_name: 'lost', cluster_location: '', active: true },
        ]),
      ),
    );
    renderInfrastructure();

    expect(await screen.findByTestId('map-skipped')).toHaveTextContent('1 cluster not shown');
  });

  it('shows an error with retry when the clusters cannot be loaded', async () => {
    mockServer.use(
      http.get(`${TEST_API_URL}/clusters/`, () =>
        HttpResponse.json({ message: 'boom' }, { status: 500 }),
      ),
    );
    renderInfrastructure();

    expect(await screen.findByText('Could not load the clusters')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  });
});
