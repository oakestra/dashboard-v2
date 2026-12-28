import { http, HttpResponse } from '@oakestra/mocks';
import type { Contributions } from '@oakestra/dashboard-sdk';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { linkedAddons } from '../app/modules';
import { addonSource } from '../core/addons/ui-addons';
import type { CoreModule } from '../core/modules';
import { FLOW_PRELOAD_TIMEOUT, preloadFlowGraph } from '../test/flow';
import { mockServer, mockStore, TEST_API_URL } from '../test/msw';
import { renderApp } from '../test/render';

const alicesApp = () => mockStore.data.applications.find((app) => app.userId === 'alice')!;

function renderDetail(extra: CoreModule[] = []) {
  return renderApp({
    modules: extra,
    linked: linkedAddons,
    route: `/applications/${alicesApp()._id}`,
    user: { username: 'alice' },
  });
}

describe('application detail page (linked addon)', () => {
  beforeAll(preloadFlowGraph, FLOW_PRELOAD_TIMEOUT);

  it('shows the application and its services', async () => {
    renderDetail();

    expect(await screen.findByRole('heading', { name: 'analytics' })).toBeVisible();
    expect(await screen.findByRole('link', { name: 'warehouse' })).toBeVisible();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Services',
      'Topology',
    ]);
    expect(screen.getByRole('link', { name: 'dashboard' })).toBeVisible();
    expect(screen.getByRole('link', { name: /New service/ })).toHaveAttribute(
      'href',
      `/applications/${alicesApp()._id}/services/new`,
    );
    expect(screen.getByTestId('breadcrumbs')).toHaveTextContent('Applicationsanalytics');
  });

  it('draws the services in the Topology tab', async () => {
    const { user } = renderDetail();
    await screen.findByRole('link', { name: 'warehouse' });

    await user.click(screen.getByRole('tab', { name: 'Topology' }));

    const graph = await screen.findByRole('group', { name: 'Topology of analytics' });
    expect(graph).toHaveTextContent('warehouse');
    expect(graph).toHaveTextContent('dashboard');
  });

  describe('topology inspector', () => {
    const node = (graph: HTMLElement, prefix: string) =>
      graph.querySelector<HTMLElement>(`.react-flow__node[data-id^="${prefix}"]`)!;

    it('selects a node on click, keeps it in the URL and closes with the button', async () => {
      const { user, router } = renderDetail();
      await screen.findByRole('link', { name: 'warehouse' });
      await user.click(screen.getByRole('tab', { name: 'Topology' }));
      const graph = await screen.findByRole('group', { name: 'Topology of analytics' });
      await waitFor(() => expect(node(graph, 'placement:')).toBeTruthy());

      const target = node(graph, 'placement:');
      const id = target.dataset.id!;
      fireEvent.click(target);

      const panel = await screen.findByRole('region', { name: /^Details of / });
      expect(within(panel).getByRole('link', { name: 'Open service' })).toBeVisible();
      expect(new URLSearchParams(router.state.location.search).get('node')).toBe(id);
      expect(new URLSearchParams(router.state.location.search).get('tab')).toBe('topology');

      await user.click(within(panel).getByRole('button', { name: 'Close details' }));
      // Closing is a router navigation, which settles after the click on a slow runner.
      await waitFor(() =>
        expect(screen.queryByRole('region', { name: /^Details of / })).not.toBeInTheDocument(),
      );
      expect(new URLSearchParams(router.state.location.search).has('node')).toBe(false);
    });

    it('links each instance of a placement by its name', async () => {
      const warehouse = mockStore.data.services.find((s) => s.microservice_name === 'warehouse')!;
      warehouse.instance_list = [
        {
          instance_number: 0,
          status: 'RUNNING',
          cluster_id: mockStore.data.clusters[0]!._id,
          worker_id: 'worker-1',
        },
      ];
      const { user } = renderDetail();
      await screen.findByRole('link', { name: 'warehouse' });
      await user.click(screen.getByRole('tab', { name: 'Topology' }));
      const graph = await screen.findByRole('group', { name: 'Topology of analytics' });
      const placed = () =>
        graph.querySelector<HTMLElement>(
          `.react-flow__node[data-id^="placement:${warehouse._id}:"]`,
        );
      await waitFor(() => expect(placed()).toBeTruthy());
      fireEvent.click(placed()!);

      const panel = await screen.findByRole('region', { name: /^Details of / });
      const [instance] = within(panel).getAllByRole('link', { name: /^Open instance \d+$/ });
      expect(instance).toHaveTextContent(/^Instance \d+$/);
      expect(instance).toHaveAttribute('href', expect.stringContaining('/instances/'));
      expect(within(panel).getByRole('link', { name: 'Open service' })).toBeVisible();
    });

    it('shows no problem row for an application with nothing abnormal', async () => {
      renderApp({
        linked: linkedAddons,
        route: `/applications/${alicesApp()._id}?tab=topology`,
        user: { username: 'alice' },
      });

      await screen.findByRole('group', { name: 'Topology of analytics' });
      expect(screen.queryByRole('list', { name: 'Needs attention' })).not.toBeInTheDocument();
    });

    it('names the problems above the graph and jumps from one to the failed instance', async () => {
      const warehouse = mockStore.data.services.find((s) => s.microservice_name === 'warehouse')!;
      const reporting = mockStore.data.clusters.find((cluster) => cluster.active)!;
      const silent = mockStore.data.clusters.find((cluster) => !cluster.active)!;
      warehouse.instance_list = [
        { instance_number: 0, status: 'RUNNING', cluster_id: reporting._id, worker_id: 'w-1' },
        {
          instance_number: 1,
          status: 'FAILED',
          status_detail: 'image pull failed',
          cluster_id: reporting._id,
          worker_id: 'w-2',
        },
      ];
      const dashboard = mockStore.data.services.find((s) => s.microservice_name === 'dashboard')!;
      dashboard.instance_list = [
        { instance_number: 0, status: 'RUNNING', cluster_id: silent._id, worker_id: 'w-3' },
      ];
      const { user, router } = renderApp({
        linked: linkedAddons,
        route: `/applications/${alicesApp()._id}?tab=topology`,
        user: { username: 'alice' },
      });

      const row = await screen.findByRole('list', { name: 'Needs attention' });
      expect(
        within(row)
          .getAllByRole('button')
          .map((item) => item.textContent),
      ).toEqual(['1 failed instance', `dashboard on ${silent.cluster_name}: last known state`]);

      await user.click(within(row).getByRole('button', { name: '1 failed instance' }));

      const panel = await screen.findByRole('region', { name: 'Details of warehouse' });
      expect(new URLSearchParams(router.state.location.search).get('node')).toBe(
        `placement:${warehouse._id}:${reporting._id}`,
      );
      expect(within(panel).getByText('image pull failed')).toBeVisible();
      const next = within(panel).getByText('Open instance 1');
      expect(next).toHaveAttribute(
        'href',
        `/applications/${alicesApp()._id}/services/${warehouse._id}/instances/1`,
      );
    });

    it('opens the tab and the panel from a link', async () => {
      const first = renderDetail();
      await screen.findByRole('link', { name: 'warehouse' });
      await first.user.click(screen.getByRole('tab', { name: 'Topology' }));
      const graph = await screen.findByRole('group', { name: 'Topology of analytics' });
      await waitFor(() => expect(node(graph, 'placement:')).toBeTruthy());
      const id = node(graph, 'placement:').dataset.id!;
      first.unmount();

      renderApp({
        linked: linkedAddons,
        route: `/applications/${alicesApp()._id}?tab=topology&node=${encodeURIComponent(id)}`,
        user: { username: 'alice' },
      });

      expect(await screen.findByRole('region', { name: /^Details of / })).toBeVisible();
      expect(screen.getByRole('tab', { name: 'Topology' })).toHaveAttribute('data-state', 'active');
    });

    it('shows an empty state for an application without services', async () => {
      mockServer.use(http.get(`${TEST_API_URL}/services/:appId`, () => HttpResponse.json([])));
      renderApp({
        linked: linkedAddons,
        route: `/applications/${alicesApp()._id}?tab=topology`,
        user: { username: 'alice' },
      });

      expect(await screen.findByRole('heading', { name: 'No services yet' })).toBeVisible();
      expect(
        screen.queryByRole('group', { name: 'Topology of analytics' }),
      ).not.toBeInTheDocument();
    });

    it('ignores a node id that matches nothing', async () => {
      renderApp({
        linked: linkedAddons,
        route: `/applications/${alicesApp()._id}?tab=topology&node=placement:gone:none`,
        user: { username: 'alice' },
      });

      await screen.findByRole('group', { name: 'Topology of analytics' });
      expect(screen.queryByRole('region', { name: /^Details of / })).not.toBeInTheDocument();
    });
  });

  it('points at undeployed services and deploys them from the banner', async () => {
    const { user } = renderDetail();

    expect(await screen.findByText('2 services are not deployed yet.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Deploy 2 services' }));

    await waitFor(() =>
      expect(screen.queryByText('2 services are not deployed yet.')).not.toBeInTheDocument(),
    );
  });

  it('deploys one instance of every undeployed service, once', async () => {
    // Like the real backend: the service turns REQUESTED at once, the instance shows up later.
    const requested: string[] = [];
    mockServer.use(
      http.post(`${TEST_API_URL}/service/:serviceId/instance`, ({ params }) => {
        const service = mockStore.data.services.find((s) => s._id === params.serviceId)!;
        service.status = 'REQUESTED';
        requested.push(service._id);
        return HttpResponse.json('ok');
      }),
    );
    const { user } = renderDetail();
    const deploy = await screen.findByRole('button', { name: 'Deploy 2 services' });

    await user.click(deploy);
    // Nothing is left to deploy, so nothing offers it any more.
    await waitFor(() => expect(deploy).not.toBeInTheDocument());

    expect(new Set(requested).size).toBe(2);
    expect(requested).toHaveLength(2);
    expect(screen.getByText('Deploying')).toBeVisible();
  });

  it('words services that failed, found no place or were never deployed on their own', async () => {
    const [first, second] = mockStore.data.services.filter(
      (s) => s.applicationID === alicesApp()._id,
    );
    const cluster = mockStore.data.clusters[0]!._id;
    // Crashed and undeployed: the scheduler had placed it.
    first!.status = 'FAILED';
    // The failure sits on an instance, the service is not undeployed.
    second!.status = 'NO_WORKER_CAPACITY';
    second!.instance_list = [
      { instance_number: 0, status: 'NO_WORKER_CAPACITY', cluster_id: cluster },
    ];
    renderDetail();

    expect(await screen.findByText('1 service failed and has no instance.')).toBeVisible();
    expect(screen.getByText(/1 service could not be scheduled/)).toBeVisible();
    // Another try without a change fails again, so it links to the explanation instead.
    expect(
      screen.getByRole('link', { name: `Why ${second!.microservice_name} could not be scheduled` }),
    ).toHaveAttribute('href', `/applications/${alicesApp()._id}/services/${second!._id}#placement`);
    expect(screen.getByRole('button', { name: 'Deploy 1 service' })).toBeEnabled();
    expect(screen.getByText('Down')).toBeVisible();
  });

  it('does not say a service undeployed by hand could not be scheduled', async () => {
    const [first] = mockStore.data.services.filter((s) => s.applicationID === alicesApp()._id);
    first!.status = 'RUNNING';
    renderDetail();

    expect(await screen.findByText('2 services are not deployed yet.')).toBeVisible();
    const row = screen.getByRole('link', { name: first!.microservice_name }).closest('li')!;
    expect(within(row).getByTestId('status-badge')).toHaveTextContent('Not deployed');
  });

  it('keeps the search of the services list on the way back from a service', async () => {
    const { user, router } = renderDetail();
    await user.type(await screen.findByRole('searchbox', { name: 'Search Services' }), 'ware');
    await waitFor(() => expect(router.state.location.search).toBe('?q=ware'));

    await user.click(screen.getByRole('link', { name: 'warehouse' }));
    await screen.findByRole('heading', { name: 'warehouse' });
    await act(() => router.navigate(-1));

    expect(await screen.findByRole('searchbox', { name: 'Search Services' })).toHaveValue('ware');
    expect(screen.queryByRole('link', { name: 'dashboard' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Topology' }));
    await waitFor(() => expect(router.state.location.search).toBe('?tab=topology'));
  });

  it('deploys a single instance from the row actions', async () => {
    const { user } = renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Actions for warehouse' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Deploy instance' }));

    await waitFor(() =>
      expect(
        mockStore.data.services.find((s) => s.microservice_name === 'warehouse')?.instance_list,
      ).toHaveLength(1),
    );
    const row = screen.getByRole('link', { name: 'warehouse' }).closest('li')!;
    expect(await within(row).findByText('1/1')).toBeVisible();
  });

  it('links to the duplicate flow and deletes a service after confirmation', async () => {
    const { user } = renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Actions for warehouse' }));
    const duplicate = await screen.findByRole('menuitem', { name: 'Duplicate' });
    const serviceId = mockStore.data.services.find((s) => s.microservice_name === 'warehouse')!._id;
    expect(duplicate).toHaveAttribute(
      'href',
      `/applications/${alicesApp()._id}/services/${serviceId}/duplicate`,
    );

    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete service',
      }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'warehouse' })).not.toBeInTheDocument(),
    );
    expect(mockStore.data.services.some((s) => s.microservice_name === 'warehouse')).toBe(false);
  });

  it('closes the delete dialog when the backend refuses', async () => {
    mockServer.use(
      http.delete(`${TEST_API_URL}/service/:serviceId`, () =>
        HttpResponse.json({ message: 'nope' }, { status: 500 }),
      ),
    );
    const { user } = renderDetail();
    await user.click(await screen.findByRole('button', { name: 'Actions for warehouse' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete service',
      }),
    );

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'warehouse' })).toBeVisible();
  });

  it('closes the application delete dialog when the backend refuses', async () => {
    mockServer.use(
      http.delete(`${TEST_API_URL}/application/:id`, () =>
        HttpResponse.json({ message: 'nope' }, { status: 500 }),
      ),
    );
    const { user } = renderDetail();
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete application',
      }),
    );

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'analytics' })).toBeVisible();
  });

  it('deletes the application and leaves without refetching it', async () => {
    const applicationId = alicesApp()._id;
    // Requests for the deleted application after the DELETE went out. The open page must not
    // refetch it on its way out, which would only produce 404s.
    const refetches: string[] = [];
    let deleted = false;
    mockServer.events.on('request:start', ({ request }) => {
      const { pathname } = new URL(request.url);
      if (request.method === 'DELETE') deleted = true;
      else if (deleted && pathname.includes(applicationId)) refetches.push(pathname);
    });
    // Coming from the list, as users do: the list (and each row's services) are cached and
    // render again right after the delete, before the list refetch has dropped the application.
    const { user, router } = renderApp({
      linked: linkedAddons,
      route: '/applications',
      user: { username: 'alice' },
    });
    expect(await screen.findByRole('link', { name: 'analytics' })).toBeVisible();
    await router.navigate(`/applications/${applicationId}`);
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete application',
      }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/applications'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Applications' })).toBeVisible();
    // Only once the refetched list is shown are all row queries that could fire done.
    await waitFor(() => expect(screen.queryByRole('link', { name: 'analytics' })).toBeNull());
    expect(mockStore.data.applications.some((app) => app._id === applicationId)).toBe(false);
    expect(refetches).toEqual([]);
    mockServer.events.removeAllListeners();
  });

  it('renders tabs contributed to application.detail.tabs with the application id', async () => {
    const contributions: Contributions = {
      'application.detail.tabs': [
        {
          id: 'monitoring',
          label: 'Monitoring',
          component: ({ applicationId }) => <p>Metrics for {applicationId}</p>,
        },
      ],
    };
    const { user } = renderDetail([{ id: 'ext', label: 'Ext', routes: [], contributions }]);

    await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

    expect(await screen.findByText(`Metrics for ${alicesApp()._id}`)).toBeVisible();
  });

  it('marks a remote tab and leaves it when its addon disappears while selected', async () => {
    const tabs = (label: string, text: string): Contributions => ({
      'application.detail.tabs': [{ id: 'tab', label, component: () => <p>{text}</p> }],
    });
    const source = (name: string, version: string) =>
      addonSource({ name, version, basePath: `/addons/${name}`, origin: 'manager' });
    const { services, user } = renderDetail();
    await screen.findByRole('heading', { name: alicesApp().application_name });
    // Two addons, so the tab list outlives the one that goes away.
    act(() => {
      const registry = services.contributions.getState();
      registry.register(source('flops', '1.2.0'), tabs('Rounds', 'rounds panel'));
      registry.register(source('other', '2.0.0'), tabs('Other', 'other panel'));
    });

    const rounds = await screen.findByRole('tab', { name: /Rounds/ });
    expect(rounds).toHaveTextContent('Roundsflopsv1.2.0');
    await user.click(rounds);
    expect(await screen.findByText('rounds panel')).toBeVisible();

    act(() => services.contributions.getState().unregister('addon:flops'));

    // The tab lives in the URL, so leaving it goes through the router and lands a tick later.
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Services' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(screen.getByRole('tabpanel', { name: 'Services' })).toBeVisible();
  });

  it('lets the user leave the page while a contributed tab is mounted', async () => {
    const contributions: Contributions = {
      'application.detail.tabs': [
        { id: 'generate', label: 'Generate', component: () => <p>generate panel</p> },
      ],
    };
    const { user, router } = renderDetail([{ id: 'ext', label: 'Ext', routes: [], contributions }]);
    await user.click(await screen.findByRole('tab', { name: 'Topology' }));
    await waitFor(() => expect(router.state.location.search).toBe('?tab=topology'));

    await act(() => router.navigate('/applications'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Applications' })).toBeVisible();
    // A navigation from the tab's cleanup would land a tick later.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(router.state.location.pathname).toBe('/applications');
    expect(router.state.location.search).toBe('');
  });

  it('keeps a link to an addon tab until addons have loaded, then drops the tab from the URL', async () => {
    const { services, router } = renderApp({
      linked: linkedAddons,
      route: `/applications/${alicesApp()._id}?tab=flops:rounds`,
      user: { username: 'alice' },
    });
    await screen.findByRole('heading', { name: alicesApp().application_name });

    expect(screen.getByRole('tab', { name: 'Services' })).toHaveAttribute('aria-selected', 'true');
    expect(new URLSearchParams(router.state.location.search).get('tab')).toBe('flops:rounds');

    act(() => services.addons.setState({ availability: 'available' }));

    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(screen.getByRole('tab', { name: 'Services' })).toHaveAttribute('aria-selected', 'true');
  });

  it('lists application.detail.actions after the built-in menu entries', async () => {
    const run = vi.fn();
    const { services, user, router } = renderDetail([
      {
        id: 'ext',
        label: 'Ext',
        routes: [],
        contributions: {
          'application.detail.actions': [{ id: 'help', label: 'Open help', path: '/help' }],
        },
      },
    ]);
    await screen.findByRole('heading', { name: alicesApp().application_name });
    act(() =>
      services.contributions
        .getState()
        .register(
          addonSource(
            { name: 'flops', version: '1.2.0', basePath: '/addons/flops', origin: 'manager' },
            'Flops',
          ),
          { 'application.detail.actions': [{ id: 'export', label: 'Export', run }] },
        ),
    );

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'Edit',
      'Delete',
      'Open help',
      'ExportFlopsv1.2.0',
    ]);
    expect(screen.getAllByRole('separator')).toHaveLength(2);

    await user.click(screen.getByRole('menuitem', { name: /Export/ }));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      applicationId: alicesApp()._id,
      addon: { addonId: 'flops', basePath: '/addons/flops' },
    });

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Open help' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/help'));
  });

  it('shows a not-found page for an unknown application', async () => {
    renderApp({ linked: linkedAddons, route: '/applications/nope', user: { username: 'alice' } });

    expect(await screen.findByText('Application not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'All applications' })).toHaveAttribute(
      'href',
      '/applications',
    );
  });

  it('renames the breadcrumb together with the heading', async () => {
    const { user } = renderDetail();
    await screen.findByRole('heading', { name: 'analytics' });

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'metrics');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { name: 'metrics' })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByTestId('breadcrumbs')).toHaveTextContent('Applicationsmetrics'),
    );
  });
});
