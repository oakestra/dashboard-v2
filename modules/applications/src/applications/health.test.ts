import type { Service } from '@oakestra/api';
import { describe, expect, it } from 'vitest';

import { applicationHealth, describeServiceCounts } from './health';

const clusters = new Map([
  ['on', { active: true, last_modified_timestamp: new Date() }],
  ['off', { active: false, last_modified_timestamp: new Date(0) }],
]);

function service(status: string | undefined, instances: string[] = [], cluster_id = 'on'): Service {
  return {
    _id: 's',
    microservice_name: 's',
    microservice_namespace: 'default',
    status,
    instance_list: instances.map((instanceStatus, index) => ({
      instance_number: index,
      status: instanceStatus,
      cluster_id,
    })),
  } as unknown as Service;
}

const running = () => service('RUNNING', ['RUNNING']);
const unplaced = () => service('NoActiveClusterWithCapacity');

function rate(...services: Service[]) {
  const health = applicationHealth(services, clusters);
  return [health.label, health.tone, describeServiceCounts(health)];
}

describe('applicationHealth', () => {
  it.each([
    ['no services', [], ['Empty', 'neutral', '0 services']],
    ['nothing deployed', [service(undefined)], ['Not deployed', 'neutral', '1 service']],
    ['a leftover status', [service('RUNNING')], ['Not deployed', 'neutral', '1 service']],
    ['all running', [running()], ['Healthy', 'success', '1 of 1 service running']],
    [
      'one undeployed service',
      [running(), service(undefined)],
      ['Partly deployed', 'neutral', '1 of 2 services running'],
    ],
    ['a request', [service('REQUESTED')], ['Deploying', 'info', '0 of 1 service running']],
    [
      'nothing placed',
      [unplaced(), unplaced()],
      ['Down', 'destructive', '0 of 2 services running'],
    ],
    [
      'one crashed instance next to running ones',
      [service('RUNNING', ['RUNNING', 'FAILED'])],
      ['Degraded', 'warning', '1 of 1 service running'],
    ],
    [
      'one unplaced service next to a running one',
      [running(), unplaced()],
      ['Degraded', 'warning', '1 of 2 services running'],
    ],
    [
      'only finished one-shot services',
      [service('COMPLETED', ['COMPLETED'])],
      ['Completed', 'success', '1 service completed'],
    ],
    [
      'a finished one next to a running one',
      [running(), service('COMPLETED', ['COMPLETED'])],
      ['Healthy', 'success', '1 of 1 service running, 1 completed'],
    ],
    [
      'a status nobody knows',
      [service('RUNNING', ['SOMETHING_NEW'])],
      ['Unknown', 'neutral', '0 of 1 service running'],
    ],
    [
      'an unknown status next to a finished instance',
      [service('COMPLETED', ['COMPLETED', 'SOMETHING_NEW'])],
      ['Unknown', 'neutral', '0 of 1 service running'],
    ],
    [
      'an unknown status next to a running service',
      [running(), service('RUNNING', ['SOMETHING_NEW'])],
      ['Partly unknown', 'neutral', '1 of 2 services running'],
    ],
    [
      'an instance being removed',
      [service('RUNNING', ['TERMINATING'])],
      ['Stopping', 'neutral', '0 of 1 service running'],
    ],
    [
      'an instance being removed next to a running one',
      [service('RUNNING', ['RUNNING', 'TERMINATING'])],
      ['Healthy', 'success', '1 of 1 service running'],
    ],
    [
      'an instance starting while another is removed',
      [service('RUNNING', ['TERMINATING', 'CREATING'])],
      ['Deploying', 'info', '0 of 1 service running'],
    ],
  ])('%s', (_name, services, expected) => {
    expect(rate(...services)).toEqual(expected);
  });

  it('does not call an instance without a status completed', () => {
    const missing = service('RUNNING', ['RUNNING']);
    missing.instance_list[0]!.status = undefined;
    expect(rate(missing).slice(0, 2)).toEqual(['Unknown', 'neutral']);
  });

  it('never calls an instance on a silent cluster running, healthy or failed', () => {
    const silent = (status: string) => service(status, [status], 'off');
    expect(rate(silent('RUNNING'))).toEqual([
      'Last known',
      'neutral',
      '0 of 1 service running, 1 instance last known',
    ]);
    expect(rate(silent('FAILED'))[0]).toBe('Last known');
    expect(rate(running(), silent('RUNNING'))[0]).toBe('Partly last known');
    expect(applicationHealth([silent('RUNNING')], clusters).stale).toBe(true);
  });

  it('does not flash "last known" before the clusters are loaded', () => {
    expect(applicationHealth([service('RUNNING', ['RUNNING'], 'off')], new Map()).label).toBe(
      'Healthy',
    );
  });
});
