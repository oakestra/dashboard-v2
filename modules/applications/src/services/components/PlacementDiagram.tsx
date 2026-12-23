import type { Service } from '@oakestra/api';
import { FlowGraph, type FlowEdge, type FlowNode } from '@oakestra/ui/flow';
import { useMemo } from 'react';

import { rowPresentation, type PlacementRow } from '../placement';

const SERVICE_ID = 'service';
const clusterId = (id: string) => `cluster:${id}`;

/** Pure so tests can check it without rendering the lazy graph. */
export function buildPlacementGraph(
  service: Pick<Service, 'microservice_name'>,
  rows: readonly PlacementRow[],
): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const nodes: FlowNode[] = [
    { id: SERVICE_ID, label: service.microservice_name, kind: 'primary', column: 0 },
  ];
  const edges: FlowEdge[] = [];
  for (const row of rows) {
    const id = clusterId(row.cluster._id);
    const { tone, aside, tag } = rowPresentation(row);
    nodes.push({
      id,
      label: row.cluster.cluster_name,
      kind: 'compact',
      column: 1,
      // The hatch would hide the tone of a target that is the reason for the failure.
      stale: (row.state === 'silent' && aside) || undefined,
      tone,
    });
    edges.push({
      id: `${SERVICE_ID}>${id}`,
      source: SERVICE_ID,
      target: id,
      tone,
      variant: aside ? 'dashed' : undefined,
      label: tag,
    });
  }
  return { nodes, edges };
}

/**
 * The checklist below it says the same in words. The layout only re-runs when the clusters change,
 * so dragging a slider recolors the edges in place instead of moving anything.
 */
export function PlacementDiagram({
  service,
  rows,
}: {
  service: Pick<Service, 'microservice_name'>;
  rows: readonly PlacementRow[];
}) {
  const { nodes, edges } = useMemo(() => buildPlacementGraph(service, rows), [service, rows]);
  if (rows.length === 0) return null;
  return (
    <div className="px-5 pb-3">
      <FlowGraph
        label={`Which clusters could host ${service.microservice_name}`}
        nodes={nodes}
        edges={edges}
        direction="LR"
        className="w-full rounded-lg border"
      />
    </div>
  );
}
