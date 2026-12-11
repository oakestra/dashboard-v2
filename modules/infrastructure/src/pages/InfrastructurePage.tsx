import { clustersQuery, useHostLinks, useOakestraApi } from '@oakestra/dashboard-sdk';
import {
  Button,
  Page,
  PageSection,
  QueryState,
  SectionCard,
  Stack,
  StatCard,
  StatGroup,
  captionClassName,
  formatBytes,
} from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import {
  CpuIcon,
  ExternalLinkIcon,
  GpuIcon,
  MemoryStickIcon,
  NetworkIcon,
  ServerIcon,
} from 'lucide-react';

import { ClusterList } from '../components/ClusterList';
import { ClusterMap } from '../components/ClusterMap';
import { ClustersEmptyState } from '../components/ClustersEmptyState';
import { InfrastructureTopology } from '../components/InfrastructureTopology';
import { clusterTotals } from '../lib';

export function InfrastructurePage() {
  const api = useOakestraApi();
  const { grafanaUrl } = useHostLinks();
  const clusters = useQuery(clustersQuery(api));

  return (
    <Page
      title="Infrastructure"
      actions={
        grafanaUrl ? (
          <Button variant="outline" asChild>
            <a href={grafanaUrl} target="_blank" rel="noreferrer">
              Open Grafana
              <ExternalLinkIcon aria-hidden />
            </a>
          </Button>
        ) : null
      }
    >
      <QueryState query={clusters} errorTitle="Could not load the clusters" skeleton="list">
        {(list) => (list.length === 0 ? <ClustersEmptyState /> : <Loaded clusters={list} />)}
      </QueryState>
    </Page>
  );
}

function Loaded({ clusters }: { clusters: Parameters<typeof clusterTotals>[0] }) {
  const totals = clusterTotals(clusters);
  const showGpu = totals.gpuCores > 0;
  return (
    <>
      <Stack gap="xs">
        <StatGroup data-testid="summary">
          <StatCard
            label="Clusters"
            value={`${totals.activeClusters}/${totals.clusters}`}
            hint="active"
            icon={<ServerIcon />}
          />
          <StatCard label="Nodes" value={totals.activeNodes} hint="active" icon={<NetworkIcon />} />
          <StatCard label="CPU cores" value={totals.cpuCores} icon={<CpuIcon />} />
          <StatCard
            label="Memory available"
            value={formatBytes(totals.memoryAvailableBytes)}
            icon={<MemoryStickIcon />}
          />
          {showGpu ? (
            <StatCard label="GPU cores" value={totals.gpuCores} icon={<GpuIcon />} />
          ) : null}
        </StatGroup>
        <p className={captionClassName}>Capacity counts active clusters only.</p>
      </Stack>
      <InfrastructureTopology clusters={clusters} />
      <PageSection title="Clusters">
        <ClusterList clusters={clusters} />
      </PageSection>
      <SectionCard
        title="Locations"
        description="Where the clusters sit. Circles show their radius."
        flush
      >
        <ClusterMap clusters={clusters} className="h-64 w-full sm:h-80" linkToDetail />
      </SectionCard>
    </>
  );
}
