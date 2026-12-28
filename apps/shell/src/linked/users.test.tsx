import { http, HttpResponse } from '@oakestra/mocks';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { linkedAddons } from '../app/modules';
import { mockServer, mockStore, TEST_API_URL } from '../test/msw';
import { renderApp } from '../test/render';

import { platformQueryKeys } from '@oakestra/dashboard-sdk';

function renderUsers(user?: Parameters<typeof renderApp>[0]['user'], route = '/users') {
  return renderApp({ linked: linkedAddons, route, user });
}

// Scoped to the list, the header shows the name of the logged-in user too.
const inList = { selector: '[aria-label="Users"] [data-slot="item-title"] span' };

const rowOf = (name: string) => screen.getByText(name, inList).closest('li')!;
const queryRow = (name: string) => screen.queryByText(name, inList);
const findRow = async (name: string) => (await screen.findByText(name, inList)).closest('li')!;

// Items render before the organization listing has answered.
const rolesLoaded = () =>
  waitFor(() => expect(within(rowOf('alice')).getByText('Application Provider')).toBeVisible());

async function openActions(user: UserEvent, name: string) {
  await user.click(await screen.findByRole('button', { name: `Actions for ${name}` }));
}

afterEach(() => vi.restoreAllMocks());

// The users package in the real shell: router, layout, role guard and MSW backend.
describe('users (linked addon)', () => {
  it('shows roles for admins where the organization listing knows them', async () => {
    // dave is no member of the session's organization, so he has no roles to show.
    const root = mockStore.data.organizations.find((org) => org.name === 'root')!;
    const dave = mockStore.data.users.find((u) => u.name === 'dave')!;
    root.member = root.member.filter((m) => m.user_id !== dave._id);
    renderUsers();

    expect(await findRow('dave')).toBeVisible();
    expect(within(rowOf('alice')).getByText('Application Provider')).toBeVisible();
    expect(within(rowOf('dave')).getByText('Not in this organization')).toBeVisible();
  });

  it('shows the roles error and keeps "Edit roles" disabled when the listing fails', async () => {
    mockServer.use(
      http.get(`${TEST_API_URL}/organization/`, () =>
        HttpResponse.json({ message: 'boom' }, { status: 500 }),
      ),
    );
    const { user } = renderUsers();

    expect(await screen.findByText('Could not load the roles')).toBeVisible();
    expect(await findRow('alice')).toBeVisible();
    await openActions(user, 'alice');
    expect(screen.getByRole('menuitem', { name: /^Edit roles/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('keeps "Edit roles" disabled while the roles are loading', async () => {
    // Held until the test releases it: a fixed delay raced the menu under load.
    let releaseRoles = () => {};
    const rolesHeld = new Promise<void>((resolve) => {
      releaseRoles = resolve;
    });
    mockServer.use(
      http.get(`${TEST_API_URL}/organization/`, async () => {
        await rolesHeld;
        return undefined;
      }),
    );
    const { user } = renderUsers();

    expect(await findRow('alice')).toBeVisible();
    await openActions(user, 'alice');
    expect(screen.getByRole('menuitem', { name: /^Edit roles/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');
    releaseRoles();
    await rolesLoaded();
    await openActions(user, 'alice');
    expect(screen.getByRole('menuitem', { name: /^Edit roles/ })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it.each([
    [
      'role update',
      async (user: UserEvent) => {
        await openActions(user, 'alice');
        await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
        const dialog = await screen.findByRole('dialog');
        await user.click(within(dialog).getByRole('checkbox', { name: /Infrastructure Provider/ }));
        await user.click(within(dialog).getByRole('button', { name: 'Save roles' }));
      },
    ],
    [
      'delete',
      async (user: UserEvent) => {
        await openActions(user, 'dave');
        await user.click(await screen.findByRole('menuitem', { name: 'Delete user' }));
        await user.click(await screen.findByRole('button', { name: 'Delete user' }));
      },
    ],
  ])('a user %s also invalidates the organization queries', async (_name, act) => {
    const { user, services } = renderUsers();
    await findRow('alice');
    await rolesLoaded();
    const invalidate = vi.spyOn(services.queryClient, 'invalidateQueries');

    await act(user);

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: platformQueryKeys.organizations() }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: platformQueryKeys.users() });
  });

  it('keeps search and role filter in the URL', async () => {
    const { user, router } = renderUsers(undefined, '/users?q=bo&role=Infrastructure_Provider');

    expect(await findRow('bob')).toBeVisible();
    expect(queryRow('alice')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search Users' })).toHaveValue('bo');

    await user.clear(screen.getByRole('searchbox', { name: 'Search Users' }));
    await waitFor(() => expect(router.state.location.search).toBe('?role=Infrastructure_Provider'));

    await user.click(screen.getByRole('combobox', { name: 'Filter by role' }));
    await user.click(await screen.findByRole('option', { name: 'All roles' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(await findRow('alice')).toBeVisible();
  });

  it('creates a user and offers the credentials as a download', async () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
      blobs.push(blob as Blob);
      return 'blob:credentials';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { user, services } = renderUsers();
    const invalidate = vi.spyOn(services.queryClient, 'invalidateQueries');

    await user.click(await screen.findByRole('button', { name: 'Create user' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Username'), 'erin');
    await user.type(within(dialog).getByLabelText('Email address'), 'erin@example.com');
    await user.click(within(dialog).getByRole('button', { name: /Generate/ }));
    const password = within(dialog).getByLabelText<HTMLInputElement>('Password').value;
    expect(password).toHaveLength(16);
    await user.click(within(dialog).getByRole('checkbox', { name: /Application Provider/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));

    expect(await screen.findByRole('dialog', { name: 'User erin created' })).toHaveTextContent(
      password,
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: platformQueryKeys.organizations() });
    const created = mockStore.data.users.find((u) => u.name === 'erin');
    expect(created).toMatchObject({ email: 'erin@example.com', password });

    await user.click(screen.getByRole('button', { name: /Download credentials/ }));
    expect(click).toHaveBeenCalledOnce();
    const text = await blobs[0]!.text();
    expect(text).toContain('Username: erin');
    expect(text).toContain(`Password: ${password}`);

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(await findRow('erin')).toBeVisible();
  });

  it('shows the backend reason when the username is taken', async () => {
    const { user } = renderUsers();
    await user.click(await screen.findByRole('button', { name: 'Create user' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Username'), 'alice');
    await user.type(within(dialog).getByLabelText('Email address'), 'a@example.com');
    await user.type(within(dialog).getByLabelText('Password'), 'password-123');
    await user.click(within(dialog).getByRole('checkbox', { name: /^Admin/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Username already exists');
    expect(within(dialog).getByLabelText('Username')).toHaveValue('alice');
    expect(within(dialog).getByLabelText('Email address')).toHaveValue('a@example.com');
    expect(within(dialog).getByLabelText('Password')).toHaveValue('password-123');
    expect(within(dialog).getByRole('checkbox', { name: /^Admin/ })).toBeChecked();
  });

  it('sends only the roles when editing', async () => {
    let body: unknown;
    mockServer.use(
      http.put(`${TEST_API_URL}/user/:username`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json('ok');
      }),
    );
    const { user } = renderUsers();

    await rolesLoaded();
    await openActions(user, 'alice');
    await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Infrastructure Provider/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save roles' }));

    await waitFor(() =>
      expect(body).toEqual({ roles: ['Application_Provider', 'Infrastructure_Provider'] }),
    );
  });

  it('deletes a user after confirmation but never the logged-in one', async () => {
    const { user } = renderUsers();

    await openActions(user, 'Admin');
    expect(await screen.findByRole('menuitem', { name: 'Edit roles' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Delete user' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    await openActions(user, 'dave');
    await user.click(await screen.findByRole('menuitem', { name: 'Delete user' }));
    await user.click(await screen.findByRole('button', { name: 'Delete user' }));

    await waitFor(() => expect(mockStore.data.users.some((u) => u.name === 'dave')).toBe(false));
    await waitFor(() => expect(queryRow('dave')).not.toBeInTheDocument());
  });

  it('sorts by creation date, not by the legacy string', async () => {
    // As strings 31/07 would sort after 01/11.
    mockStore.data.users.find((u) => u.name === 'alice')!.created_at = '31/07/2026 22:49';
    mockStore.data.users.find((u) => u.name === 'bob')!.created_at = '01/11/2026, 16:34';
    const { user } = renderUsers();
    await findRow('alice');

    await user.click(screen.getByRole('combobox', { name: 'Sort Users' }));
    await user.click(await screen.findByRole('option', { name: 'Oldest first' }));

    await waitFor(() => {
      const items = within(screen.getByRole('list', { name: 'Users' })).getAllByRole('listitem');
      expect(items.indexOf(rowOf('alice'))).toBeLessThan(items.indexOf(rowOf('bob')));
    });
  });

  it('marks the own item and offers to clear a role filter without matches', async () => {
    const { user } = renderUsers(undefined, '/users?role=Nobody');

    expect(await screen.findByText('No results')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(within(await findRow('Admin')).getByText('You')).toBeVisible();
  });

  it('refuses users without an admin role', async () => {
    renderUsers({ username: 'alice' });
    expect(await screen.findByText(/do not have permission/i)).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Users' })).not.toBeInTheDocument();
  });

  describe('the last Admin of the root organization', () => {
    async function editOwnRoles(user: UserEvent) {
      await rolesLoaded();
      await openActions(user, 'Admin');
      await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('checkbox', { name: /^Admin/ }));
      return dialog;
    }

    it('cannot drop the role', async () => {
      const { user } = renderUsers();
      const dialog = await editOwnRoles(user);

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(/at least one Admin/);
      expect(within(dialog).getByRole('button', { name: 'Save roles' })).toBeDisabled();
    });

    it('is only warned while there is another Admin', async () => {
      const root = mockStore.data.organizations.find((org) => org.name === 'root')!;
      const bob = mockStore.data.users.find((candidate) => candidate.name === 'bob')!;
      root.member.find((member) => member.user_id === bob._id)!.roles.push('Admin');
      const { user } = renderUsers();
      const dialog = await editOwnRoles(user);

      expect(within(dialog).getByText(/you lose access to this page/)).toBeVisible();
      expect(within(dialog).getByRole('button', { name: 'Save roles' })).toBeEnabled();
    });

    it('cannot be deleted by an Admin of another organization', async () => {
      const edge = mockStore.data.organizations.find((org) => org.name === 'edge-lab')!;
      const alice = mockStore.data.users.find((candidate) => candidate.name === 'alice')!;
      edge.member = [{ user_id: alice._id, roles: ['Admin'] }];
      const { user } = renderUsers({ username: 'alice', organizationName: 'edge-lab' });

      expect(within(await findRow('Admin')).getByText('Not in this organization')).toBeVisible();
      await openActions(user, 'Admin');
      expect(await screen.findByRole('menuitem', { name: /^Delete user/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });
  });

  it('adds a user from outside to the organization, and says so', async () => {
    const root = mockStore.data.organizations.find((org) => org.name === 'root')!;
    const dave = mockStore.data.users.find((candidate) => candidate.name === 'dave')!;
    root.member = root.member.filter((member) => member.user_id !== dave._id);
    const { user } = renderUsers();

    await rolesLoaded();
    await openActions(user, 'dave');
    await user.click(await screen.findByRole('menuitem', { name: 'Add to organization' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add dave to your organization' });
    await user.click(within(dialog).getByRole('checkbox', { name: /Application Provider/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add to organization' }));

    await waitFor(() =>
      expect(root.member).toContainEqual({ user_id: dave._id, roles: ['Application_Provider'] }),
    );
  });

  it('closes the one-time password only through its buttons', async () => {
    const { user, router } = renderUsers(undefined, '/users?new=1');
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Username'), 'eve');
    await user.type(within(dialog).getByLabelText('Email address'), 'eve@example.com');
    await user.type(within(dialog).getByLabelText('Password'), 'password-123');
    await user.click(within(dialog).getByRole('checkbox', { name: /Application Provider/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Create user' }));
    const created = await screen.findByRole('dialog', { name: 'User eve created' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copy Password' })).toHaveFocus(),
    );
    expect(screen.getByRole('button', { name: 'Close' })).toBeEnabled();

    await user.keyboard('{Escape}');
    // A click on the overlay; user-event refuses it because the body has no pointer events.
    fireEvent.pointerDown(document.querySelector('[data-slot="dialog-overlay"]')!);
    expect(created).toHaveTextContent('password-123');

    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(created).not.toBeInTheDocument());
    expect(router.state.location.search).toBe('');
  });

  it('is found and extended from the command palette', async () => {
    const { user, router } = renderUsers(undefined, '/help');
    await screen.findByRole('button', { name: 'Find or run anything' });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = await screen.findByRole('combobox', { name: 'Find or run anything' });
    await user.type(input, 'alice@');
    await user.click(await screen.findByRole('option', { name: /alice/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/users'));
    expect(router.state.location.search).toBe('?q=alice');

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await user.click(await screen.findByRole('option', { name: 'Create user' }));
    expect(await screen.findByRole('dialog', { name: 'Create user' })).toBeVisible();
  });
});
