import type { Cluster, Service } from '@oakestra/api';
import { describe, expect, it } from 'vitest';

import {
  buildInfrastructureTopology,
  parseInfraNodeId,
  restNodeId,
  undrawnWorkers,
  workerNodeId,
} from './topology';

const cluster = (overrides: Partial<Cluster>) =>
  ({
    _id: 'c',
    cluster_name: 'c',
    active: true,
    virtualization: [],
    last_modified_timestamp: new Date(),
    ...overrides,
  }) as Cluster;

const service = (name: string, instances: Record<string, unknown>[]) =>
  ({ _id: name, microservice_name: name, instance_list: instances }) as unknown as Service;

const clusters = [
  cluster({ _id: 'b', cluster_name: 'edge-b', active_nodes: 3 }),
  cluster({ _id: 'a', cluster_name: 'edge-a', active_nodes: 1 }),
  cluster({ _id: 's', cluster_name: 'silent', active: false }),
  cluster({ _id: 'n', cluster_name: 'never', active: false, last_modified_timestamp: undefined }),
];

describe('buildInfrastructureTopology', () => {
  it('draws the root and every cluster, ordered by name, with the idle ones too', () => {
    const { nodes } = buildInfrastructureTopology(clusters, []);

    expect(nodes[0]).toMatchObject({
      id: 'root',
      kind: 'primary',
      label: 'Root orchestrator',
      description: '4 clusters',
      column: 0,
    });
    const rows = nodes.filter((node) => node.column === 1);
    expect(rows.map((node) => node.label)).toEqual(['edge-a', 'edge-b', 'never', 'silent']);
    expect(rows.every((node) => node.kind === 'item' && node.group === undefined)).toBe(true);
    expect(rows[0]).toMatchObject({
      description: '1 worker',
      tone: 'success',
    });
    expect(rows[0]?.stale).toBe(false);
    expect(rows[0]?.meters?.map((meter) => meter.label)).toEqual(['CPU', 'Memory']);
    expect(rows[2]).toMatchObject({ tone: 'neutral', stale: true });
    expect(rows[2]?.meters).toBeUndefined();
    expect(rows[3]).toMatchObject({ tone: 'neutral', stale: true });
  });

  it('links the root to each cluster, dashed unless the cluster reports', () => {
    const { edges } = buildInfrastructureTopology(clusters, []);

    const fromRoot = edges.filter((edge) => edge.source === 'root');
    const byTarget = Object.fromEntries(fromRoot.map((edge) => [edge.target, edge]));
    expect(fromRoot).toHaveLength(4);
    expect(byTarget['cluster:a']).toMatchObject({
      source: 'root',
      variant: 'solid',
      animated: true,
    });
    expect(byTarget['cluster:s']).toMatchObject({ variant: 'dashed', animated: false });
    expect(byTarget['cluster:n']).toMatchObject({ variant: 'dashed', animated: false });
    expect(edges.some((edge) => edge.arrow)).toBe(false);
  });

  it('groups instances into workers with the services running there', () => {
    const { nodes, edges } = buildInfrastructureTopology(clusters, [
      service('frontend', [
        {
          instance_number: 0,
          cluster_id: 'a',
          worker_id: '65a1b2c3d4e5f60718293a4b',
          status: 'RUNNING',
        },
        {
          instance_number: 1,
          cluster_id: 'a',
          worker_id: '65a1b2c3d4e5f60718293a4b',
          status: 'FAILED',
        },
      ]),
      service('ingest', [
        {
          instance_number: 0,
          cluster_id: 'a',
          worker_id: '65a1b2c3d4e5f60718293a4b',
          status: 'RUNNING',
        },
        { instance_number: 0, cluster_id: 'b', worker_id: 'w1', status: 'RUNNING' },
      ]),
    ]);

    const workers = nodes.filter((node) => node.id.startsWith('worker:'));
    expect(workers).toHaveLength(2);
    expect(workers[0]).toMatchObject({
      column: 2,
      label: '293a4b',
      description: '3 instances: frontend, ingest',
      tone: 'destructive',
    });
    expect(workers[1]).toMatchObject({ column: 2, label: 'w1', tone: 'success' });
    expect(workers.every((node) => node.group === undefined)).toBe(true);
    expect(edges.find((edge) => edge.target === 'worker:a:65a1b2c3d4e5f60718293a4b')).toMatchObject(
      {
        id: 'cluster:a->worker:a:65a1b2c3d4e5f60718293a4b',
        source: 'cluster:a',
        variant: 'solid',
      },
    );
    expect(nodes.find((node) => node.id === 'cluster:a')?.description).toBe('1 worker');
  });

  it('collects instances without a worker and ignores unknown clusters', () => {
    const { nodes } = buildInfrastructureTopology(clusters, [
      service('cache', [
        { instance_number: 0, cluster_id: 'b', status: 'REQUESTED' },
        { instance_number: 1, cluster_id: 'gone', worker_id: 'w9', status: 'RUNNING' },
      ]),
    ]);

    const workers = nodes.filter((node) => node.id.startsWith('worker:'));
    expect(workers).toHaveLength(1);
    expect(workers[0]).toMatchObject({ label: 'Unknown worker', column: 2, pulse: true });
  });

  it('says how many workers are active when more are drawn than the cluster reports', () => {
    const describe = (...workerIds: string[]) =>
      buildInfrastructureTopology(clusters, [
        service(
          'api',
          workerIds.map((worker_id, instance_number) => ({
            instance_number,
            status: 'RUNNING',
            cluster_id: 'a',
            worker_id,
          })),
        ),
      ]).nodes.find((node) => node.id === 'cluster:a')?.description;

    expect(describe('w1', 'w2')).toBe('2 workers, 1 active');
    // An instance without a worker id may well run on the worker that is drawn.
    expect(describe('w1', '')).toBe('1 worker');
  });

  it('leaves out instances a cluster could not give a worker', () => {
    const { nodes } = buildInfrastructureTopology(clusters, [
      service('wideload', [{ instance_number: 0, cluster_id: 'b', status: 'NO_WORKER_CAPACITY' }]),
    ]);
    expect(nodes.filter((node) => node.id.startsWith('worker:'))).toHaveLength(0);
  });

  it('marks the workers of a silent cluster as last known', () => {
    const { nodes, edges } = buildInfrastructureTopology(clusters, [
      service('cache', [
        { instance_number: 0, cluster_id: 's', worker_id: 'w1', status: 'RUNNING' },
      ]),
    ]);

    expect(nodes.find((node) => node.id === 'worker:s:w1')?.stale).toBe(true);
    expect(edges.find((edge) => edge.target === 'worker:s:w1')).toMatchObject({
      source: 'cluster:s',
      variant: 'dashed',
    });
    expect(nodes.find((node) => node.id === 'cluster:s')?.description).toBe('Silent');
  });
});

describe('parseInfraNodeId', () => {
  it('reads the ids the builder produces', () => {
    expect(parseInfraNodeId('root')).toEqual({ kind: 'root' });
    expect(parseInfraNodeId('cluster:abc')).toEqual({ kind: 'cluster', clusterId: 'abc' });
    expect(parseInfraNodeId(restNodeId('abc'))).toEqual({ kind: 'rest', clusterId: 'abc' });
    expect(parseInfraNodeId(workerNodeId('abc', 'w1'))).toEqual({
      kind: 'worker',
      clusterId: 'abc',
      workerId: 'w1',
    });
  });

  it('keeps colons inside a worker id', () => {
    expect(parseInfraNodeId('worker:abc:host:1')).toEqual({
      kind: 'worker',
      clusterId: 'abc',
      workerId: 'host:1',
    });
  });

  it('rejects anything else', () => {
    for (const id of ['', 'cluster:', 'worker:abc', 'worker::w', 'worker:abc:', 'rest:', 'other']) {
      expect(parseInfraNodeId(id)).toBeNull();
    }
  });
});

describe('workers', () => {
  it('draws no links so a click can select', () => {
    const { nodes } = buildInfrastructureTopology(clusters, [
      service('web', [{ cluster_id: 'a', worker_id: 'w1', status: 'RUNNING', instance_number: 0 }]),
    ]);
    expect(nodes.some((node) => node.href)).toBe(false);
    expect(nodes.some((node) => node.id === 'worker:a:w1')).toBe(true);
  });
});

describe('what a cluster frame shows', () => {
  it('gives reporting clusters CPU and memory gauges, and no others', () => {
    const { nodes } = buildInfrastructureTopology(
      [
        cluster({
          _id: 'a',
          cluster_name: 'edge-a',
          aggregated_cpu_percent: 0,
          memory_percent: 84,
        }),
        cluster({ _id: 's', cluster_name: 'silent', active: false, memory_percent: 40 }),
      ],
      [],
    );
    const meters = (id: string) => nodes.find((node) => node.id === id)?.meters;
    expect(meters('cluster:a')?.map((meter) => meter.label)).toEqual(['CPU', 'Memory']);
    expect(meters('cluster:a')?.[1]).toMatchObject({ value: 84, valueLabel: '84%' });
    // Old figures would read as the load right now.
    expect(meters('cluster:s')).toBeUndefined();
  });

  it('leads a worker with its instance count once it runs more than one', () => {
    const { nodes } = buildInfrastructureTopology(clusters, [
      service('web', [
        { cluster_id: 'b', worker_id: 'w1', status: 'RUNNING', instance_number: 0 },
        { cluster_id: 'b', worker_id: 'w1', status: 'RUNNING', instance_number: 1 },
        { cluster_id: 'b', worker_id: 'w2', status: 'RUNNING', instance_number: 2 },
      ]),
      service('api', [{ cluster_id: 'b', worker_id: 'w1', status: 'RUNNING', instance_number: 0 }]),
    ]);
    const description = (id: string) => nodes.find((node) => node.id === id)?.description;
    expect(description('worker:b:w1')).toBe('3 instances: api, web');
    expect(description('worker:b:w2')).toBe('web');
  });
});

describe('placeholder for workers that are not drawn', () => {
  const restOf = (nodes: { id: string }[]) => nodes.filter((node) => node.id.startsWith('rest:'));

  it('adds "+N more" to a reporting cluster below its cluster, after the workers', () => {
    const { nodes, edges } = buildInfrastructureTopology(clusters, [
      service('web', [{ cluster_id: 'b', worker_id: 'w1', status: 'RUNNING', instance_number: 0 }]),
    ]);

    const rest = nodes.find((node) => node.id === 'rest:b');
    expect(rest).toMatchObject({ kind: 'compact', column: 2, label: '+2 more' });
    expect(rest?.group).toBeUndefined();
    expect(edges.find((edge) => edge.target === 'rest:b')).toMatchObject({
      id: 'cluster:b->rest:b',
      source: 'cluster:b',
      variant: 'dashed',
    });
    expect(rest?.tone).toBeUndefined();
    expect(nodes.findIndex((node) => node.id === 'worker:b:w1')).toBeLessThan(
      nodes.findIndex((node) => node.id === 'rest:b'),
    );
    // edge-a states one worker and none is drawn, so there is nothing to have "more" of.
    expect(nodes.find((node) => node.id === 'rest:a')?.label).toBe('1 worker');
    expect(restOf(nodes)).toHaveLength(2);
  });

  it('counts every drawn box, the unknown worker too', () => {
    const { nodes } = buildInfrastructureTopology(clusters, [
      service('web', [
        { cluster_id: 'b', worker_id: 'w1', status: 'RUNNING', instance_number: 0 },
        { cluster_id: 'b', status: 'RUNNING', instance_number: 1 },
      ]),
    ]);
    expect(nodes.find((node) => node.id === 'rest:b')?.label).toBe('+1 more');
  });

  it('is left out for silent and never-reported clusters', () => {
    const { nodes } = buildInfrastructureTopology(
      [
        cluster({ _id: 's', active: false, active_nodes: 5 }),
        cluster({ _id: 'n', active: false, active_nodes: 5, last_modified_timestamp: undefined }),
      ],
      [],
    );
    expect(restOf(nodes)).toHaveLength(0);
  });

  it('is left out while the workers are unknown', () => {
    const { nodes } = buildInfrastructureTopology(clusters, [], false);
    expect(restOf(nodes)).toHaveLength(0);
  });

  it('is left out when everything is drawn', () => {
    expect(undrawnWorkers(cluster({ active_nodes: 2 }), 2)).toBe(0);
    expect(undrawnWorkers(cluster({ active_nodes: 2 }), 3)).toBe(0);
    expect(undrawnWorkers(cluster({ active_nodes: 4 }), 1)).toBe(3);
  });
});
