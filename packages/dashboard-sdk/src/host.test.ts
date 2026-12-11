import { ApiError } from '@oakestra/api';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import { createQueryCaches } from './host';
import { createNotifyRecorder } from './testing';

function setup() {
  const notify = createNotifyRecorder();
  const client = new QueryClient({
    ...createQueryCaches(notify),
    defaultOptions: { queries: { retry: false } },
  });
  return { notify, client };
}

const conflict = new ApiError('Pool is in use', {
  kind: 'http',
  status: 409,
  method: 'DELETE',
  path: '/pools/p-1',
  service: 'pools',
});

const runMutation = (client: QueryClient, options: object) =>
  client
    .getMutationCache()
    .build(client, { mutationFn: () => Promise.reject(conflict), ...options })
    .execute(undefined)
    .catch(() => {});

describe('createQueryCaches', () => {
  it('toasts a failed mutation with its title, or a generic one', async () => {
    const { notify, client } = setup();
    await runMutation(client, { meta: { errorMessage: 'Could not delete the pool' } });
    await runMutation(client, {});
    expect(notify.calls).toEqual([
      {
        level: 'error',
        message: 'Could not delete the pool',
        options: { description: 'Pool is in use' },
      },
      { level: 'error', message: 'The action failed', options: { description: 'Pool is in use' } },
    ]);
  });

  it('never toasts silent mutations or the end of the session', async () => {
    const { notify, client } = setup();
    const expired = new ApiError('x', { kind: 'http', status: 401, method: 'GET', path: '/' });
    await runMutation(client, { meta: { silent: true } });
    await runMutation(client, { mutationFn: () => Promise.reject(expired) });
    expect(notify.calls).toEqual([]);
  });

  it('toasts a 401 of an addon backend, which is not the session', async () => {
    const { notify, client } = setup();
    const rejected = new ApiError('Token rejected', {
      kind: 'http',
      status: 401,
      method: 'GET',
      path: '/',
      service: 'pools',
    });
    await runMutation(client, { mutationFn: () => Promise.reject(rejected) });
    expect(notify.calls).toHaveLength(1);
  });

  it('toasts a failed query only while its data is shown', async () => {
    const { notify, client } = setup();
    await client
      .fetchQuery({ queryKey: ['a'], queryFn: () => Promise.reject(conflict) })
      .catch(() => {});
    expect(notify.calls).toEqual([]);

    client.setQueryData(['b'], 'cached');
    await client
      .fetchQuery({
        queryKey: ['b'],
        queryFn: () => Promise.reject(conflict),
        staleTime: 0,
        meta: { errorMessage: 'Could not refresh the pools' },
      })
      .catch(() => {});
    expect(notify.calls).toEqual([
      {
        level: 'error',
        message: 'Could not refresh the pools',
        options: { description: 'Pool is in use', id: expect.stringContaining('query-error:') },
      },
    ]);
  });
});
