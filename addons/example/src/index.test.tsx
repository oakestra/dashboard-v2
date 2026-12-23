import { checkAddon, renderAddon } from '@oakestra/dashboard-sdk/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import addon from './index';

it('has a definition the dashboard accepts, without dead links', () => checkAddon(addon));

it('leads from its first page to a nested one', async () => {
  renderAddon(addon, { user: { username: 'alice' } });
  expect(await screen.findByRole('heading', { name: 'Hello alice' })).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: 'Open a nested page' }));
  expect(await screen.findByRole('heading', { name: 'Item 42' })).toBeTruthy();
  const crumbs = within(screen.getByRole('navigation', { name: 'breadcrumb' }));
  expect(crumbs.getByText('Details')).toBeTruthy();
});

it('keeps the settings to admins', () => {
  renderAddon(addon, { route: 'settings' });
  expect(screen.getByRole('heading', { name: 'Access denied' })).toBeTruthy();
});
