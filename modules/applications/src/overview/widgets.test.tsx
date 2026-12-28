import { platformQueryKeys } from '@oakestra/dashboard-sdk';
import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  ApplicationsTile,
  InstancesTile,
  NeedsAttention,
  RecentApplications,
  ServicesTile,
} from '.';

const addon = { addonId: 'applications', basePath: '/applications' };
const user = { username: 'alice', roles: ['Application_Provider'] };

const shop = { _id: 'a1', application_name: 'shop', application_desc: '', microservices: ['s1'] };
const services = [
  {
    _id: 's1',
    microservice_name: 'web',
    status: 'RUNNING',
    instance_list: [
      { instance_number: 0, status: 'RUNNING' },
      { instance_number: 1, status: 'FAILED' },
    ],
  },
  {
    _id: 's2',
    microservice_name: 'worker',
    status: 'NoActiveClusterWithCapacity',
    instance_list: [],
  },
];

function api(applications: readonly object[] = [shop]) {
  return {
    users: { get: () => Promise.resolve({ _id: 'u1', name: 'alice' } as never) },
    applications: { listForUser: () => Promise.resolve(applications as never) },
    services: { listForApplication: () => Promise.resolve(services as never) },
  };
}

function tile(label: string) {
  return screen
    .getByText(label, { selector: 'span' })
    .closest<HTMLElement>('[data-slot="stat-card"]')!;
}

describe('overview widgets', () => {
  it('count applications, services and instances, linking to the applications list', async () => {
    renderInHost(
      <>
        <ApplicationsTile />
        <ServicesTile />
        <InstancesTile />
      </>,
      { api: api(), addon, user },
    );

    await waitFor(() => expect(tile('Applications')).toHaveTextContent('1'));
    await waitFor(() => expect(tile('Services')).toHaveTextContent('2 need attention'));
    expect(tile('Instances')).toHaveTextContent('1/21 failed');
    for (const label of ['Applications', 'Services', 'Instances']) {
      expect(tile(label)).toHaveAttribute('href', '/applications');
    }
  });

  it('do not call an instance with an unknown status running', async () => {
    const odd = [{ ...services[0]!, instance_list: [{ instance_number: 0, status: 'NEW' }] }];
    renderInHost(<InstancesTile />, {
      api: { ...api(), services: { listForApplication: () => Promise.resolve(odd as never) } },
      addon,
      user,
    });

    await waitFor(() => expect(tile('Instances')).toHaveTextContent('0/11 unknown'));
  });

  it('list the services that need attention, worst first, linking below the mount', async () => {
    renderInHost(<NeedsAttention />, { api: api(), addon, user });

    const card = await screen.findByTestId('needs-attention');
    const rows = await within(card).findAllByRole('link');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('web'),
      expect.stringContaining('worker'),
    ]);
    expect(rows[0]).toHaveAttribute('href', '/applications/a1/services/s1');
  });

  it('show recent applications with a way to create one', async () => {
    const events = userEvent.setup();
    renderInHost(<RecentApplications />, { api: api(), addon, user });

    const link = await screen.findByRole('link', { name: /shop/ });
    expect(link).toHaveAttribute('href', '/applications/a1');
    await events.click(screen.getByRole('button', { name: /New application/ }));
    expect(await screen.findByRole('dialog', { name: 'New application' })).toBeVisible();
  });

  it('guide someone without applications and render no attention list for them', async () => {
    renderInHost(
      <>
        <NeedsAttention />
        <RecentApplications />
      </>,
      { api: api([]), addon, user },
    );

    expect(await screen.findByText('Deploy your first service')).toBeVisible();
    expect(screen.queryByTestId('needs-attention')).not.toBeInTheDocument();
    expect(screen.queryByText('Recent applications')).not.toBeInTheDocument();
  });

  it('show a failed load in place of the recent applications', async () => {
    renderInHost(<RecentApplications />, {
      api: { ...api(), applications: { listForUser: () => Promise.reject(new Error('down')) } },
      addon,
      user,
    });

    expect(await screen.findByText('Could not load your applications')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  it('never call it healthy when the services of an application did not load', async () => {
    const broken = { ...shop, _id: 'a2', application_name: 'broken' };
    const healthy = [
      { ...services[0]!, instance_list: [{ instance_number: 0, status: 'RUNNING' }] },
    ];
    let fail = true;
    renderInHost(
      <>
        <ServicesTile />
        <NeedsAttention />
        <RecentApplications />
      </>,
      {
        api: {
          ...api([shop, broken]),
          services: {
            listForApplication: (id: string) =>
              id === 'a2' && fail
                ? Promise.reject(new Error('boom'))
                : Promise.resolve(healthy as never),
          },
        },
        addon,
        user,
      },
    );

    const card = await screen.findByTestId('needs-attention');
    expect(
      await within(card).findByText('Could not load the services of 1 application'),
    ).toBeVisible();
    expect(within(card).queryByText(/All services are running/)).not.toBeInTheDocument();
    expect(tile('Services')).toHaveTextContent('1 application not loaded');
    const row = screen.getByRole('link', { name: /broken/ });
    expect(row.closest('li')).toHaveTextContent('Services not loaded');

    fail = false;
    await userEvent.click(within(card).getByRole('button', { name: 'Try again' }));
    expect(await within(card).findByText(/All services are running/)).toBeVisible();
  });

  it('say that the services are not current when a refresh fails', async () => {
    const list = vi.fn(() => Promise.resolve(services as never));
    const { queryClient } = renderInHost(<NeedsAttention />, {
      api: { ...api(), services: { listForApplication: list } },
      addon,
      user,
    });
    const card = await screen.findByTestId('needs-attention');
    expect(await within(card).findAllByRole('link')).toHaveLength(2);
    expect(within(card).queryByRole('status')).toBeNull();

    list.mockImplementation(() => Promise.reject(new Error('down')));
    await act(() => queryClient.refetchQueries({ queryKey: platformQueryKeys.services() }));

    expect(await within(card).findByText('Could not refresh your services')).toBeVisible();
    expect(within(card).getAllByRole('link')).toHaveLength(2);

    list.mockImplementation(() => Promise.resolve(services as never));
    await userEvent.click(within(card).getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(within(card).queryByText('Could not refresh your services')).toBeNull(),
    );
  });
});
