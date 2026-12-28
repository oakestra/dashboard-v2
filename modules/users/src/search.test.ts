import type { User } from '@oakestra/api';
import { createCommandContext } from '@oakestra/dashboard-sdk/testing';
import { expect, it } from 'vitest';

import { searchUsers } from './search';

const user = (_id: string, name: string, email: string): User => ({
  _id,
  name,
  email,
  created_at: undefined,
  organization_id: undefined,
});

it('finds users by name or email and opens the list searched for them', async () => {
  const context = createCommandContext({
    addon: { addonId: 'users', basePath: '/users' },
    api: {
      users: {
        list: () =>
          Promise.resolve([user('u1', 'alice b', 'alice@example.com'), user('u2', 'Admin', '')]),
      },
    },
  });

  expect(await searchUsers('example', context)).toEqual([
    expect.objectContaining({
      label: 'alice b',
      description: 'User, alice@example.com',
      path: '/users?q=alice+b',
    }),
  ]);
  expect(await searchUsers('ADMIN', context)).toEqual([
    expect.objectContaining({ label: 'Admin', description: 'User' }),
  ]);
});
