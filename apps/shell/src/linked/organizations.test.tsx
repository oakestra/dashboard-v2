import { platformQueryKeys } from '@oakestra/dashboard-sdk';
import { HttpResponse, http } from '@oakestra/mocks';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { linkedAddons } from '../app/modules';
import { mockServer, mockStore, TEST_API_URL } from '../test/msw';
import { renderApp } from '../test/render';

function renderOrgs(route = '/organizations', user?: Parameters<typeof renderApp>[0]['user']) {
  return renderApp({ linked: linkedAddons, route, user });
}

const orgByName = (name: string) => mockStore.data.organizations.find((o) => o.name === name)!;

// The organizations package in the real shell: router, layout, role guard and MSW backend.
describe('organizations list', () => {
  it('shows names and member counts', async () => {
    renderOrgs();
    const card = (await screen.findByRole('link', { name: 'root' })).closest('li')!;
    expect(within(card).getByText('5 members')).toBeVisible();
    expect(within(card).getByText('1 admin')).toBeVisible();
    expect(screen.getByRole('link', { name: 'edge-lab' })).toBeVisible();
  });

  it('creates an organization', async () => {
    let body: unknown;
    mockServer.use(
      http.post(`${TEST_API_URL}/organization/`, async ({ request }) => {
        body = await request.clone().json();
        // Returning nothing falls through to the default handler.
        return undefined;
      }),
    );
    const { user } = renderOrgs();
    await user.click(await screen.findByRole('button', { name: 'Create organization' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'campus');
    await user.click(within(dialog).getByRole('button', { name: 'Create organization' }));

    expect(await screen.findByRole('link', { name: 'campus' })).toBeVisible();
    expect(body).toEqual({ name: 'campus', member: [] });
    expect(orgByName('campus').member).toEqual([]);
  });

  it('keeps the dialog and the typed name when creating fails', async () => {
    mockServer.use(
      http.post(`${TEST_API_URL}/organization/`, () =>
        HttpResponse.json({ message: 'Organization name already exists' }, { status: 409 }),
      ),
    );
    const { user } = renderOrgs();
    await user.click(await screen.findByRole('button', { name: 'Create organization' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'campus');
    await user.click(within(dialog).getByRole('button', { name: 'Create organization' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Organization name already exists',
    );
    expect(within(dialog).getByLabelText('Name')).toHaveValue('campus');
    expect(screen.getByRole('dialog')).toBeVisible();
  });

  it('deletes an organization after confirmation', async () => {
    const { user } = renderOrgs();
    await user.click(await screen.findByRole('button', { name: 'Actions for edge-lab' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete organization' }));
    await user.click(await screen.findByRole('button', { name: 'Delete organization' }));

    await waitFor(() =>
      expect(mockStore.data.organizations.some((o) => o.name === 'edge-lab')).toBe(false),
    );
  });

  it('keeps the search in the URL and opens an organization from its card', async () => {
    const { user, router } = renderOrgs('/organizations?q=edge');

    expect(await screen.findByRole('link', { name: 'edge-lab' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'root' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'edge-lab' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/organizations/${orgByName('edge-lab')._id}`),
    );
  });

  it('does not offer deleting the root organization', async () => {
    renderOrgs();
    await screen.findByRole('link', { name: 'root' });
    expect(screen.queryByRole('button', { name: 'Actions for root' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions for edge-lab' })).toBeEnabled();
  });

  it('refuses users without the Admin role', async () => {
    renderOrgs('/organizations', { username: 'carol' });
    expect(await screen.findByText(/do not have permission/i)).toBeVisible();
  });
});

describe('organization names', () => {
  it.each([
    ['root', 'reserved for the default organization'],
    ['ROOT', 'reserved for the default organization'],
    [' Edge-Lab ', 'An organization with this name already exists'],
  ])('does not create a second %s', async (name, message) => {
    const { user } = renderOrgs('/organizations?new=1');
    const dialog = await screen.findByRole('dialog', { name: 'Create organization' });
    await user.type(within(dialog).getByLabelText('Name'), name);
    await user.click(within(dialog).getByRole('button', { name: 'Create organization' }));

    expect(await within(dialog).findByText(new RegExp(message))).toBeVisible();
    expect(mockStore.data.organizations).toHaveLength(2);
  });

  it('lets a rename keep or change the case of the own name, but not take another', async () => {
    mockStore.data.organizations.push({ _id: 'campus', name: 'campus', member: [] });
    const { user } = renderOrgs('/organizations/campus');
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'edge-lab');
    await user.click(within(dialog).getByRole('button', { name: 'Rename organization' }));
    expect(await within(dialog).findByText(/already exists/)).toBeVisible();

    await user.clear(name);
    await user.type(name, 'Campus');
    await user.click(within(dialog).getByRole('button', { name: 'Rename organization' }));
    expect(await screen.findByRole('heading', { name: 'Campus' })).toBeVisible();
  });
});

describe('the organization of the session', () => {
  it('cannot be deleted from the list or its page', async () => {
    const edge = orgByName('edge-lab');
    const alice = mockStore.data.users.find((u) => u.name === 'alice')!;
    edge.member = [{ user_id: alice._id, roles: ['Admin'] }];
    const session = { username: 'alice', organizationName: 'edge-lab' };
    const { user } = renderOrgs('/organizations', session);

    await user.click(await screen.findByRole('button', { name: 'Actions for edge-lab' }));
    const item = await screen.findByRole('menuitem', { name: /^Delete organization/ });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveTextContent('You are logged in to this organization');
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('link', { name: 'edge-lab' }));
    await user.click(await screen.findByRole('button', { name: 'More actions' }));
    expect(await screen.findByRole('menuitem', { name: /^Delete organization/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});

describe('organization detail', () => {
  it('keeps members somebody else added since the page loaded', async () => {
    const edge = orgByName('edge-lab');
    const [, alice, bob, carol] = mockStore.data.users;
    edge.member = [
      { user_id: alice!._id, roles: ['Application_Provider'] },
      { user_id: bob!._id, roles: ['Infrastructure_Provider'] },
    ];
    const { user } = renderOrgs(`/organizations/${edge._id}`);
    await screen.findByRole('button', { name: 'Actions for bob' });
    const added = { user_id: carol!._id, roles: ['Application_Provider'] };
    edge.member = [...edge.member, added];

    await user.click(screen.getByRole('button', { name: 'Actions for bob' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove member' }));
    await user.click(await screen.findByRole('button', { name: 'Remove member' }));
    await waitFor(() =>
      expect(orgByName('edge-lab').member.map((member) => member.user_id)).toEqual([
        alice!._id,
        carol!._id,
      ]),
    );
  });

  it('keeps members somebody else added when renaming', async () => {
    const edge = orgByName('edge-lab');
    const { user } = renderOrgs(`/organizations/${edge._id}`);
    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const added = { user_id: mockStore.data.users[1]!._id, roles: ['Application_Provider'] };
    edge.member = [added];

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Rename organization' }));

    expect(await screen.findByRole('heading', { name: 'edge-lab-2' })).toBeVisible();
    expect(orgByName('edge-lab-2').member).toEqual([added]);
  });

  it('keeps the page and an open dialog when a refetch fails', async () => {
    const { user, services } = renderOrgs(`/organizations/${orgByName('root')._id}`);
    await user.click(await screen.findByRole('button', { name: 'Actions for alice' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Infrastructure Provider/ }));

    mockServer.use(
      http.get(`${TEST_API_URL}/organization/`, () =>
        HttpResponse.json({ message: 'boom' }, { status: 500 }),
      ),
    );
    await act(() =>
      services.queryClient.refetchQueries({ queryKey: platformQueryKeys.organizations() }),
    );

    expect(
      within(screen.getByRole('dialog', { name: 'Edit roles of alice' })).getByRole('checkbox', {
        name: /Infrastructure Provider/,
      }),
    ).toBeChecked();
  });

  it('keeps the member search in the URL', async () => {
    const { user, router } = renderOrgs(`/organizations/${orgByName('root')._id}?q=bob`);
    await screen.findByRole('button', { name: 'Actions for bob' });
    expect(screen.queryByRole('button', { name: 'Actions for alice' })).not.toBeInTheDocument();

    const search = screen.getByRole('searchbox', { name: 'Search Members' });
    await user.clear(search);
    await user.type(search, 'ali');
    await waitFor(() => expect(router.state.location.search).toBe('?q=ali'));
  });

  it('resolves member names and sends the full member list when adding', async () => {
    const edge = orgByName('edge-lab');
    let body: unknown;
    mockServer.use(
      http.put(`${TEST_API_URL}/organization/:id`, async ({ request }) => {
        body = await request.clone().json();
        return undefined;
      }),
    );
    const { user } = renderOrgs(`/organizations/${edge._id}`);

    // The empty state repeats the header's button.
    await screen.findByText('No members yet');
    await user.click(screen.getAllByRole('button', { name: 'Add member' })[0]!);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('combobox', { name: 'User' }));
    await user.type(await screen.findByRole('combobox', { name: 'Search User' }), 'bo');
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    await user.click(screen.getByRole('option', { name: 'bob' }));
    await user.click(within(dialog).getByRole('checkbox', { name: /Infrastructure Provider/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add member' }));

    const bob = mockStore.data.users.find((u) => u.name === 'bob')!;
    const expected = {
      name: 'edge-lab',
      member: [{ user_id: bob._id, roles: ['Infrastructure_Provider'] }],
    };
    await waitFor(() => expect(body).toEqual(expected));
    const members = await screen.findByRole('list', { name: 'Members' });
    expect(await within(members).findByText('bob')).toBeVisible();
  });

  it('edits roles and removes a member', async () => {
    const root = orgByName('root');
    const { user } = renderOrgs(`/organizations/${root._id}`);

    await user.click(await screen.findByRole('button', { name: 'Actions for alice' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Infrastructure Provider/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save roles' }));

    const alice = mockStore.data.users.find((u) => u.name === 'alice')!;
    await waitFor(() =>
      expect(orgByName('root').member.find((m) => m.user_id === alice._id)?.roles).toEqual([
        'Application_Provider',
        'Infrastructure_Provider',
      ]),
    );

    await user.click(await screen.findByRole('button', { name: 'Actions for alice' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove member' }));
    await user.click(await screen.findByRole('button', { name: 'Remove member' }));
    await waitFor(() =>
      expect(orgByName('root').member.some((m) => m.user_id === alice._id)).toBe(false),
    );
    expect(orgByName('root').member).toHaveLength(4);
  });

  it('renames an organization and keeps its members', async () => {
    const edge = orgByName('edge-lab');
    edge.member = [{ user_id: mockStore.data.users[1]!._id, roles: ['Application_Provider'] }];
    const members = structuredClone(edge.member);
    let body: unknown;
    mockServer.use(
      http.put(`${TEST_API_URL}/organization/:id`, async ({ request }) => {
        body = await request.clone().json();
        return undefined;
      }),
    );
    const { user } = renderOrgs(`/organizations/${edge._id}`);

    await user.click(await screen.findByRole('button', { name: 'Rename' }));
    const dialog = await screen.findByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Name'));
    await user.type(within(dialog).getByLabelText('Name'), 'campus');
    await user.click(within(dialog).getByRole('button', { name: 'Rename organization' }));

    expect(await screen.findByRole('heading', { name: 'campus' })).toBeVisible();
    expect(body).toEqual({ name: 'campus', member: members });
    // The crumb reads the organization list the rename invalidated.
    await waitFor(() =>
      expect(screen.getByTestId('breadcrumbs')).toHaveTextContent('Organizationscampus'),
    );
    expect(orgByName('campus').member).toEqual(members);
  });

  it('does not offer renaming the root organization', async () => {
    renderOrgs(`/organizations/${orgByName('root')._id}`);
    expect(await screen.findByText(/cannot be renamed or deleted/)).toBeVisible();
    expect(screen.getByText('Default')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
  });

  it('summarizes the members and deletes a non-root organization from the header menu', async () => {
    const org = orgByName('edge-lab');
    const { user, router } = renderOrgs(`/organizations/${org._id}`);

    expect(await screen.findByTestId('member-summary')).toHaveTextContent(/^\d+ members?$/);
    expect(screen.getByText(/^\d+ admins?$/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete organization' }));
    await user.click(await screen.findByRole('button', { name: 'Delete organization' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/organizations'));
    expect(mockStore.data.organizations.some((o) => o.name === 'edge-lab')).toBe(false);
  });

  it('explains when every user is already a member', async () => {
    const org = orgByName('edge-lab');
    org.member = mockStore.data.users.map((u) => ({ user_id: u._id, roles: ['Admin'] }));
    const { user } = renderOrgs(`/organizations/${org._id}`);

    await user.click(await screen.findByRole('button', { name: 'Add member' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('All users are members')).toBeVisible();
    expect(within(dialog).queryByRole('combobox', { name: 'User' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Create a user' })).toHaveAttribute(
      'href',
      '/users',
    );
  });

  it('does not offer to create a user when a preset drops the users module', async () => {
    const org = orgByName('edge-lab');
    org.member = mockStore.data.users.map((u) => ({ user_id: u._id, roles: ['Admin'] }));
    const { user } = renderApp({
      linked: linkedAddons,
      route: `/organizations/${org._id}`,
      preset: { modules: ['organizations'], home: '/organizations' },
    });

    await user.click(await screen.findByRole('button', { name: 'Add member' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('All users are members')).toBeVisible();
    expect(within(dialog).queryByRole('link', { name: 'Create a user' })).not.toBeInTheDocument();
  });

  it('does not let you remove yourself', async () => {
    const { user } = renderOrgs(`/organizations/${orgByName('root')._id}`);
    await user.click(await screen.findByRole('button', { name: 'Actions for Admin' }));
    expect(await screen.findByRole('menuitem', { name: /^Remove member/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Actions for alice' }));
    expect(await screen.findByRole('menuitem', { name: 'Remove member' })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('refuses to demote the last Admin of the root organization', async () => {
    const root = orgByName('root');
    const { user } = renderOrgs(`/organizations/${root._id}`);

    await user.click(await screen.findByRole('button', { name: 'Actions for Admin' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /^Admin/ }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/at least one Admin/);
    expect(within(dialog).getByRole('button', { name: 'Save roles' })).toBeDisabled();
  });

  it('allows demoting an Admin of another organization or of a root with a second Admin', async () => {
    const root = orgByName('root');
    const alice = mockStore.data.users.find((u) => u.name === 'alice')!;
    root.member.find((m) => m.user_id === alice._id)!.roles.push('Admin');
    const { user } = renderOrgs(`/organizations/${root._id}`);

    await user.click(await screen.findByRole('button', { name: 'Actions for alice' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit roles' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /^Admin/ }));

    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save roles' })).toBeEnabled();
  });

  it('shows a not-found state for an unknown organization', async () => {
    renderOrgs('/organizations/nope');
    expect(await screen.findByText('Organization not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to organizations' })).toHaveAttribute(
      'href',
      '/organizations',
    );
  });
});
