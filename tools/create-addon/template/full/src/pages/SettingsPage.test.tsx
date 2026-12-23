import { createFakeBackend, json, renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { Settings } from '../queries';
import { SettingsPage } from './SettingsPage';

const saved: Settings = { refreshSeconds: 30, highlightInactive: false, contact: '' };

// The addon's own backend, below /addon-assets/<addon>/api. A route that is not declared answers
// 404 with the list of declared ones, so a misspelled path shows up in the page's error.
function setup(backend = createFakeBackend({ 'GET /settings': () => json(saved) })) {
  const events = userEvent.setup();
  const host = renderInHost(<SettingsPage />, {
    user: { username: 'admin', roles: ['Admin'] },
    backend,
  });
  return { events, backend, ...host };
}

describe('SettingsPage', () => {
  it('saves the changed values to the backend', async () => {
    const backend = createFakeBackend({
      'GET /settings': () => json(saved),
      'PUT /settings': ({ body }) => json(body),
    });
    const { events, notify, leaveGuard } = setup(backend);

    await events.click(await screen.findByRole('radio', { name: '1 min' }));
    // The dashboard would now ask before leaving the page.
    expect(leaveGuard.active).toBe(true);
    await events.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(notify.calls).toEqual([{ level: 'success', message: 'Settings saved' }]),
    );
    expect(backend.calls).toContainEqual({
      method: 'PUT',
      path: '/settings',
      body: { ...saved, refreshSeconds: 60 },
    });
    expect(leaveGuard.active).toBe(false);
  });

  it('checks the values before anything is sent', async () => {
    const { events, backend } = setup();
    await events.click(await screen.findByRole('radio', { name: 'Custom' }));
    const interval = screen.getByRole('textbox', { name: 'Refresh interval: custom value' });
    await events.clear(interval);
    await events.type(interval, '5');
    await events.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('At least 10 seconds.')).toBeInTheDocument();
    expect(backend.calls.map((call) => call.method)).toEqual(['GET']);
  });

  it('puts the error of the backend on its field, without a toast', async () => {
    const { events, backend, notify } = setup();
    backend.use({
      'PUT /settings': () =>
        json(
          { message: 'Invalid settings', fieldErrors: { contact: 'Not a valid contact.' } },
          { status: 422 },
        ),
    });
    await events.type(await screen.findByLabelText('Operator contact'), 'ops');
    await events.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Not a valid contact.')).toBeInTheDocument();
    // The mutation is silent: the form shows the failure, a toast on top would repeat it.
    expect(notify.calls).toEqual([]);
  });

  it('explains when the settings cannot be loaded', async () => {
    setup(createFakeBackend({ 'GET /settings': () => json({ message: 'Down' }, { status: 503 }) }));
    expect(await screen.findByText('Could not load the settings')).toBeInTheDocument();
  });
});
