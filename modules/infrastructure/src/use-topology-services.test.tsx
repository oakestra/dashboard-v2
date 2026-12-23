import type { Application, Service } from '@oakestra/api';
import { platformQueryKeys } from '@oakestra/dashboard-sdk';
import { renderInHost, type MockApiImplementation } from '@oakestra/dashboard-sdk/testing';
import { act, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useTopologyServices } from './use-topology-services';

function Probe() {
  const { services, pending, failed, outdated } = useTopologyServices();
  return (
    <p data-testid="state">
      {JSON.stringify({ services: services.length, pending, failed, outdated })}
    </p>
  );
}

const state = () => JSON.parse(screen.getByTestId('state').textContent) as unknown;
const down = () => Promise.reject(new Error('down'));

it('reports a failed profile instead of loading forever', async () => {
  renderInHost(<Probe />, {
    user: { username: 'bob', roles: ['Infrastructure_Provider'] },
    api: { users: { get: down } },
  });

  await waitFor(() =>
    expect(state()).toEqual({ services: 0, pending: false, failed: true, outdated: false }),
  );
});

it('keeps the services when a refetch fails and says that they are not current', async () => {
  const service = { _id: 's1', microservice_name: 'api', instance_list: [] } as unknown as Service;
  const list = vi.fn().mockResolvedValueOnce([service]).mockImplementation(down);
  const api: MockApiImplementation = {
    services: { list },
    applications: { list: () => Promise.resolve([] as Application[]) },
  };
  const { queryClient } = renderInHost(<Probe />, {
    user: { username: 'Admin', roles: ['Admin'] },
    api,
  });
  await waitFor(() =>
    expect(state()).toEqual({ services: 1, pending: false, failed: false, outdated: false }),
  );

  await act(() => queryClient.refetchQueries({ queryKey: platformQueryKeys.all }));
  expect(list).toHaveBeenCalledTimes(2);
  await waitFor(() =>
    expect(state()).toEqual({ services: 1, pending: false, failed: false, outdated: true }),
  );
});

it('polls the services of each application', async () => {
  const { queryClient } = renderInHost(<Probe />, {
    user: { username: 'alice', roles: ['Application_Provider'] },
    api: {
      users: { get: () => Promise.resolve({ _id: 'u1', name: 'alice' } as never) },
      applications: { listForUser: () => Promise.resolve([{ _id: 'a1' }] as never) },
      services: { listForApplication: () => Promise.resolve([]) },
    },
  });
  await waitFor(() =>
    expect(state()).toEqual({ services: 0, pending: false, failed: false, outdated: false }),
  );

  const query = queryClient
    .getQueryCache()
    .find({ queryKey: platformQueryKeys.servicesByApplication('a1') });
  expect(query?.observers[0]?.options.refetchInterval).toBe(30_000);
});
