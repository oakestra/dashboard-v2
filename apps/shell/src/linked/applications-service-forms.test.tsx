import type { SlaV2 } from '@oakestra/api';
import { platformQueryKeys } from '@oakestra/dashboard-sdk';
import { http, HttpResponse } from '@oakestra/mocks';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { coreModules, linkedAddons } from '../app/modules';
import { mockServer, mockStore, TEST_API_URL } from '../test/msw';
import { renderApp } from '../test/render';

const APP_ID = '6ae75bea77578493c2f80307';
const FRONTEND_ID = '6ae75bea77578493c2f80308';
const newRoute = `/applications/${APP_ID}/services/new`;

function renderNew() {
  return renderApp({ linked: linkedAddons, route: newRoute });
}

/** Records the SLA body of POST /service/ and lets the mock backend answer as usual. */
function captureCreateBody() {
  const captured: { sla?: SlaV2 } = {};
  mockServer.use(
    http.post(`${TEST_API_URL}/service/`, async ({ request }) => {
      captured.sla = (await request.clone().json()) as SlaV2;
      return undefined;
    }),
  );
  return captured;
}

const sentService = (captured: { sla?: SlaV2 }) => captured.sla!.applications[0]!.microservices[0]!;

const rootOrgId = () => mockStore.data.organizations.find((org) => org.name === 'root')!._id;

function slaFile(document: unknown, name = 'sla.json') {
  return new File([JSON.stringify(document)], name, { type: 'application/json' });
}

const microservice = (name: string) => ({
  microservice_name: name,
  microservice_namespace: 'imported',
  virtualization: 'container',
  code: `docker.io/library/${name}:latest`,
  memory: 128,
  vcpus: 2,
  port: '9000:90/tcp',
  environment: ['MODE=prod'],
});

describe('new service page', () => {
  it('creates a service and navigates to it', async () => {
    const { user, router } = renderNew();
    const before = mockStore.data.services.length;

    await user.type(await screen.findByLabelText('Service name'), 'worker');
    await user.type(screen.getByLabelText('Image or code URL'), 'docker.io/library/busybox');
    await user.click(screen.getByRole('button', { name: 'Add variable' }));
    await user.type(screen.getByLabelText('Variable name 1'), 'MODE');
    await user.type(screen.getByLabelText('Variable value 1'), 'prod');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    await waitFor(() => expect(mockStore.data.services).toHaveLength(before + 1));
    const created = mockStore.data.services.at(-1)!;
    expect(created).toMatchObject({
      microservice_name: 'worker',
      // The application's namespace, not a fixed default.
      microservice_namespace: 'shop',
      applicationID: APP_ID,
    });
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/applications/${APP_ID}/services/${created._id}`,
      ),
    );
  });

  it('shows inline validation errors and sends nothing', async () => {
    const { user } = renderNew();
    const before = mockStore.data.services.length;

    await user.type(await screen.findByLabelText('Service name'), 'not valid!');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(await screen.findByText('Use 1 to 32 letters or digits')).toBeVisible();
    expect(screen.getByText('Enter an image or code URL')).toBeVisible();
    expect(mockStore.data.services).toHaveLength(before);
  });

  it('adds a latency constraint and sends it in the SLA body', async () => {
    const { user } = renderNew();
    await user.type(await screen.findByLabelText('Service name'), 'edge');
    await user.type(screen.getByLabelText('Image or code URL'), 'nginx');
    await user.click(screen.getByRole('button', { name: /^Constraints/ }));
    await user.click(screen.getByRole('button', { name: 'Add constraint' }));
    await user.click(await screen.findByRole('menuitem', { name: /Latency/ }));

    await user.click(screen.getByRole('button', { name: 'Create service' }));
    expect(await screen.findByText('Enter an area, for example munich-1')).toBeVisible();
    // The form moves focus to the first invalid field a frame later; typing before that lands
    // would be redirected mid-word.
    await waitFor(() => expect(screen.getByLabelText('Area')).toHaveFocus());

    await user.type(screen.getByLabelText('Area'), 'munich-1');
    await user.type(screen.getByLabelText('Maximum latency (ms)'), '25');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    await waitFor(() =>
      expect(mockStore.data.services.some((s) => s.microservice_name === 'edge')).toBe(true),
    );
    const created = mockStore.data.services.find((s) => s.microservice_name === 'edge')!;
    expect(created.constraints).toEqual([
      { type: 'latency', area: 'munich-1', threshold: 25, rigidness: 0.9, convergence_time: 300 },
    ]);
  });

  it('fills the form from a v2 SLA file', async () => {
    const { user } = renderNew();
    const input = await screen.findByLabelText('SLA JSON file');

    await user.upload(
      input,
      slaFile({
        sla_version: 'v2.0',
        customerID: rootOrgId(),
        applications: [
          {
            applicationID: APP_ID,
            application_name: 'webshop',
            application_namespace: 'shop',
            microservices: [microservice('imp')],
          },
        ],
      }),
    );

    await waitFor(() => expect(screen.getByLabelText('Service name')).toHaveValue('imp'));
    expect(screen.getByLabelText('Namespace')).toHaveValue('imported');
    expect(screen.getByLabelText('Memory (MB)')).toHaveValue('128');
    expect(screen.getByLabelText('Host port 1')).toHaveValue('9000');
    expect(screen.getByLabelText('Variable name 1')).toHaveValue('MODE');
  });

  it('fills the form from a legacy microservices file', async () => {
    const { user } = renderNew();
    await user.upload(
      await screen.findByLabelText('SLA JSON file'),
      slaFile({ microservices: [microservice('legacy')] }),
    );

    await waitFor(() => expect(screen.getByLabelText('Service name')).toHaveValue('legacy'));
    expect(screen.getByText(/Legacy SLA format/)).toBeVisible();
  });

  it('accepts a file for another customer or application and warns where it will go', async () => {
    const { user } = renderNew();
    const captured = captureCreateBody();
    const input = await screen.findByLabelText('SLA JSON file');

    await user.upload(
      input,
      slaFile({
        sla_version: 'v2.0',
        customerID: 'someoneelse',
        applications: [
          {
            applicationID: 'otherapp',
            application_name: 'webshop',
            application_namespace: 'shop',
            microservices: [microservice('imp')],
          },
        ],
      }),
    );

    expect(await screen.findByText(/made for customer "someoneelse"/)).toBeVisible();
    expect(screen.getByText(/made for application "otherapp"/)).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText('Service name')).toHaveValue('imp'));

    await user.click(screen.getByRole('button', { name: 'Create service' }));
    await waitFor(() => expect(captured.sla).toBeDefined());
    expect(captured.sla!.customerID).toBe(rootOrgId());
    expect(captured.sla!.applications[0]!.applicationID).toBe(APP_ID);
  });

  it('lets the user create every service of a multi-service file', async () => {
    const { user } = renderNew();
    const before = mockStore.data.services.length;
    await user.upload(
      await screen.findByLabelText('SLA JSON file'),
      slaFile({
        sla_version: 'v2.0',
        customerID: rootOrgId(),
        applications: [
          {
            application_name: 'webshop',
            application_namespace: 'shop',
            microservices: [microservice('one'), microservice('two')],
          },
        ],
      }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('This file contains 2 services')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Create all 2 services' }));

    await waitFor(() => expect(mockStore.data.services).toHaveLength(before + 2));
  });

  it('loads one service of a multi-service file into the form', async () => {
    const { user } = renderNew();
    await user.upload(
      await screen.findByLabelText('SLA JSON file'),
      slaFile({ microservices: [microservice('one'), microservice('two')] }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Load two into the form' }));

    await waitFor(() => expect(screen.getByLabelText('Service name')).toHaveValue('two'));
  });
});

describe('creating services', () => {
  async function fillBasics(user: ReturnType<typeof renderNew>['user'], name: string) {
    await user.type(await screen.findByLabelText('Service name'), name);
    await user.type(screen.getByLabelText('Image or code URL'), 'registry/unikernel.tar.gz');
  }

  it('requires an architecture for unikernels and sends it', async () => {
    const { user } = renderNew();
    const captured = captureCreateBody();
    await fillBasics(user, 'uk');
    expect(screen.queryByRole('group', { name: 'Architecture' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Unikernel' }));
    await user.click(screen.getByRole('button', { name: 'Create service' }));
    expect(await screen.findByText('Select at least one architecture')).toBeVisible();
    expect(screen.getByRole('button', { name: '1 field needs attention' })).toBeVisible();
    expect(captured.sla).toBeUndefined();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'amd64' })).toHaveFocus());

    await user.click(screen.getByRole('checkbox', { name: 'amd64' }));
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    await waitFor(() => expect(captured.sla).toBeDefined());
    expect(sentService(captured)).toMatchObject({ virtualization: 'unikernel', arch: ['amd64'] });
  });

  it('does not send an architecture for containers', async () => {
    const { user } = renderNew();
    const captured = captureCreateBody();
    await fillBasics(user, 'plain');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    await waitFor(() => expect(captured.sla).toBeDefined());
    expect(sentService(captured)).not.toHaveProperty('arch');
  });

  it('shows why the backend refused the only service', async () => {
    mockStore.data.services.find((s) => s._id === FRONTEND_ID)!.addresses = { rr_ip: '10.30.0.5' };
    const { user, router } = renderNew();
    const before = mockStore.data.services.length;
    await fillBasics(user, 'clash');
    await user.click(screen.getByRole('button', { name: /^Addresses/ }));
    await user.type(screen.getByLabelText('Round-robin IP (IPv4)'), '10.30.0.5');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(await screen.findByText(/Could not create the service\. clash:/)).toBeVisible();
    expect(
      screen.getByText(/clash: failed to deploy service: Service IP 10\.30\.0\.5/),
    ).toBeVisible();
    expect(mockStore.data.services).toHaveLength(before);
    expect(router.state.location.pathname).toBe(newRoute);
    // The answer was a 200, but nothing was created: the draft stays for another try.
    expect(screen.getByLabelText('Service name')).toHaveValue('clash');
    expect(screen.getByLabelText('Round-robin IP (IPv4)')).toHaveValue('10.30.0.5');
    expect(screen.getByRole('button', { name: 'Create service' })).toBeEnabled();
  });

  it('puts a validation error of the backend on its field', async () => {
    mockServer.use(
      http.post(`${TEST_API_URL}/service/`, () =>
        HttpResponse.json(
          {
            code: 422,
            status: 'Unprocessable Entity',
            errors: {
              json: {
                applications: { 0: { microservices: { 0: { memory: ['Too much memory.'] } } } },
              },
            },
          },
          { status: 422 },
        ),
      ),
    );
    const { user, router } = renderNew();
    await fillBasics(user, 'big');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(await screen.findByText('Too much memory.')).toBeVisible();
    const memory = screen.getByLabelText('Memory (MB)');
    expect(memory).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(memory).toHaveFocus());
    expect(screen.queryByText('Could not create the service')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(newRoute);
  });

  it('shows why the backend refused every service of a file', async () => {
    mockStore.data.services.find((s) => s._id === FRONTEND_ID)!.addresses = { rr_ip: '10.30.0.5' };
    const { user, router } = renderNew();
    const before = mockStore.data.services.length;
    const taken = (name: string) => ({ ...microservice(name), addresses: { rr_ip: '10.30.0.5' } });
    await user.upload(
      await screen.findByLabelText('SLA JSON file'),
      slaFile({
        sla_version: 'v2.0',
        customerID: rootOrgId(),
        applications: [
          {
            application_name: 'webshop',
            application_namespace: 'shop',
            microservices: [taken('one'), taken('two')],
          },
        ],
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Create all 2 services' }));

    expect(await screen.findByText('Could not create the services')).toBeVisible();
    expect(screen.getByText(/Could not create the services\. one:/)).toBeVisible();
    expect(mockStore.data.services).toHaveLength(before);
    expect(router.state.location.pathname).toBe(newRoute);
  });

  it('keeps the refused services of a file with their reasons', async () => {
    mockStore.data.services.find((s) => s._id === FRONTEND_ID)!.addresses = { rr_ip: '10.30.0.5' };
    const { user, router } = renderNew();
    const before = mockStore.data.services.length;
    const withIp = (name: string, rrIp: string) => ({
      ...microservice(name),
      addresses: { rr_ip: rrIp },
    });
    await user.upload(
      await screen.findByLabelText('SLA JSON file'),
      slaFile({
        sla_version: 'v2.0',
        customerID: rootOrgId(),
        applications: [
          {
            application_name: 'webshop',
            application_namespace: 'shop',
            microservices: [withIp('fine', '10.30.0.6'), withIp('taken', '10.30.0.5')],
          },
        ],
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Create all 2 services' }));

    await waitFor(() => expect(mockStore.data.services).toHaveLength(before + 1));
    expect(mockStore.data.services.at(-1)).toMatchObject({ microservice_name: 'fine' });

    // The refused one stays, with the reason and a way to change it.
    const left = await screen.findByRole('dialog', { name: '1 of 2 services created' });
    expect(within(left).getByText(/Service IP 10\.30\.0\.5 is already in use/)).toBeVisible();
    expect(within(left).queryByText('fine.imported')).not.toBeInTheDocument();
    expect(within(left).getByRole('button', { name: 'Load taken into the form' })).toBeVisible();
    expect(router.state.location.pathname).toBe(newRoute);

    await user.click(within(left).getByRole('button', { name: 'Go to application' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/applications/${APP_ID}`));
  });

  it('leaves out services of a file whose name is taken', async () => {
    const { user } = renderNew();
    const before = mockStore.data.services.length;
    await user.upload(
      await screen.findByLabelText('SLA JSON file'),
      slaFile({
        microservices: [
          { ...microservice('frontend'), microservice_namespace: 'shop' },
          microservice('one'),
          microservice('one'),
        ],
      }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText('A service with this name already exists')).toHaveLength(2);
    await user.click(within(dialog).getByRole('button', { name: 'Create 1 service' }));

    await waitFor(() => expect(mockStore.data.services).toHaveLength(before + 1));
  });

  it('refuses a name the application already has', async () => {
    const { user } = renderNew();
    const captured = captureCreateBody();
    await fillBasics(user, 'frontend');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(
      await screen.findByText('A service frontend.shop already exists in this application'),
    ).toBeVisible();
    expect(captured.sla).toBeUndefined();
  });

  it('asks before an import replaces what was typed', async () => {
    const { user } = renderNew();
    await user.type(await screen.findByLabelText('Service name'), 'half');
    const file = slaFile({ microservices: [microservice('imp')] });
    await user.upload(screen.getByLabelText('SLA JSON file'), file);

    const dialog = await screen.findByRole('alertdialog', {
      name: 'Replace the values in the form?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Keep my values' }));
    expect(screen.getByLabelText('Service name')).toHaveValue('half');

    await user.upload(screen.getByLabelText('SLA JSON file'), file);
    await user.click(await screen.findByRole('button', { name: 'Replace with imported values' }));
    await waitFor(() => expect(screen.getByLabelText('Service name')).toHaveValue('imp'));
  });

  it('keeps the draft when the application can no longer be loaded', async () => {
    const { user, services } = renderNew();
    await user.type(await screen.findByLabelText('Service name'), 'half');

    mockServer.use(
      http.get(`${TEST_API_URL}/application/:id`, () =>
        HttpResponse.json({ message: 'not found' }, { status: 404 }),
      ),
    );
    const key = platformQueryKeys.application(APP_ID);
    await act(() => services.queryClient.invalidateQueries({ queryKey: key }));
    await waitFor(() => expect(services.queryClient.getQueryState(key)?.status).toBe('error'));

    expect(screen.getByLabelText('Service name')).toHaveValue('half');
  });

  it('keeps the section summaries up to date', async () => {
    const { user } = renderNew();
    const addresses = await screen.findByRole('button', { name: /^Addresses/ });
    expect(addresses).toHaveTextContent('Allocated by Oakestra');
    await user.click(addresses);
    await user.type(screen.getByLabelText('Round-robin IP (IPv4)'), '10.30.0.7');
    await user.click(addresses);
    expect(addresses).toHaveTextContent('Round-robin 10.30.0.7');

    const advanced = screen.getByRole('button', { name: /^Advanced/ });
    await user.click(advanced);
    await user.click(screen.getByRole('switch', { name: 'Privileged' }));
    await user.click(advanced);
    expect(advanced).toHaveTextContent('Privileged');
  });

  it('returns to the application on cancel and leaves no form behind after creating', async () => {
    const { user, router } = renderApp({ linked: linkedAddons, route: `/applications/${APP_ID}` });
    await user.click(await screen.findByRole('link', { name: /New service/ }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await screen.findByRole('heading', { name: 'webshop' });

    await user.click(await screen.findByRole('link', { name: /New service/ }));
    await fillBasics(user, 'fresh');
    await user.click(screen.getByRole('button', { name: 'Create service' }));
    await screen.findByRole('heading', { name: 'fresh' });
    await act(() => router.navigate(-1));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/applications/${APP_ID}`));
  });

  it('leaves on the first cancel after a login on the way to the form', async () => {
    const { user, router } = renderApp({
      modules: coreModules,
      linked: linkedAddons,
      route: newRoute,
      user: null,
    });
    await user.type(await screen.findByLabelText('Username'), 'Admin');
    await user.type(screen.getByLabelText('Password'), 'Admin');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    await screen.findByRole('heading', { name: 'webshop' });
    expect(router.state.location.pathname).toBe(`/applications/${APP_ID}`);
  });

  it('refreshes the application, which lists the new service ids', async () => {
    const { user, services } = renderNew();
    await fillBasics(user, 'listed');
    const before = services.queryClient.getQueryState(
      platformQueryKeys.application(APP_ID),
    )?.dataUpdatedAt;
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    await waitFor(() => {
      const after = services.queryClient.getQueryState(platformQueryKeys.application(APP_ID));
      expect(after?.dataUpdatedAt).not.toBe(before);
    });
    const application = mockStore.data.applications.find((a) => a._id === APP_ID)!;
    expect(application.microservices).toContain(mockStore.data.services.at(-1)!._id);
  });
});

describe('duplicate service page', () => {
  it('shows a not-found page for an unknown service', async () => {
    renderApp({
      linked: linkedAddons,
      route: `/applications/${APP_ID}/services/nope/duplicate`,
    });

    expect(await screen.findByText('Service not found')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to the application' })).toHaveAttribute(
      'href',
      `/applications/${APP_ID}`,
    );
  });

  it('returns to the original on cancel', async () => {
    const original = `/applications/${APP_ID}/services/${FRONTEND_ID}`;
    const { user, router } = renderApp({ linked: linkedAddons, route: `${original}/duplicate` });
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(original));
  });

  it('names the original and masks environment values', async () => {
    const original = mockStore.data.services.find((s) => s._id === FRONTEND_ID)!;
    original.environment = ['TOKEN=hunter2'];
    const { user } = renderApp({
      linked: linkedAddons,
      route: `/applications/${APP_ID}/services/${FRONTEND_ID}/duplicate`,
    });

    expect(await screen.findByRole('heading', { name: 'Duplicate frontend' })).toBeVisible();
    const value = screen.getByLabelText('Variable value 1');
    expect(value).toHaveAttribute('type', 'password');
    // Every row has its own "Show value"; the row's group says which variable it reveals.
    await user.click(
      within(screen.getByRole('group', { name: 'Variable 1' })).getByRole('button', {
        name: 'Show value',
      }),
    );
    expect(value).toHaveAttribute('type', 'text');
  });

  it('prefills the form from the existing service', async () => {
    renderApp({
      linked: linkedAddons,
      route: `/applications/${APP_ID}/services/${FRONTEND_ID}/duplicate`,
    });

    expect(await screen.findByLabelText('Service name')).toHaveValue('frontendcopy');
    expect(screen.getByLabelText('Namespace')).toHaveValue('shop');
    expect(screen.getByLabelText('Image or code URL')).toHaveValue(
      'docker.io/library/nginx:alpine',
    );
    expect(screen.getByRole('radio', { name: 'Container' })).toBeChecked();
    expect(screen.getByLabelText('Host port 1')).toHaveValue('8081');
    expect(screen.getByLabelText('Container port 1')).toHaveValue('80');
    expect(screen.getByLabelText('Memory (MB)')).toHaveValue('64');
  });

  it('creates the copy as a new service', async () => {
    const { user } = renderApp({
      linked: linkedAddons,
      route: `/applications/${APP_ID}/services/${FRONTEND_ID}/duplicate`,
    });
    const before = mockStore.data.services.length;
    const captured = captureCreateBody();
    await screen.findByDisplayValue('frontendcopy');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    await waitFor(() => expect(mockStore.data.services).toHaveLength(before + 1));
    expect(sentService(captured)).toMatchObject({
      microservice_name: 'frontendcopy',
      microservice_namespace: 'shop',
      port: '8081:80/tcp',
    });
    // Runtime state of the original must not be part of the request.
    for (const key of ['instance_list', 'status', '_id', 'microserviceID', 'job_name', 'image']) {
      expect(sentService(captured)).not.toHaveProperty(key);
    }
    expect(mockStore.data.services.at(-1)!.instance_list).toEqual([]);
  });

  it('creates the copy of a service with a round-robin IP without that IP', async () => {
    const original = mockStore.data.services.find((s) => s._id === FRONTEND_ID)!;
    original.addresses = { rr_ip: '10.30.0.5', RR_ip: '10.30.0.5', closest_ip: '10.30.1.1' };
    original.RR_ip = '10.30.0.5';
    const { user } = renderApp({
      linked: linkedAddons,
      route: `/applications/${APP_ID}/services/${FRONTEND_ID}/duplicate`,
    });
    const before = mockStore.data.services.length;
    const captured = captureCreateBody();
    await screen.findByDisplayValue('frontendcopy');
    expect(screen.getByLabelText('Round-robin IP (IPv4)')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    await waitFor(() => expect(mockStore.data.services).toHaveLength(before + 1));
    expect(sentService(captured).addresses).toEqual({ closest_ip: '10.30.1.1' });
  });

  it('shows and sends the fields the form does not know', async () => {
    const original = mockStore.data.services.find((s) => s._id === FRONTEND_ID)!;
    Object.assign(original, { description: 'Shop window', vgpus: 1, vram: 8000, future: 1 });
    mockStore.data.services.push({ ...original, _id: 'c1', microservice_name: 'frontendcopy' });
    const { user } = renderApp({
      linked: linkedAddons,
      route: `/applications/${APP_ID}/services/${FRONTEND_ID}/duplicate`,
    });
    const captured = captureCreateBody();

    // The first free name.
    expect(await screen.findByLabelText('Service name')).toHaveValue('frontendcopy2');
    expect(screen.getByRole('button', { name: 'Kept as is: future' })).toBeVisible();
    expect(screen.getByLabelText('VRAM per GPU (MiB)')).toHaveValue('8000');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    await waitFor(() => expect(captured.sla).toBeDefined());
    expect(sentService(captured)).toMatchObject({
      description: 'Shop window',
      vram: 8000,
      future: 1,
    });
  });
});
