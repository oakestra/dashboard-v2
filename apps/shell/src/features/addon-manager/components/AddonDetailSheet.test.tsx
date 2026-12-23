import type { InstalledAddon } from '@oakestra/api';
import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { AddonEntry } from '../../../core/addons/addon-registry';
import { AddonRetryContext } from '../../../core/addons/addon-retry-context';
import { renderWithProviders } from '../../../test/render';
import { AddonDetailSheet } from './AddonDetailSheet';

const addon = {
  _id: 'a1',
  name: 'example',
  status: 'active',
  marketplace_id: 'm1',
  services: [],
  volumes: [],
  networks: [],
} as unknown as InstalledAddon;

function renderSheet(failure: { reloadRequired?: boolean } = {}) {
  const retry = vi.fn();
  const uiEntry: AddonEntry = {
    name: 'example',
    version: '0.1.0',
    entry: 'http://x/mf-manifest.json',
    basePath: '/addons/example',
    origin: 'manager',
    state: 'failed',
    reason: 'unreachable',
    error: 'manifest 502',
    ...failure,
  };
  const { user } = renderWithProviders(
    <AddonRetryContext value={retry}>
      <AddonDetailSheet
        addon={addon}
        uiEntry={uiEntry}
        stuck={false}
        onClose={() => {}}
        onAction={() => {}}
      />
    </AddonRetryContext>,
    { route: '/addon' },
  );
  return { retry, user };
}

it('loads a failed dashboard UI again on request', async () => {
  const { retry, user } = renderSheet();
  await user.click(await screen.findByRole('button', { name: /^Try again/ }));
  expect(retry).toHaveBeenCalledExactlyOnceWith('example');
});

it('offers no retry that cannot work before the page is reloaded', async () => {
  renderSheet({ reloadRequired: true });
  expect(await screen.findByText(/manifest 502/, { selector: 'p' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Try again/ })).toBeNull();
});
