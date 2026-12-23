import type { Cluster } from '@oakestra/dashboard-sdk';
import { checkAddon, renderAddon } from '@oakestra/dashboard-sdk/testing';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import addon from './index';

const clusters = [{ _id: 'c-1', cluster_name: 'berlin', active: true, vcpus: 8 }] as Cluster[];
// Endpoints that are not mocked throw, so a page cannot silently call more than expected.
const api = { clusters: { list: () => Promise.resolve(clusters) } };

it('has a definition the dashboard accepts, without dead links', () => checkAddon(addon));

it('leads from the list to a cluster, named in the breadcrumbs', async () => {
  const events = userEvent.setup();
  renderAddon(addon, { api });
  await events.click(await screen.findByRole('link', { name: 'berlin' }));

  expect(await screen.findByRole('heading', { name: 'berlin' })).toBeVisible();
  expect(screen.getByText('c-1')).toBeVisible();
  const crumbs = within(screen.getByRole('navigation', { name: 'breadcrumb' }));
  expect(crumbs.getByText('berlin')).toBeVisible();
});

it('says so when the cluster does not exist', async () => {
  renderAddon(addon, { api, route: 'clusters/nope' });
  expect(await screen.findByText('Cluster not found')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Back to clusters' })).toBeVisible();
});

it('keeps the settings to admins', () => {
  renderAddon(addon, { route: 'settings', user: { username: 'alice', roles: [] } });
  expect(screen.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});
