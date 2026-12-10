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
