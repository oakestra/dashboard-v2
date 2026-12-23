import { expect, it } from 'vitest';

import type { CoreModule } from '../modules';
import { featurePaths } from './host-context';

const module = (id: string, routes: CoreModule['routes']): CoreModule => ({
  id,
  label: id,
  routes,
});

it('knows where the deployment mounts each feature', () => {
  const paths = featurePaths(
    [
      module('auth', []),
      module('overview', [{ index: true }]),
      module('profile', [{ path: 'profile' }]),
    ],
    [{ name: 'help', definition: {}, mount: '/help' }],
    [
      // Replaces the linked package under its own URL.
      { name: 'applications', version: '1.0.0', sdk: '^1.0.0', entry: '/a.json', mount: '/apps' },
      { name: 'billing', version: '1.0.0', sdk: '^1.0.0', entry: '/b.json' },
    ],
  );
  expect(Object.fromEntries(paths)).toEqual({
    overview: '/',
    profile: '/profile',
    help: '/help',
    applications: '/apps',
    billing: '/addons/billing',
  });
});
