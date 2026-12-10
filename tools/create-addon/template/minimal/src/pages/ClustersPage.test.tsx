import type { OakestraApi } from '@oakestra/dashboard-sdk';
import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';
import { ADDON_ID } from 'virtual:oakestra-addon';
import { describe, expect, it } from 'vitest';

import { ClustersPage } from './ClustersPage';

// From the API facade instead of `@oakestra/api`, which is not a dependency of the addon.
type Cluster = Awaited<ReturnType<OakestraApi['clusters']['list']>>[number];

const clusters = [{ _id: 'c-1', cluster_name: 'berlin' }] as Cluster[];

describe('ClustersPage', () => {
  it('lists the clusters of the API', async () => {
    renderInHost(<ClustersPage />, {
      addon: { addonId: ADDON_ID },
      // Endpoints that are not mocked throw, so a page cannot silently call more than expected.
      api: { clusters: { list: () => Promise.resolve(clusters) } },
    });
    expect(await screen.findByText('berlin')).toBeInTheDocument();
  });
});
