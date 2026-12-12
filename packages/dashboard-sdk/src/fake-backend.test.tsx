import { useQuery } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useAddonClient } from './addon-client';
import { addonQueryKey, useAddonApi } from './hooks';
import { useAddonMutation } from './mutations';
import { createFakeBackend, deferred, json, renderInHost } from './testing';

afterEach(cleanup);

const origin = window.location.origin;
const send = (path: string, init?: RequestInit) =>
  new Request(new URL(`/addon-assets/pools/api${path}`, origin), init);

describe('createFakeBackend', () => {
  it('routes by method and path, with params, query and a parsed body', async () => {
    const backend = createFakeBackend({
      'GET /pools': ({ query }) => json([{ id: 'p-1', status: query.get('status') }]),
      'PATCH /pools/:id': ({ params, body }) => ({ id: params.id, ...(body as object) }),
      'DELETE /pools/:id': () => undefined,
    });

    const list = await backend.fetch(send('/pools?status=ready'));
    expect(await list.json()).toEqual([{ id: 'p-1', status: 'ready' }]);

    const patched = await backend.fetch(
      send('/pools/a%20b', { method: 'PATCH', body: JSON.stringify({ name: 'edge' }) }),
    );
    expect(patched.status).toBe(200);
    expect(await patched.json()).toEqual({ id: 'a b', name: 'edge' });

    expect((await backend.fetch(send('/pools/p-1', { method: 'DELETE' }))).status).toBe(204);
    expect(backend.calls).toEqual([
      { method: 'GET', path: '/pools?status=ready' },
      { method: 'PATCH', path: '/pools/a%20b', body: { name: 'edge' } },
      { method: 'DELETE', path: '/pools/p-1' },
    ]);
  });

  it('answers an unknown route with a 404 that lists the declared ones', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const backend = createFakeBackend({ 'GET /pools': () => [], 'POST /pools': () => ({}) });
    const response = await backend.fetch(send('/pool'));
    expect(response.status).toBe(404);
    const message = 'No fake route for GET /pool. Declared routes: GET /pools, POST /pools.';
    expect(await response.json()).toEqual({ message });
    expect(warn).toHaveBeenCalledWith(`[createFakeBackend] ${message}`);
    expect(backend.calls).toEqual([{ method: 'GET', path: '/pool' }]);
    warn.mockRestore();
  });

  it('stays quiet about unknown routes when asked to', async () => {
    const warn = vi.spyOn(console, 'warn');
    const backend = createFakeBackend({}, { onUnmatched: 'silent' });
    expect((await backend.fetch(send('/x'))).status).toBe(404);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('rejects route keys that are not a method and a path', () => {
    expect(() => createFakeBackend({ 'GET pools': () => [] } as never)).toThrow(
      /"GET pools" is not a route/,
    );
    expect(() => createFakeBackend({ 'FETCH /pools': () => [] } as never)).toThrow(/not a route/);
  });

  it('overrides single routes with use() until reset()', async () => {
    const backend = createFakeBackend({
      'GET /pools': () => ['base'],
      'GET /stats': () => ({ runs: 1 }),
    });
    backend.use({ 'GET /pools': () => json({ message: 'down' }, { status: 503 }) });
    expect((await backend.fetch(send('/pools'))).status).toBe(503);
    expect(await (await backend.fetch(send('/stats'))).json()).toEqual({ runs: 1 });

    backend.reset();
    expect(backend.calls).toEqual([]);
    expect(await (await backend.fetch(send('/pools'))).json()).toEqual(['base']);
  });

  it('keeps a request pending until its deferred settles, and honours aborts', async () => {
    const answer = deferred<Response>();
    const backend = createFakeBackend({ 'GET /slow': () => answer.promise });
    let settled = false;
    const pending = backend.fetch(send('/slow')).then((response) => {
      settled = true;
      return response;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    answer.resolve(json({ ok: true }));
    expect(await (await pending).json()).toEqual({ ok: true });

    const controller = new AbortController();
    const aborted = backend.fetch(send('/slow', { signal: controller.signal }));
    controller.abort();
    await expect(aborted).rejects.toThrow();
  });

  it('keeps json() bodies off statuses that cannot have one', () => {
    expect(json(undefined, { status: 204 }).body).toBeNull();
    expect(
      json({}, { headers: { 'content-type': 'application/problem+json' } }).headers.get(
        'content-type',
      ),
    ).toBe('application/problem+json');
  });
});

function Pools() {
  const client = useAddonClient();
  const pools = useQuery({
    queryKey: addonQueryKey('pools', 'list'),
    queryFn: ({ signal }) => client.get<{ id: string }[]>('/pools', { signal }),
  });
  const remove = useAddonMutation({
    mutationFn: (id: string) => client.delete(`/pools/${id}`),
    errorMessage: 'Could not delete the pool',
  });
  if (pools.isPending) return <p>Loading</p>;
  if (pools.isError) return <p role="alert">{pools.error.message}</p>;
  return (
    <ul>
      {pools.data.map((pool) => (
        <li key={pool.id}>
          {pool.id}
          <button type="button" onClick={() => remove.mutate(pool.id)}>
            Delete {pool.id}
          </button>
        </li>
      ))}
    </ul>
  );
}

describe('renderInHost with a backend', () => {
  it('serves useAddonClient() and toasts a failed mutation once, like the shell', async () => {
    const list = deferred<Response>();
    const backend = createFakeBackend({
      'GET /pools': () => list.promise,
      'DELETE /pools/:id': () => json({ message: 'Pool is in use' }, { status: 409 }),
    });
    const { notify } = renderInHost(<Pools />, { addon: { addonId: 'pools' }, backend });

    expect(screen.getByText('Loading')).toBeTruthy();
    list.resolve(json([{ id: 'p-1' }]));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete p-1' }));

    await waitFor(() =>
      expect(notify.calls).toEqual([
        {
          level: 'error',
          message: 'Could not delete the pool',
          options: { description: 'Pool is in use' },
        },
      ]),
    );
    expect(backend.calls).toEqual([
      { method: 'GET', path: '/pools' },
      { method: 'DELETE', path: '/pools/p-1' },
    ]);
  });

  it('shows a misspelled route in the error the page renders', async () => {
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    const backend = createFakeBackend({ 'GET /pool': () => [] });
    renderInHost(<Pools />, { addon: { addonId: 'pools' }, backend });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No fake route for GET /pools. Declared routes: GET /pool.',
    );
  });

  it('accepts a plain host function for raw useAddonApi() tests', async () => {
    function Probe() {
      const api = useAddonApi();
      const url = useQuery({
        queryKey: ['probe'],
        queryFn: async () => (await api.fetch('/x')).text(),
      });
      return <p>{url.data}</p>;
    }
    const backend = vi.fn((request: Request) => Promise.resolve(new Response(request.url)));
    renderInHost(<Probe />, { addon: { addonId: 'pools' }, backend });
    expect(await screen.findByText(`${origin}/addon-assets/pools/api/x`)).toBeTruthy();
  });
});
