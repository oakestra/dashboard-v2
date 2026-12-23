import { isApiError } from '@oakestra/api';
import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { isSessionError, useAddonClient } from './addon-client';
import { useAddonMutation } from './mutations';
import { createTestHost, deferred, TestHostProvider } from './testing';

function setup(addonFetch: (request: Request) => Promise<Response>) {
  const testHost = createTestHost({ addon: { addonId: 'carbon' }, backend: addonFetch });
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestHostProvider testHost={testHost} queryClient={queryClient}>
      {children}
    </TestHostProvider>
  );
  return { testHost, queryClient, wrapper };
}

// A hand-written Standard Schema: the SDK itself does not depend on a schema library.
const statsSchema = {
  '~standard': {
    version: 1 as const,
    vendor: 'test',
    validate: (value: unknown) =>
      typeof (value as { runs?: unknown }).runs === 'number'
        ? { value: value as { runs: number } }
        : { issues: [{ message: 'runs must be a number' }] },
  },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('useAddonClient', () => {
  it('calls the addon backend, validates the answer and keeps its identity', async () => {
    const addonFetch = vi.fn((_request: Request) => Promise.resolve(json({ runs: 3 })));
    const { wrapper } = setup(addonFetch);
    const { result, rerender } = renderHook(() => useAddonClient(), { wrapper });
    const client = result.current;

    await expect(client.get('/stats', { schema: statsSchema })).resolves.toEqual({ runs: 3 });
    expect(new URL(addonFetch.mock.calls[0]![0].url).pathname).toBe(
      '/addon-assets/carbon/api/stats',
    );
    rerender();
    expect(result.current).toBe(client);
  });

  it('reports failures as errors of the addon, never as the end of the session', async () => {
    const { wrapper } = setup(() => Promise.resolve(json({ detail: 'Token rejected' }, 401)));
    const { result } = renderHook(() => useAddonClient(), { wrapper });
    const error: unknown = await result.current.get('/stats').catch((caught: unknown) => caught);
    expect(isApiError(error) && error.service).toBe('carbon');
    expect((error as Error).message).toBe('Token rejected');
    expect(isSessionError(error)).toBe(false);
  });

  it('refuses paths outside the addon backend before sending anything', async () => {
    const addonFetch = vi.fn(() => Promise.resolve(json({})));
    const { wrapper } = setup(addonFetch);
    const { result } = renderHook(() => useAddonClient(), { wrapper });
    await expect(result.current.get('/../../flops/api/secrets')).rejects.toThrow(/outside/);
    expect(addonFetch).not.toHaveBeenCalled();
  });
});

describe('useAddonMutation', () => {
  it('hands the addon client to mutationFn', async () => {
    const addonFetch = vi.fn((_request: Request) => Promise.resolve(json({ id: 'a b' })));
    const { wrapper } = setup(addonFetch);
    const { result } = renderHook(
      () =>
        useAddonMutation({
          mutationFn: (id: string, client) => client.delete(['pools', id]),
          errorMessage: 'Could not delete the pool',
        }),
      { wrapper },
    );
    await act(() => result.current.mutateAsync('a b'));
    const request = addonFetch.mock.calls[0]![0];
    expect(`${request.method} ${new URL(request.url).pathname}`).toBe(
      'DELETE /addon-assets/carbon/api/pools/a%20b',
    );
  });

  it('toasts a description and an action made from the result', async () => {
    const { wrapper, testHost } = setup(() => Promise.resolve(json({ id: 'r-1' })));
    const open = vi.fn<(id: string) => void>();
    const { result } = renderHook(
      () =>
        useAddonMutation({
          mutationFn: (_: void, client) => client.post<{ id: string }>('/runs'),
          errorMessage: 'Could not start the run',
          success: ({ id }) => ({
            message: 'Run started',
            description: 'It takes a minute.',
            action: { label: 'Open run', onClick: () => open(id) },
          }),
        }),
      { wrapper },
    );
    await act(() => result.current.mutateAsync());

    const [call] = testHost.notify.calls;
    expect(testHost.notify.calls).toHaveLength(1);
    expect(call).toMatchObject({
      level: 'success',
      message: 'Run started',
      options: { description: 'It takes a minute.', action: { label: 'Open run' } },
    });
    call?.options?.action?.onClick();
    expect(open).toHaveBeenCalledWith('r-1');
  });

  it.each([
    ['success', () => Promise.resolve({ token: 'hunter2' })],
    ['failure', () => Promise.reject(new Error('nope'))],
  ])('leaves nothing of a sensitive call behind after %s', async (_, mutationFn) => {
    const { wrapper, queryClient } = setup(() => Promise.resolve(json({})));
    const onSettled = vi.fn();
    const { result } = renderHook(
      () =>
        useAddonMutation<{ token: string }, { secret: string }>({
          mutationFn,
          errorMessage: 'Could not save the secret',
          sensitive: true,
        }),
      { wrapper },
    );
    act(() => result.current.mutate({ secret: 'hunter2' }, { onSettled }));
    await waitFor(() => expect(queryClient.getMutationCache().getAll()).toEqual([]));
    // The callbacks of the call still ran, with the result.
    expect(onSettled).toHaveBeenCalledOnce();
    expect(result.current).toMatchObject({
      status: 'idle',
      data: undefined,
      variables: undefined,
    });
  });

  it('does not reset a sensitive call that starts while another one ends', async () => {
    const { wrapper } = setup(() => Promise.resolve(json({})));
    const second = deferred<string>();
    const { result } = renderHook(
      () =>
        useAddonMutation({
          mutationFn: (name: string) => (name === 'first' ? Promise.resolve(name) : second.promise),
          errorMessage: false,
          sensitive: true,
        }),
      { wrapper },
    );
    await act(async () => {
      await result.current.mutateAsync('first');
      result.current.mutate('second');
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(result.current.isPending).toBe(true);
    second.resolve('second');
    await waitFor(() => expect(result.current.isIdle).toBe(true));
  });

  it('keeps a sensitive call that is pending when an older one ends', async () => {
    const { wrapper } = setup(() => Promise.resolve(json({})));
    const calls = { first: deferred<string>(), second: deferred<string>() };
    const { result } = renderHook(
      () =>
        useAddonMutation({
          mutationFn: (name: 'first' | 'second') => calls[name].promise,
          errorMessage: false,
          sensitive: true,
        }),
      { wrapper },
    );
    const onSuccess = vi.fn();
    act(() => result.current.mutate('first'));
    act(() => result.current.mutate('second', { onSuccess }));
    await act(async () => {
      calls.first.resolve('first');
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(result.current.isPending).toBe(true);
    calls.second.resolve('second');
    await waitFor(() => expect(result.current.isIdle).toBe(true));
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it('invalidates, then toasts success, and leaves the error toast to the shell', async () => {
    const { wrapper, queryClient, testHost } = setup(() => Promise.resolve(json({})));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(
      () =>
        useAddonMutation({
          mutationFn: (name: string) => Promise.resolve({ name }),
          errorMessage: 'Could not create the pool',
          success: (pool) => `Pool ${pool.name} created`,
          invalidate: [['carbon', 'pools']],
        }),
      { wrapper },
    );
    await act(() => result.current.mutateAsync('ci'));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['carbon', 'pools'] });
    expect(testHost.notify.calls).toEqual([{ level: 'success', message: 'Pool ci created' }]);
    expect(queryClient.getMutationCache().getAll()[0]?.meta).toEqual({
      errorMessage: 'Could not create the pool',
    });
  });

  it('marks a mutation silent when the component shows the error itself', async () => {
    const { wrapper, queryClient, testHost } = setup(() => Promise.resolve(json({})));
    const { result } = renderHook(
      () =>
        useAddonMutation({
          mutationFn: () => Promise.reject(new Error('nope')),
          errorMessage: false,
        }),
      { wrapper },
    );
    act(() => result.current.mutate());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(queryClient.getMutationCache().getAll()[0]?.meta).toEqual({ silent: true });
    expect(testHost.notify.calls).toEqual([]);
  });
});
