import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { invalidateAfterDelete } from './invalidate-after-delete';

describe('invalidateAfterDelete', () => {
  it('drops the entity from the lists and refetches all but its own queries', async () => {
    const client = new QueryClient();
    const detail = vi.fn(() => Promise.resolve({ _id: 'a' }));
    const list = vi.fn(() => new Promise<{ _id: string }[]>(() => {}));
    client.setQueryData(['pools', 'detail', 'a'], { _id: 'a' });
    client.setQueryData(['pools', 'list'], [{ _id: 'a' }, { _id: 'b' }]);
    const observe = (queryKey: string[], queryFn: () => Promise<unknown>) =>
      new QueryObserver(client, { queryKey, queryFn, staleTime: Infinity }).subscribe(() => {});
    const stops = [observe(['pools', 'detail', 'a'], detail), observe(['pools', 'list'], list)];

    void invalidateAfterDelete(client, {
      id: 'a',
      deleted: [['pools', 'detail', 'a']],
      refresh: [['pools']],
    });
    // At once, not only when the refetch lands: this one never does.
    expect(client.getQueryData(['pools', 'list'])).toEqual([{ _id: 'b' }]);
    await vi.waitFor(() => expect(list).toHaveBeenCalledOnce());
    expect(detail).not.toHaveBeenCalled();
    expect(client.getQueryState(['pools', 'detail', 'a'])?.isInvalidated).toBe(true);
    stops.forEach((stop) => stop());
  });
});
