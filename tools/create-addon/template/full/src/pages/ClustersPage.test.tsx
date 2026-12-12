import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';
import { ADDON_ID } from 'virtual:oakestra-addon';
import { describe, expect, it } from 'vitest';

import type { Cluster } from '../queries';
import { ClusterDetailPage } from './ClusterDetailPage';
import { ClustersPage } from './ClustersPage';

const clusters = [
  { _id: 'c-1', cluster_name: 'berlin', active: true, vcpus: 8, virtualization: [] },
] as unknown as Cluster[];

// Endpoints that are not mocked throw, so a page cannot silently call more than expected.
const api = { clusters: { list: () => Promise.resolve(clusters) } };
const addon = { addonId: ADDON_ID };

describe('ClustersPage', () => {
  it('links every cluster to its page', async () => {
    renderInHost(<ClustersPage />, { addon, api });
    expect(await screen.findByRole('link', { name: 'berlin' })).toHaveAttribute(
      'href',
      `/addons/${ADDON_ID}/clusters/c-1`,
    );
  });
});

describe('ClusterDetailPage', () => {
  const path = `/addons/${ADDON_ID}/clusters/:clusterId`;

  it('shows the cluster of the URL', async () => {
    renderInHost(<ClusterDetailPage />, {
      addon,
      api,
      path,
      route: `/addons/${ADDON_ID}/clusters/c-1`,
    });
    expect(await screen.findByRole('heading', { name: 'berlin' })).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
  });

  it('says so when the cluster does not exist', async () => {
    renderInHost(<ClusterDetailPage />, {
      addon,
      api,
      path,
      route: `/addons/${ADDON_ID}/clusters/nope`,
    });
    expect(await screen.findByText('Cluster not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to clusters' })).toBeInTheDocument();
  });
});
