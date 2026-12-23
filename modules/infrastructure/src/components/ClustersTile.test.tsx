import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { CLUSTER_REFETCH_MS } from '@oakestra/dashboard-sdk';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClustersTile } from './ClustersTile';

const clusters = [
  { _id: 'a1', cluster_name: 'edge-berlin', active: true, active_nodes: 3 },
  { _id: 'b2', cluster_name: 'edge-paris', active: false, active_nodes: 1 },
];
const api = { clusters: { list: () => Promise.resolve(clusters as never) } };
const addon = { addonId: 'infrastructure', basePath: '/infrastructure' };

function tile() {
  return screen.getByText('Clusters').closest<HTMLElement>('[data-slot="stat-card"]')!;
}

afterEach(() => vi.useRealTimers());

describe('<ClustersTile>', () => {
  it('counts active clusters and their nodes, linking infrastructure roles to the page', async () => {
    renderInHost(<ClustersTile />, {
      api,
      addon,
      user: { username: 'bob', roles: ['Infrastructure_Provider'] },
    });

    await waitFor(() => expect(tile()).toHaveTextContent('1/2active, 3 nodes'));
    expect(tile()).toHaveAttribute('href', '/infrastructure');
  });

  it('stays a plain tile for users who may not open the infrastructure pages', async () => {
    renderInHost(<ClustersTile />, {
      api,
      addon,
      user: { username: 'alice', roles: ['Application_Provider'] },
    });

    await waitFor(() => expect(tile()).toHaveTextContent('1/2'));
    expect(tile()).not.toHaveAttribute('href');
  });

  it('says so when the clusters cannot be loaded', async () => {
    renderInHost(<ClustersTile />, {
      api: { clusters: { list: () => Promise.reject(new Error('down')) } },
      addon,
    });

    expect(await screen.findByText('Could not load the clusters')).toBeVisible();
    expect(tile()).toHaveTextContent('-');
  });

  it('keeps the last figures when a poll fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const list = vi.fn().mockResolvedValueOnce(clusters).mockRejectedValue(new Error('down'));
    renderInHost(<ClustersTile />, { api: { clusters: { list } }, addon });
    await waitFor(() => expect(tile()).toHaveTextContent('1/2'));

    await act(() => vi.advanceTimersByTimeAsync(CLUSTER_REFETCH_MS + 100));

    expect(list).toHaveBeenCalledTimes(2);
    expect(tile()).toHaveTextContent('1/2active, 3 nodes');
  });
});
