import { checkAddon, renderAddon } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import addon from './index';

it('has a definition the dashboard accepts, without dead links', () => checkAddon(addon));

it('opens the overview and the methodology page', async () => {
  const { unmount } = renderAddon(addon, {
    api: { clusters: { list: () => Promise.resolve([]) } },
  });
  expect(await screen.findByText('No clusters')).toBeTruthy();
  unmount();

  renderAddon(addon, { route: 'methodology' });
  expect(await screen.findByRole('heading', { name: 'Methodology' })).toBeTruthy();
});
