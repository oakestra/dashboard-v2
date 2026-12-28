import { describe, expect, it } from 'vitest';

import type { Instance, Service } from './models/service.ts';
import {
  clustersById,
  compareTones,
  describeStatus,
  instanceState,
  isMeasured,
  isPlacementFailure,
  isWorkerPlacementFailure,
  placedInstances,
  schedulerDetail,
  serviceAttention,
  serviceState,
  shortWorkerId,
  summarizeInstances,
  unplacedInstances,
} from './status.ts';

function service(status: string | undefined, instances: string[] = []): Service {
  return {
    status,
    instance_list: instances.map((instance, index) => ({
      instance_number: index,
      status: instance,
    })),
  } as unknown as Service;
}

describe('shortWorkerId', () => {
  it('keeps a short id and shortens a long one to its tail', () => {
    expect(shortWorkerId('worker-1')).toBe('worker-1');
    expect(shortWorkerId('65a1b2c3d4e5f60718293a4b')).toBe('293a4b');
  });
});

describe('isPlacementFailure', () => {
  it.each([
    'NoActiveClusterWithCapacity',
    'NO_WORKER_CAPACITY',
    'NoWorkerCapacity',
    'NO_QUALIFIED_WORKER_FOUND',
    'NO_NODE_FOUND',
    'TargetClusterNotFound',
    'TargetClusterNotActive',
    'TargetClusterNoCapacity',
    'NoGpuCapacity',
  ])('%s is a placement failure', (status) => {
    expect(isPlacementFailure(status)).toBe(true);
    expect(describeStatus(status).tone).toBe('warning');
  });

  it.each(['NODE_SCHEDULED', 'NOTHING', 'RUNNING', 'FAILED', undefined])('%s is not', (status) => {
    expect(isPlacementFailure(status)).toBe(false);
  });

  it('words target cluster reasons separately', () => {
    expect(describeStatus('TargetClusterNotActive').label).toBe('Target cluster not active');
    expect(describeStatus('TargetClusterNotFound').label).not.toBe(
      describeStatus('TargetClusterNotActive').label,
    );
  });
});

describe('serviceState', () => {
  it.each([
    // Undeploying the last instance writes the old status back.
    ['RUNNING', 'not-deployed', 'Not deployed'],
    ['COMPLETED', 'not-deployed', 'Not deployed'],
    ['CLUSTER_SCHEDULED', 'not-deployed', 'Not deployed'],
    ['NODE_SCHEDULED', 'not-deployed', 'Not deployed'],
    [undefined, 'not-deployed', 'Not deployed'],
    ['REQUESTED', 'requested', 'Requested'],
    ['FAILED', 'failed', 'Failed'],
    ['DEAD', 'failed', 'Crashed'],
    ['NoGpuCapacity', 'unplaced', 'No GPU capacity'],
  ])('%s without an instance is %s', (status, kind, label) => {
    expect(serviceState(service(status))).toMatchObject({ kind, label });
  });

  it('treats an unknown status without an instance as abnormal, next to instances as neutral', () => {
    expect(serviceState(service('NoQuantumCapacity'))).toMatchObject({
      kind: 'unknown',
      tone: 'warning',
      label: 'NoQuantumCapacity',
    });
    expect(serviceState(service('MIGRATING', ['RUNNING'])).tone).toBe('neutral');
  });

  it('reads the placement failure of an instance unless something is on the way', () => {
    expect(serviceState(service('RUNNING', ['RUNNING', 'NO_WORKER_CAPACITY']))).toMatchObject({
      kind: 'unplaced',
      status: 'NO_WORKER_CAPACITY',
    });
    expect(serviceState(service('REQUESTED', ['NO_WORKER_CAPACITY'])).kind).toBe('pending');
  });
});

const on = (cluster_id: string | undefined, status = 'RUNNING') =>
  ({ instance_number: 0, status, cluster_id }) as Instance;

describe('placedInstances and unplacedInstances', () => {
  const instances = [
    on('c1'),
    on('c1', 'NO_WORKER_CAPACITY'),
    on('gone'),
    on(undefined, 'REQUESTED'),
  ];
  const spread = { instance_list: instances } as Service;

  it('split the instances, a turned down one is never placed', () => {
    expect(placedInstances(spread)).toEqual([instances[0], instances[2]]);
    expect(unplacedInstances(spread)).toEqual([instances[1], instances[3]]);
  });

  it('count an unregistered cluster as no place when the clusters are given', () => {
    expect(placedInstances(spread, new Set(['c1']))).toEqual([instances[0]]);
    expect(unplacedInstances(spread, new Set(['c1']))).toHaveLength(3);
  });
});

describe('instanceState', () => {
  const clusters = clustersById([
    { _id: 'c1', active: true, last_modified_timestamp: new Date() },
    { _id: 'off', active: false, last_modified_timestamp: new Date(0) },
  ]);

  it('is stale on a cluster that stopped reporting, and keeps the last status', () => {
    expect(instanceState(on('off'), clusters)).toMatchObject({ stale: true, label: 'Running' });
    expect(instanceState(on('c1'), clusters).stale).toBe(false);
  });

  it('is not stale while the clusters are unknown, or when the cluster turned it down', () => {
    expect(instanceState(on('off'), new Map()).stale).toBe(false);
    expect(instanceState(on('off', 'NO_WORKER_CAPACITY'), clusters).stale).toBe(false);
  });

  it('only calls figures measured that are current and from a working instance', () => {
    const busy = (instance: Instance) => ({ ...instance, cpu_percent: 5 });
    const measured = (instance: Instance) =>
      isMeasured(instance, instanceState(instance, clusters));
    expect(measured(busy(on('c1')))).toBe(true);
    expect(measured(on('c1'))).toBe(false);
    expect(measured(busy(on('off')))).toBe(false);
    expect(measured(busy(on('c1', 'FAILED')))).toBe(false);
  });

  it('is counted apart from running, like a finished one-shot instance', () => {
    const instances = [
      on('c1'),
      on('off'),
      on('off', 'FAILED'),
      on('c1', 'COMPLETED'),
      on('c1', 'REQUESTED'),
      on('c1', 'NO_WORKER_CAPACITY'),
    ];
    expect(summarizeInstances(instances, clusters)).toEqual({
      tone: 'warning',
      total: 6,
      running: 1,
      completed: 1,
      pending: 1,
      failed: 1,
      stale: 2,
      other: 0,
    });
    expect(summarizeInstances([], clusters).tone).toBe('neutral');
  });
});

describe('serviceAttention', () => {
  it('reports a placement failure of the service itself', () => {
    expect(serviceAttention(service('NO_WORKER_CAPACITY'))).toMatchObject({
      kind: 'service',
      tone: 'warning',
    });
  });

  it('reports failing instances of a healthy service', () => {
    expect(serviceAttention(service('RUNNING', ['RUNNING', 'FAILED', 'DEAD']))).toMatchObject({
      kind: 'instances',
      tone: 'destructive',
      failing: 2,
      status: 'FAILED',
    });
  });

  it('reports an unknown status on a service without instances', () => {
    expect(serviceAttention(service('NoQuantumCapacity'))).toMatchObject({
      kind: 'service',
      tone: 'warning',
    });
    expect(serviceAttention(service('RUNNING'))?.kind).toBe('undeployed');
  });

  it('flags undeployed services but not ones being scheduled or running', () => {
    expect(serviceAttention(service(undefined))?.kind).toBe('undeployed');
    expect(serviceAttention(service('REQUESTED'))).toBeNull();
    expect(serviceAttention(service('RUNNING', ['RUNNING']))).toBeNull();
  });
});

describe('schedulerDetail', () => {
  it('drops the placeholder the scheduler leaves on a failed service', () => {
    const placeholder = 'Waiting for scheduling decision';
    expect(schedulerDetail(placeholder)).toBeUndefined();
    expect(describeStatus('FAILED', placeholder).hint).toBe('');
    expect(describeStatus('FAILED', 'image pull failed').hint).toBe('image pull failed');
  });
});

describe('compareTones', () => {
  it('sorts the worst tone first', () => {
    const tones = ['neutral', 'success', 'destructive', 'info', 'warning'] as const;
    expect([...tones].sort(compareTones)).toEqual([
      'destructive',
      'warning',
      'info',
      'success',
      'neutral',
    ]);
  });
});

describe('isWorkerPlacementFailure', () => {
  it('tells a cluster giving up from the root scheduler, in either spelling', () => {
    expect(isWorkerPlacementFailure('NO_WORKER_CAPACITY')).toBe(true);
    expect(isWorkerPlacementFailure('NoWorkerCapacity')).toBe(true);
    expect(isWorkerPlacementFailure('NoActiveClusterWithCapacity')).toBe(false);
    expect(isWorkerPlacementFailure(undefined)).toBe(false);
  });
});
