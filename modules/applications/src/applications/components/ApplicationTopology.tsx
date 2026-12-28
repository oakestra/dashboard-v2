import type { Application, Cluster, Service } from '@oakestra/api';
import {
  clustersQuery,
  servicesByApplicationQuery,
  useAddonPath,
  useOakestraApi,
  useSearchParam,
} from '@oakestra/dashboard-sdk';
import {
  Button,
  captionClassName,
  cn,
  EmptyState,
  focusRingClassName,
  QueryState,
  Skeleton,
  Stack,
  StatusDot,
} from '@oakestra/ui';
import { FlowGraph } from '@oakestra/ui/flow';
import { useQuery } from '@tanstack/react-query';
import { NetworkIcon, PlusIcon } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { Link } from 'react-router';

import { buildApplicationTopology } from '../topology';
import { resolveTopologyNode, topologyProblems, type TopologyProblem } from '../topology-details';
import { TopologyHoverCard, TopologyInspector } from './TopologyInspector';

/**
 * What needs the owner, above the graph. Each item selects the node that explains it. The glyph
 * carries the tone and the text stays neutral, so the row does not compete with the graph.
 */
function ProblemSummary({
  problems,
  onSelect,
}: {
  problems: readonly TopologyProblem[];
  onSelect: (id: string) => void;
}) {
  if (problems.length === 0) return null;
  return (
    <ul aria-label="Needs attention" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {problems.map((problem) => (
        <li key={problem.id}>
          <button
            type="button"
            onClick={() => onSelect(problem.nodeId)}
            className={cn(
              'inline-flex items-center gap-2 rounded-sm text-left hover:underline',
              focusRingClassName,
            )}
          >
            <StatusDot tone={problem.tone} stale={problem.id === 'silent'} />
            {problem.text}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The application's services grouped by the cluster that runs them. It shares the cache entries
 * of the services list and the cluster queries, so opening the tab costs no request of its own.
 */
export function ApplicationTopology({ application }: { application: Application }) {
  const api = useOakestraApi();
  const services = useQuery(servicesByApplicationQuery(api, application._id));
  const clusters = useQuery(clustersQuery(api));
  return (
    <QueryState
      queries={[services, clusters]}
      scope="section"
      errorTitle="Could not load the topology"
      placeholder={
        // The shape of the graph frame and its caption, so the tab does not jump when it arrives.
        <Stack gap="sm" data-testid="topology-loading">
          <Skeleton className="h-40 w-full rounded-lg" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </Stack>
      }
    >
      {(serviceList, clusterList) => (
        <TopologyView application={application} services={serviceList} clusters={clusterList} />
      )}
    </QueryState>
  );
}

/** The selected node lives in `?node=`, so a link restores the panel. */
function TopologyView({
  application,
  services,
  clusters,
}: {
  application: Application;
  services: readonly Service[];
  clusters: readonly Cluster[];
}) {
  const addonPath = useAddonPath();
  const [nodeId, setNodeId] = useSearchParam('node', '');
  const clearSelection = useCallback(() => setNodeId(''), [setNodeId]);

  const graph = useMemo(() => buildApplicationTopology(services, clusters), [services, clusters]);
  const problems = useMemo(() => topologyProblems(services, clusters), [services, clusters]);
  // Resolved against the data, not just the graph: a stale id in the URL gets no panel.
  const selection = useMemo(
    () => (nodeId ? resolveTopologyNode(nodeId, services, clusters) : undefined),
    [nodeId, services, clusters],
  );

  if (services.length === 0) {
    return (
      <EmptyState
        icon={<NetworkIcon />}
        title="No services yet"
        description="Add a service to see which clusters run it and what it calls."
        actions={
          <Button asChild>
            <Link to={addonPath(application._id, 'services', 'new')}>
              <PlusIcon aria-hidden /> New service
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <Stack gap="sm">
      <ProblemSummary problems={problems} onSelect={setNodeId} />
      <FlowGraph
        label={`Topology of ${application.application_name}`}
        nodes={graph.nodes}
        edges={graph.edges}
        direction="LR"
        selectedId={selection ? nodeId : null}
        onNodeClick={(node) => setNodeId(node.id)}
        onBackgroundClick={clearSelection}
        renderHoverCard={(node) => {
          const hovered = resolveTopologyNode(node.id, services, clusters);
          return hovered ? <TopologyHoverCard selection={hovered} /> : null;
        }}
        inspector={
          selection ? (
            <TopologyInspector
              selection={selection}
              application={application}
              clusters={clusters}
              onSelect={setNodeId}
              onClose={clearSelection}
            />
          ) : null
        }
        className="w-full rounded-lg border"
      />
      <p className={captionClassName}>
        Frames are clusters, and a service appears in every cluster that runs it. Arrows show
        declared connectivity: who calls whom. Hatched clusters have stopped reporting. Hover for a
        preview, click for details.
      </p>
    </Stack>
  );
}
