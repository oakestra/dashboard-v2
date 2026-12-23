import { checkAddon, renderAddon } from '@oakestra/dashboard-sdk/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import addon from './index';

it('has a definition the dashboard accepts, without dead links', () => checkAddon(addon));

it('leads from the project list to a project, named in the breadcrumbs', async () => {
  renderAddon(addon);
  fireEvent.click(await screen.findByRole('link', { name: 'Next-word keyboard model' }));
  expect(await screen.findByRole('heading', { name: 'Next-word keyboard model' })).toBeVisible();
  const crumbs = within(screen.getByRole('navigation', { name: 'breadcrumb' }));
  expect(crumbs.getByRole('link', { name: 'FLOps' })).toBeVisible();
  expect(await crumbs.findByText('Next-word keyboard model')).toBeVisible();
});

it('keeps the settings to admins', () => {
  renderAddon(addon, { route: 'settings' });
  expect(screen.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});
