import { platformQueryKeys } from '@oakestra/dashboard-sdk';
import { http, HttpResponse } from '@oakestra/mocks';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { linkedAddons } from '../app/modules';
import { mockServer, mockStore, TEST_API_URL } from '../test/msw';
import { renderApp } from '../test/render';

function renderApplications(route = '/applications', username = 'alice') {
  return renderApp({
    linked: linkedAddons,
    route,
    user: { username },
  });
}

describe('applications page (linked addon)', () => {
  it("lists only the signed-in user's applications with their service counts", async () => {
    renderApplications();

    const row = (await screen.findByRole('link', { name: 'analytics' })).closest('li')!;
    expect(within(row).getByText('2 services')).toBeVisible();
    expect(await within(row).findByText('Not deployed')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'webshop' })).not.toBeInTheDocument();
    expect(screen.getByTestId('breadcrumbs')).toHaveTextContent('Applications');
  });

  it('marks the figures of a card as last known when its services cannot be refreshed', async () => {
    const { services } = renderApplications();
    const row = (await screen.findByRole('link', { name: 'analytics' })).closest('li')!;
    await within(row).findByText('Not deployed');
    expect(row).not.toHaveTextContent('last known');

    mockServer.use(
      http.get(`${TEST_API_URL}/services/:appId`, () => new HttpResponse(null, { status: 500 })),
    );
    await act(() =>
      services.queryClient.refetchQueries({ queryKey: platformQueryKeys.services() }),
    );

    await waitFor(() => expect(row).toHaveTextContent('last known'));
    expect(within(row).getByText('Not deployed')).toBeVisible();
  });

  it('syncs the search box with ?q=', async () => {
    const { user, router } = renderApplications('/applications?q=zzz', 'Admin');

    expect(await screen.findByRole('searchbox', { name: 'Search Applications' })).toHaveValue(
      'zzz',
    );
    expect(await screen.findByText('No results')).toBeVisible();

    await user.clear(screen.getByRole('searchbox', { name: 'Search Applications' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search Applications' }), 'web');
    await waitFor(() => expect(router.state.location.search).toBe('?q=web'));
    expect(screen.getByRole('link', { name: 'webshop' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'iotpipe' })).not.toBeInTheDocument();
  });

  it('creates an application and shows it', async () => {
    const { user, router } = renderApplications();
    await user.click(await screen.findByRole('button', { name: 'New application' }));
    const dialog = await screen.findByRole('dialog');

    await user.type(within(dialog).getByLabelText('Name'), 'telemetry');
    await user.clear(within(dialog).getByLabelText('Namespace'));
    await user.type(within(dialog).getByLabelText('Namespace'), 'prod');
    await user.type(within(dialog).getByLabelText('Description'), 'Sensor data');
    await user.click(within(dialog).getByRole('button', { name: 'Create application' }));

    // The new application opens right away instead of leaving the user to find its row.
    expect(await screen.findByRole('heading', { name: 'telemetry' })).toBeVisible();
    const created = mockStore.data.applications.find((app) => app.application_name === 'telemetry');
    expect(router.state.location.pathname).toBe(`/applications/${created!._id}`);
    expect(created).toMatchObject({
      application_namespace: 'prod',
      application_desc: 'Sensor data',
      userId: 'alice',
    });
  });

  it('does not open the dialog again on the way back from the created application', async () => {
    const { user, router } = renderApplications('/help');
    await act(() => router.navigate('/applications?new=1'));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'telemetry');
    await user.click(within(dialog).getByRole('button', { name: 'Create application' }));
    expect(await screen.findByRole('heading', { name: 'telemetry' })).toBeVisible();

    await act(() => router.navigate(-1));

    await waitFor(() => expect(router.state.location.pathname).toBe('/help'));
    expect(router.state.location.search).toBe('');
  });

  it('validates the name and namespace before sending', async () => {
    const { user } = renderApplications();
    await user.click(await screen.findByRole('button', { name: 'New application' }));
    const dialog = await screen.findByRole('dialog');

    await user.type(within(dialog).getByLabelText('Name'), 'not valid!');
    await user.click(within(dialog).getByRole('button', { name: 'Create application' }));

    expect(await within(dialog).findByText('Use 1 to 32 letters or digits')).toBeVisible();
    expect(mockStore.data.applications).toHaveLength(4);
  });

  it('shows the backend reason when creating fails', async () => {
    const { user } = renderApplications();
    await user.click(await screen.findByRole('button', { name: 'New application' }));
    const dialog = await screen.findByRole('dialog');

    await user.type(within(dialog).getByLabelText('Name'), 'analytics');
    await user.clear(within(dialog).getByLabelText('Namespace'));
    await user.type(
      within(dialog).getByLabelText('Namespace'),
      mockStore.data.applications.find((a) => a.userId === 'alice')!.application_namespace,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Create application' }));

    expect(await within(dialog).findByRole('alert')).toBeVisible();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('analytics');
  });

  it('edits an application', async () => {
    const { user } = renderApplications();
    await user.click(await screen.findByRole('button', { name: 'Actions for analytics' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');

    const description = within(dialog).getByLabelText('Description');
    await user.clear(description);
    await user.type(description, 'Updated text');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(
      mockStore.data.applications.find((app) => app.application_name === 'analytics')
        ?.application_desc,
    ).toBe('Updated text');
  });

  it('warns that services are deleted along with the application', async () => {
    const { user } = renderApplications();
    await user.click(await screen.findByRole('button', { name: 'Actions for analytics' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('also deletes its 2 services');

    await user.click(within(dialog).getByRole('button', { name: 'Delete application' }));

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'analytics' })).not.toBeInTheDocument(),
    );
    expect(mockStore.data.applications.some((app) => app.application_name === 'analytics')).toBe(
      false,
    );
  });

  it('opens the detail page from the card link', async () => {
    const { user, router } = renderApplications();
    await user.click(await screen.findByRole('link', { name: 'analytics' }));

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/applications\/\w+$/));
    expect(await screen.findByRole('heading', { name: /^analytics/ })).toBeVisible();
  });
});
