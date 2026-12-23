import { ROLE_OPTIONS } from '@oakestra/dashboard-sdk';
import { http, HttpResponse } from '@oakestra/mocks';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockServer, mockStore, TEST_API_URL } from '../../../test/msw';
import { renderApp } from '../../../test/render';
import { profileModule } from '../index';

function renderProfile(user?: Parameters<typeof renderApp>[0]['user']) {
  return renderApp({ modules: [profileModule], route: '/profile', user });
}

describe('<ProfilePage>', () => {
  it('shows the account from the backend and the roles', async () => {
    renderProfile({ username: 'alice' });

    expect(await screen.findByTestId('account-email')).toHaveTextContent('alice@example.com');
    expect(screen.getByTestId('account-username')).toHaveTextContent('alice');
    expect(within(screen.getByTestId('roles')).getByText('Application Provider')).toBeVisible();
    expect(screen.getByTestId('breadcrumbs')).toHaveTextContent('Profile');
  });

  async function openEmailDialog(user: ReturnType<typeof renderProfile>['user']) {
    await user.click(await screen.findByRole('button', { name: 'Change email' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Change email' }));
    const input = dialog.getByRole('textbox', { name: 'Email address' });
    await user.clear(input);
    return { dialog, input };
  }

  it('lets an admin update the email address', async () => {
    const { user } = renderProfile();
    const { dialog, input } = await openEmailDialog(user);
    await user.type(input, 'admin@example.com');
    await user.click(dialog.getByRole('button', { name: 'Change email' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('account-email')).toHaveTextContent('admin@example.com');
    expect(mockStore.data.users.find((u) => u.name === 'Admin')?.email).toBe('admin@example.com');
  });

  it('validates the email address before sending it', async () => {
    const { user } = renderProfile();
    const { dialog, input } = await openEmailDialog(user);
    await user.type(input, 'not-an-email');
    await user.click(dialog.getByRole('button', { name: 'Change email' }));

    expect(await dialog.findByText('Enter a valid email address')).toBeVisible();
  });

  it('shows the email as text for non-admins, as the backend would refuse an edit', async () => {
    renderProfile({ username: 'alice' });

    expect(await screen.findByTestId('account-email')).toHaveTextContent('alice@example.com');
    expect(screen.getByText('Ask an administrator to change it.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Change email' })).not.toBeInTheDocument();
  });

  it('uses the same role wording as the users page', async () => {
    renderProfile({ username: 'alice' });

    const roles = await screen.findByTestId('roles');
    const option = ROLE_OPTIONS.find((candidate) => candidate.value === 'Application_Provider')!;
    expect(within(roles).getByText(option.label)).toBeVisible();
    expect(within(roles).getByText(option.description)).toBeVisible();
  });

  it('shows why a password change was rejected and succeeds with the right password', async () => {
    const { user } = renderProfile({ username: 'alice' });
    await user.click(await screen.findByRole('button', { name: 'Change password' }));
    const dialog = await screen.findByRole('dialog');

    await user.type(within(dialog).getByLabelText('Current password'), 'wrong-password');
    await user.type(within(dialog).getByLabelText('New password'), 'a-better-password');
    await user.type(within(dialog).getByLabelText('Repeat the new password'), 'a-better-password');
    await user.click(within(dialog).getByRole('button', { name: 'Change password' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Old password is not valid!',
    );

    const current = within(dialog).getByLabelText('Current password');
    expect(current).toHaveValue('wrong-password');
    expect(within(dialog).getByLabelText('New password')).toHaveValue('a-better-password');
    await user.clear(current);
    await user.type(current, 'alice');
    await user.click(within(dialog).getByRole('button', { name: 'Change password' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mockStore.data.users.find((u) => u.name === 'alice')?.password).toBe(
      'a-better-password',
    );
  });

  it('opens the password dialog from its link', async () => {
    renderApp({ modules: [profileModule], route: '/profile?password=1' });
    expect(await screen.findByRole('dialog', { name: 'Change password' })).toBeVisible();
  });

  it('renders a load error inline', async () => {
    mockServer.use(
      http.get(`${TEST_API_URL}/user/:username`, () =>
        HttpResponse.json({ message: 'Database is down' }, { status: 500 }),
      ),
    );
    renderProfile();

    expect(await screen.findByText('Could not load your profile')).toBeVisible();
    expect(screen.getByText('Database is down')).toBeVisible();
  });
});
