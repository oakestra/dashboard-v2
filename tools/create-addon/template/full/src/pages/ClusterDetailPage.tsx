import {
  clustersQuery,
  useAddonPath,
  useOakestraApi,
  type AddonCrumbProps,
} from '@oakestra/dashboard-sdk';
import {
  Fact,
  FactList,
  Page,
  QueryState,
  SectionCard,
  StatusBadge,
  formatMegabytes,
} from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';

// Shares the page's query, so the crumb costs no extra request.
export function ClusterCrumb({ params }: AddonCrumbProps) {
  const api = useOakestraApi();
  const clusters = useQuery(clustersQuery(api));
  return (
    clusters.data?.find((cluster) => cluster._id === params.clusterId)?.cluster_name ?? 'Cluster'
  );
}

export function ClusterDetailPage() {
  const { clusterId } = useParams();
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  // `null` for an id that is not in the list: the query succeeded, the cluster does not exist.
  const query = useQuery({
    ...clustersQuery(api),
    select: (clusters) => clusters.find((cluster) => cluster._id === clusterId) ?? null,
  });
  const cluster = query.data;

  return (
    <Page
      title={cluster?.cluster_name}
      fallbackTitle="Cluster"
      pending={query.isPending}
      meta={
        cluster ? (
          <StatusBadge tone={cluster.active ? 'success' : 'neutral'}>
            {cluster.active ? 'Active' : 'Inactive'}
          </StatusBadge>
        ) : null
      }
    >
      <QueryState
        query={query}
        errorTitle="Could not load the cluster"
        notFound={{
          title: 'Cluster not found',
          description: `There is no cluster "${clusterId ?? ''}".`,
          back: { href: addonPath(), label: 'Back to clusters' },
        }}
      >
        {(found) => (
          <SectionCard title="Details">
            <FactList>
              <Fact label="Id">
                <span className="__PREFIX__:font-mono">{found._id}</span>
              </Fact>
              <Fact label="Location">{found.cluster_location}</Fact>
              <Fact label="vCPUs">{found.vcpus}</Fact>
              <Fact label="Memory available">
                {found.memory_in_mb === undefined ? undefined : formatMegabytes(found.memory_in_mb)}
              </Fact>
            </FactList>
          </SectionCard>
        )}
      </QueryState>
    </Page>
  );
}
