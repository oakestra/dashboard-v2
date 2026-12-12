import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import { SettingsPage } from './SettingsPage';

it('saves a changed draft and reports invalid values on their field', async () => {
  const user = userEvent.setup();
  const { notify } = renderInHost(<SettingsPage />, {
    user: { username: 'Admin', roles: ['Admin'] },
  });

  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  const learners = screen.getByLabelText('Minimum learners per round');
  await user.clear(learners);
  await user.type(learners, '0');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('A round needs at least one learner.')).toBeInTheDocument();
  expect(notify.calls).toEqual([]);

  await user.clear(learners);
  await user.type(learners, '4');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(notify.calls).toEqual([{ level: 'success', message: 'Settings saved' }]),
  );
  expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
});

it('offers the usual round timeouts and takes any other under Custom', async () => {
  const user = userEvent.setup();
  renderInHost(<SettingsPage />, { user: { username: 'Admin', roles: ['Admin'] } });

  expect(screen.getByRole('radio', { name: '30 min' })).toBeChecked();
  await user.click(screen.getByRole('radio', { name: 'Custom' }));
  const minutes = screen.getByRole('textbox', { name: 'Round timeout: custom value' });
  await user.clear(minutes);
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('Enter a number of minutes.')).toBeInTheDocument();

  await user.type(minutes, '45');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(screen.getByText('No unsaved changes')).toBeInTheDocument());
  expect(screen.getByRole('textbox', { name: 'Round timeout: custom value' })).toHaveValue('45');
});
