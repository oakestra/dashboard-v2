import type { Cluster } from '@oakestra/api';
import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { PlacementRow } from '../placement';
import { buildPlacementGraph, PlacementDiagram } from './PlacementDiagram';

const cluster = (id: string, name: string) => ({ _id: id, cluster_name: name }) as Cluster;
const service = { microservice_name: 'bigmem' };

const rows: PlacementRow[] = [
  {
    cluster: cluster('c1', 'alpha'),
    isTarget: false,
    state: 'passes',
    blockers: [],
    vcpus: 8,
    memory: 9000,
    gpus: 0,
    runtimes: ['docker'],
    missingCsiDrivers: [],
  },
  {
    cluster: cluster('c2', 'beta'),
    isTarget: false,
    state: 'blocked',
    blockers: ['memory', 'vcpus'],
    vcpus: 2,
    memory: 100,
    gpus: 0,
    runtimes: ['docker'],
    missingCsiDrivers: [],
  },
  { cluster: cluster('c3', 'gamma'), isTarget: false, state: 'silent', report: 'silent' },
];

describe('buildPlacementGraph', () => {
  it('draws one edge per cluster, toned by its verdict and labelled with every blocker', () => {
    const { nodes, edges } = buildPlacementGraph(service, rows);
    expect(nodes.map((n) => [n.label, n.column])).toEqual([
      ['bigmem', 0],
      ['alpha', 1],
      ['beta', 1],
      ['gamma', 1],
    ]);
    expect(edges.map((e) => [e.tone, e.variant, e.label])).toEqual([
      ['success', undefined, undefined],
      ['warning', undefined, 'memory, vCPU'],
      ['neutral', 'dashed', undefined],
    ]);
    expect(nodes[3]?.stale).toBe(true);
  });

  it('blames the silent target of a pinned service, not the clusters it is not pinned to', () => {
    const pinned: PlacementRow[] = [
      { ...rows[1]!, blockers: ['target', 'memory'] } as PlacementRow,
      { ...rows[2]!, isTarget: true },
    ];
    const { nodes, edges } = buildPlacementGraph(service, pinned);
    expect(edges.map((e) => [e.tone, e.variant, e.label])).toEqual([
      ['neutral', 'dashed', 'not the target'],
      ['warning', undefined, 'target, not reporting'],
    ]);
    expect(nodes[2]).toMatchObject({ tone: 'warning', stale: undefined });
  });

  it('follows the rows when limits change', () => {
    const relaxed: PlacementRow[] = [
      { ...rows[1]!, state: 'passes', blockers: [] } as PlacementRow,
    ];
    expect(buildPlacementGraph(service, relaxed).edges[0]?.tone).toBe('success');
  });
});

describe('PlacementDiagram', () => {
  // FlowGraph is lazy, and the first import in a worker has Vite transform React Flow and dagre.
  // That can take over a second when all packages run their tests in parallel.
  it('renders the service and its clusters', { timeout: 15_000 }, async () => {
    renderInHost(<PlacementDiagram service={service} rows={rows} />);
    const graph = await screen.findByRole(
      'group',
      { name: /could host bigmem/ },
      { timeout: 10_000 },
    );
    for (const label of ['bigmem', 'alpha', 'beta', 'gamma'])
      expect(graph).toHaveTextContent(label);
  });
});
