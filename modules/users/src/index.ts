import { defineAddon } from '@oakestra/dashboard-sdk';
import { UserPlusIcon, UsersIcon } from 'lucide-react';
import { lazy } from 'react';

const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));

export default defineAddon({
  // Also the breadcrumb of the page, so the index route needs no crumb of its own.
  label: 'Users',
  routes: [
    {
      index: true,
      // Every user endpoint in system-manager requires Admin, so Organization_Admins would only
      // ever see 403s here.
      roles: ['Admin'],
      Component: UsersPage,
    },
  ],
  contributions: {
    'nav.items': [
      {
        id: 'users',
        label: 'Users',
        path: '',
        icon: UsersIcon,
        group: 'management',
        order: 10,
        roles: ['Admin'],
      },
    ],
    'command.actions': [
      {
        id: 'create-user',
        label: 'Create user',
        keywords: ['new', 'add', 'account'],
        path: '?new=1',
        icon: UserPlusIcon,
        roles: ['Admin'],
      },
    ],
    'command.sources': [
      {
        id: 'users',
        label: 'Users',
        roles: ['Admin'],
        search: (query, ctx) =>
          import('./search').then(({ searchUsers }) => searchUsers(query, ctx)),
      },
    ],
  },
});
