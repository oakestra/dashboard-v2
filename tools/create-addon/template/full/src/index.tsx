import './addon.css';

import { defineAddon } from '@oakestra/dashboard-sdk';
import { PuzzleIcon } from 'lucide-react';
import { ADDON_ID } from 'virtual:oakestra-addon';

import { ClusterCrumb, ClusterDetailPage } from './pages/ClusterDetailPage';
import { ClustersPage } from './pages/ClustersPage';
import { SettingsPage } from './pages/SettingsPage';
import { ClustersWidget } from './widgets/ClustersWidget';

export default defineAddon({
  id: ADDON_ID,
  // First breadcrumb of the addon's pages; the index route needs no crumb of its own.
  label: '__LABEL__',
  routes: [
    { index: true, Component: ClustersPage },
    { path: 'clusters/:clusterId', crumb: ClusterCrumb, Component: ClusterDetailPage },
    // `roles` on the nav item and in `settings` only hide links; this keeps a typed URL out too.
    { path: 'settings', crumb: 'Settings', roles: ['Admin'], Component: SettingsPage },
  ],
  // Lets the shell link the page from its Settings page, the addon manager and the palette.
  settings: {
    path: 'settings',
    description: 'How __LABEL__ shows the clusters.',
    roles: ['Admin'],
  },
  contributions: {
    'nav.items': [
      {
        id: 'main',
        label: '__LABEL__',
        path: '',
        icon: PuzzleIcon,
        children: [
          { id: 'clusters', label: 'Clusters', path: '' },
          { id: 'settings', label: 'Settings', path: 'settings', roles: ['Admin'] },
        ],
      },
    ],
    'home.widgets': [
      { id: 'clusters', title: '__LABEL__', size: 'card', component: ClustersWidget },
    ],
    // In the "Find or run anything" palette, see CommandAction and CommandSource in the SDK:
    // 'command.actions': [{ id: 'open', label: 'Open __LABEL__', path: '' }],
  },
});
