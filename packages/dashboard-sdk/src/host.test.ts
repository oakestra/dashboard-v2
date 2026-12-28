import { ApiError } from '@oakestra/api';
import { onlineManager, QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createQueryCaches, isContributionVisible } from './host';
import { createNotifyRecorder, createTestQueryClient } from './testing';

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

  it('toasts a 401 given to a fresh token: the session is fine, the action is not allowed', async () => {
    const { notify, client } = setup();
    const refused = new ApiError('Not allowed for this org', {
      kind: 'http',
      status: 401,
      method: 'PUT',
      path: '/user/Admin',
      sessionAlive: true,
    });
    await runMutation(client, { mutationFn: () => Promise.reject(refused) });
    expect(notify.calls).toMatchObject([{ options: { description: 'Not allowed for this org' } }]);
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

  describe('with several components on one query', () => {
    const page = { errorMessage: 'Could not refresh the goals' };
    const badge = { silent: true };

    async function refetchWith(metas: readonly { silent?: boolean; errorMessage?: string }[]) {
      const { notify, client } = setup();
      client.setQueryData(['goals'], []);
      const observers = metas.map(
        (meta) =>
          new QueryObserver(client, {
            queryKey: ['goals'],
            queryFn: () => Promise.reject(conflict),
            staleTime: Infinity,
            meta,
          }),
      );
      const stops = observers.map((observer) => observer.subscribe(() => {}));
      // The last observer fetches, so its options become the query's.
      await observers.at(-1)!.refetch();
      stops.forEach((stop) => stop());
      return notify.calls.map((call) => call.message);
    }

    it('toasts when one of them is not silent, whichever fetched', async () => {
      expect(await refetchWith([page, badge])).toEqual([page.errorMessage]);
      expect(await refetchWith([badge, page])).toEqual([page.errorMessage]);
    });

    it('stays quiet when all are silent', async () => {
      expect(await refetchWith([badge, badge])).toEqual([]);
    });
  });
});

describe('QUERY_CLIENT_DEFAULTS', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('sends requests although the browser reports offline', async () => {
    onlineManager.setOnline(false);
    const client = createTestQueryClient();
    const queryFn = vi.fn(() => Promise.resolve('data'));
    const mutationFn = vi.fn(() => Promise.resolve('done'));
    void client.fetchQuery({ queryKey: ['a'], queryFn });
    void client.getMutationCache().build(client, { mutationFn }).execute(undefined);
    await vi.waitFor(() => {
      expect(queryFn).toHaveBeenCalledOnce();
      expect(mutationFn).toHaveBeenCalledOnce();
    });
  });
});

describe('isContributionVisible', () => {
  const alice = { username: 'alice', roles: ['Admin'], organization: null };

  it('gives a nav item the user and everything else the context first', () => {
    const visible = vi.fn(() => true);
    const item = { id: 'x', visible };
    expect(isContributionVisible('nav.items', item, alice)).toBe(true);
    expect(visible).toHaveBeenLastCalledWith(alice);
    isContributionVisible('service.detail.actions', item, alice, { serviceId: 's' });
    expect(visible).toHaveBeenLastCalledWith({ serviceId: 's' }, alice);
  });

  it('asks visible() only after the roles, and hides an item whose check throws', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const visible = vi.fn(() => {
      throw new Error('kaputt');
    });
    const forOthers = { id: 'x', roles: ['Other'], visible };
    expect(isContributionVisible('nav.items', forOthers, alice)).toBe(false);
    expect(visible).not.toHaveBeenCalled();
    const broken = { id: 'x', visible };
    expect(isContributionVisible('nav.items', broken, alice)).toBe(false);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});
