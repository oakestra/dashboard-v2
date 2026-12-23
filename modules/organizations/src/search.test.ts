import { createCommandContext } from '@oakestra/dashboard-sdk/testing';
import { expect, it } from 'vitest';

import { searchOrganizations } from './search';

it('finds organizations by name and links their page', async () => {
  const organizations = [
    { _id: 'o1', name: 'root', member: [] },
    { _id: 'o2', name: 'edge-lab', member: [{ user_id: 'u1', roles: [] }] },
  ];
  const results = await searchOrganizations(
    'EDGE',
    createCommandContext({
      addon: { addonId: 'organizations', basePath: '/organizations' },
      api: { organizations: { list: () => Promise.resolve(organizations) } },
    }),
  );
  expect(results).toEqual([
    expect.objectContaining({
      label: 'edge-lab',
      description: 'Organization, 1 member',
      path: '/organizations/o2',
    }),
  ]);
});
