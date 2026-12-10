import { isApiError } from '@oakestra/api';
import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { isSessionError, useAddonClient } from './addon-client';
import { useAddonMutation } from './mutations';
import { createTestHost, TestHostProvider } from './testing';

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
