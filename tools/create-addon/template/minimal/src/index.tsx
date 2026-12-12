import './addon.css';

import { defineAddon } from '@oakestra/dashboard-sdk';
import { PuzzleIcon } from 'lucide-react';
import { ADDON_ID } from 'virtual:oakestra-addon';

import { ClustersPage } from './pages/ClustersPage';

export default defineAddon({
  id: ADDON_ID,
  // First breadcrumb of the addon's pages; the index route needs no crumb of its own.
  label: '__LABEL__',
  routes: [{ index: true, Component: ClustersPage }],
  contributions: {
    'nav.items': [{ id: 'main', label: '__LABEL__', path: '', icon: PuzzleIcon }],
  },
});
