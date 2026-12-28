import type { Cluster } from '@oakestra/dashboard-sdk';
import { checkAddon, renderAddon } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import addon from './index';

const clusters = [{ _id: 'c-1', cluster_name: 'berlin' }] as Cluster[];

it('has a definition the dashboard accepts, without dead links', () => checkAddon(addon));

it('lists the clusters', async () => {
  // Endpoints that are not mocked throw, so a page cannot silently call more than expected.
  renderAddon(addon, { api: { clusters: { list: () => Promise.resolve(clusters) } } });
  expect(await screen.findByText('berlin')).toBeVisible();
});
