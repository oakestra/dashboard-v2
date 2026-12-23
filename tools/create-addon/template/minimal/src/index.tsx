import './addon.css';

import { defineAddon } from '@oakestra/dashboard-sdk';
import { PuzzleIcon } from 'lucide-react';
import { lazy } from 'react';

// index.tsx runs on every page of the dashboard, so pages load when someone opens them.
const ClustersPage = lazy(() => import('./pages/ClustersPage'));

export default defineAddon({
  // First breadcrumb of the addon's pages; the index route needs no crumb of its own.
  label: '__LABEL__',
  routes: [{ index: true, Component: ClustersPage }],
  contributions: {
    'nav.items': [{ id: 'main', label: '__LABEL__', path: '', icon: PuzzleIcon }],
  },
});
