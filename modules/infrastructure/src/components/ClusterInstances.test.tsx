import type { Application, Cluster, Instance, Service } from '@oakestra/api';
import { renderInHost, type TestHostOptions } from '@oakestra/dashboard-sdk/testing';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ClusterInstances } from './ClusterInstances';

const cluster = (overrides: Partial<Cluster> = {}) =>
  ({
    _id: 'c1',
    cluster_name: 'edge-wien',
    active: true,
    virtualization: [],
    last_modified_timestamp: new Date(),
    ...overrides,
  }) as Cluster;

const application = (_id: string, application_name: string, userId: string) =>
  ({ _id, application_name, userId, microservices: [] }) as unknown as Application;

const service = (name: string, applicationID: string, instances: Partial<Instance>[]) =>
  ({
    _id: name,
    microservice_name: name,
    applicationID,
    instance_list: instances.map((instance) => ({
      cluster_id: 'c1',
      worker_id: 'w1',
      ...instance,
    })),
  }) as unknown as Service;

const api = {
  applications: {
    list: () =>
      Promise.resolve([application('a1', 'webshop', 'Admin'), application('a2', 'lab', 'alice')]),
  },
  services: {
    list: () =>
      Promise.resolve([
        service('frontend', 'a1', [
          { instance_number: 0, status: 'RUNNING' },
          { instance_number: 1, status: 'RUNNING', cluster_id: 'elsewhere' },
        ]),
        service('sensor', 'a2', [
          { instance_number: 3, status: 'FAILED', status_detail: 'Image not found' },
        ]),
      ]),
  },
};

function renderCard(options: TestHostOptions = {}, target = cluster()) {
  return renderInHost(<ClusterInstances cluster={target} />, {
    addon: { addonId: 'infrastructure', basePath: '/infrastructure' },
    user: { username: 'Admin', roles: ['Admin'] },
    api,
    ...options,
  });
}

describe('<ClusterInstances>', () => {
  it('lists the instances on the cluster, failed first, and links only what opens', async () => {
    renderCard();

    const card = await screen.findByRole('region', { name: 'Running here' });
    await within(card).findByRole('link', { name: /webshop \/ frontend/ });
    const rows = within(card).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(
      'lab / sensorInstance 3, owned by alice. Image not foundFailed',
    );
    expect(within(rows[0]!).queryByRole('link')).not.toBeInTheDocument();
    expect(within(rows[1]!).getByRole('link')).toHaveAttribute(
      'href',
      '/applications/a1/services/frontend/instances/0',
    );
    expect(within(card).getByRole('link', { name: 'Show in topology' })).toHaveAttribute(
      'href',
      '/infrastructure?node=cluster%3Ac1',
    );
  });

  it('calls the instances of a silent cluster last known', async () => {
    renderCard({}, cluster({ active: false }));
    expect(await screen.findByRole('region', { name: 'Last known instances' })).toBeVisible();
  });

  it('tells everyone but an Admin that only their own instances are listed', async () => {
    renderCard({
      user: { username: 'bob', roles: ['Infrastructure_Provider'] },
      api: {
        users: { get: () => Promise.resolve({ _id: 'u1', name: 'bob' } as never) },
        applications: { listForUser: () => Promise.resolve([]) },
      },
    });
    expect(await screen.findByText('None of your instances are on this cluster.')).toBeVisible();
    expect(screen.getByText(/instances of your own applications/)).toBeVisible();
  });
});
