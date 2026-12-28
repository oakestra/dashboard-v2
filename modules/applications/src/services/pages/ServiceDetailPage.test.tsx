import type { Service } from '@oakestra/api';
import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WAIT_LIMIT_MS } from '../status';
import { ServiceDetailPage } from './ServiceDetailPage';

const unplaced = {
  _id: 's1',
  microservice_name: 'frontend',
  status: 'NO_ACTIVE_CLUSTER_WITH_CAPACITY',
  instance_list: [],
  constraints: [],
  volumes: [],
  cmd: [],
  environment: [],
  args: [],
} as unknown as Service;

const placed = { ...unplaced, status: 'RUNNING' } as Service;

const running = (instance_number: number, cluster_id: string, extra: object = {}) => ({
  instance_number,
  status: 'RUNNING',
  cluster_id,
  cpu_percent: 10,
  ...extra,
});
const withInstances = (...instance_list: object[]) =>
  ({ ...placed, instance_list }) as unknown as Service;
const clusters = [
  {
    _id: 'on',
    cluster_name: 'edge',
    active: true,
    virtualization: [],
    last_modified_timestamp: new Date(),
  },
  { _id: 'off', cluster_name: 'munich', active: false, last_modified_timestamp: new Date(0) },
];

function renderPage(route: string, service: Service, deploy = vi.fn(() => Promise.resolve())) {
  const get = vi.fn(() => Promise.resolve(service));
  const view = renderInHost(<ServiceDetailPage />, {
    api: {
      services: { get },
      clusters: { list: () => Promise.resolve(clusters as never) },
      instances: { deploy: deploy },
    },
    route,
    path: '/apps/:appId/services/:serviceId',
    addon: { basePath: '/apps' },
  });
  return { ...view, get, deploy };
}

describe('ServiceDetailPage placement link', () => {
  let scrollIntoView: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    scrollIntoView = vi.fn();
    // jsdom does not implement it, so there is nothing to restore but the absence.
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('opens the placement section and scrolls to it once, not again after a refetch', async () => {
    const { queryClient, get } = renderPage('/apps/a1/services/s1#placement', unplaced);

    const panel = await screen.findByTestId('placement-panel');
    expect(panel).toHaveAttribute('id', 'placement');
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView.mock.contexts[0]).toBe(panel);

    await queryClient.invalidateQueries();
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(1));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('does not scroll without the hash', async () => {
    renderPage('/apps/a1/services/s1', unplaced);

    await screen.findByTestId('placement-panel');
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('does nothing for a service without a placement problem', async () => {
    renderPage('/apps/a1/services/s1#placement', placed);

    await screen.findByRole('heading', { name: /frontend/ });
    expect(screen.queryByTestId('placement-panel')).not.toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('leaves a tab the user picks afterwards alone', async () => {
    renderPage('/apps/a1/services/s1#placement', unplaced);
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));

    await userEvent.click(screen.getByRole('tab', { name: /json/i }));

    expect(screen.getByRole('tab', { name: /json/i })).toHaveAttribute('data-state', 'active');
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});

describe('ServiceDetailPage states', () => {
  const stat = (label: string) =>
    screen.getByText(label, { selector: 'span' }).closest<HTMLElement>('[data-slot="stat-card"]')!;

  it('says why an instance failed, with the logs and the undeploy next to it', async () => {
    renderPage(
      '/apps/a1/services/s1',
      withInstances(
        running(0, 'on'),
        running(1, 'on', { status: 'FAILED', status_detail: 'exited with 137', cpu_percent: 90 }),
      ),
    );

    const notice = await screen.findByTestId('failure-notice');
    expect(notice).toHaveTextContent('Instance 1 failed');
    expect(notice).toHaveTextContent('exited with 137');
    expect(within(notice).getByRole('link', { name: 'View logs' })).toHaveAttribute(
      'href',
      '/apps/a1/services/s1/instances/1#logs',
    );
    // The leftover figures of the failed instance are not part of the average.
    expect(stat('CPU')).toHaveTextContent('10%');

    await userEvent.click(within(notice).getByRole('button', { name: 'Undeploy failed instance' }));
    expect(await screen.findByRole('alertdialog', { name: 'Undeploy instance 1?' })).toBeVisible();
  });

  it('shows an instance on a silent cluster as last known and leaves out its figures', async () => {
    renderPage(
      '/apps/a1/services/s1',
      withInstances(running(0, 'on'), running(1, 'off', { cpu_percent: 50 })),
    );

    expect(await screen.findByText('Running, last known')).toBeVisible();
    expect(stat('Instances')).toHaveTextContent('1/2');
    expect(stat('Instances')).toHaveTextContent('1 last known');
    expect(stat('CPU')).toHaveTextContent('10%');
    expect(screen.queryByTestId('failure-notice')).not.toBeInTheDocument();
  });

  it('lets an undeployed service be deployed again, whatever status it was left with', async () => {
    renderPage('/apps/a1/services/s1', { ...placed, status: 'NODE_SCHEDULED' });

    expect(await screen.findByTestId('status-badge')).toHaveTextContent('Not deployed');
    expect(screen.getByRole('button', { name: 'Deploy instance' })).toBeEnabled();
  });

  it('lifts the lock when the scheduler does not answer, and offers another request', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { deploy } = renderPage('/apps/a1/services/s1', { ...placed, status: 'REQUESTED' });

      expect(await screen.findByText('Waiting for the scheduler')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Deploy instance' })).toBeDisabled();

      act(() => {
        vi.advanceTimersByTime(WAIT_LIMIT_MS);
      });
      expect(screen.getByText('The scheduler has not answered for 5 minutes')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Deploy instance' })).toBeEnabled();

      fireEvent.click(screen.getByRole('button', { name: 'Request again' }));
      await waitFor(() => expect(deploy).toHaveBeenCalledTimes(1));
      // The new request gets its own time.
      expect(await screen.findByText('Waiting for the scheduler')).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the sort of the instances in the URL', async () => {
    renderPage(
      '/apps/a1/services/s1?tab=instances&sort=status',
      withInstances(running(0, 'on'), running(1, 'on', { status: 'FAILED' })),
    );

    const links = await screen.findAllByRole('link', { name: /^Open instance/ });
    expect(links.map((link) => link.textContent)).toEqual(['Instance 1', 'Instance 0']);
  });
});
