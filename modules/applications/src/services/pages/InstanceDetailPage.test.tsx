import type { Service } from '@oakestra/api';
import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { InstanceDetailPage } from './InstanceDetailPage';

const service = {
  _id: 's1',
  microservice_name: 'frontend',
  status: 'RUNNING',
  instance_list: [{ instance_number: 0, status: 'RUNNING', cluster_id: 'eu/1' }],
} as unknown as Service;
const clusters = [
  { _id: 'eu/1', cluster_name: 'edge', active: true, last_modified_timestamp: new Date() },
];

function renderPage(features?: string[]) {
  return renderInHost(<InstanceDetailPage />, {
    api: {
      services: { get: () => Promise.resolve(service) },
      clusters: { list: () => Promise.resolve(clusters as never) },
    },
    user: { username: 'Admin', roles: ['Admin'] },
    features,
    route: '/applications/a1/services/s1/instances/0',
    path: '/applications/:appId/services/:serviceId/instances/:instanceNumber',
    addon: { addonId: 'applications', basePath: '/applications' },
  });
}

it('links the cluster with its id as one path segment', async () => {
  renderPage();
  expect(await screen.findByRole('link', { name: 'edge' })).toHaveAttribute(
    'href',
    '/infrastructure/clusters/eu%2F1',
  );
});

it('names the cluster without a link when the infrastructure pages are off', async () => {
  renderPage(['applications']);
  expect((await screen.findAllByText('edge')).length).toBeGreaterThan(0);
  expect(screen.queryByRole('link', { name: 'edge' })).toBeNull();
});
