import { clustersQuery, useOakestraApi, type AddonCrumbProps } from '@oakestra/dashboard-sdk';
import { useQuery } from '@tanstack/react-query';

// Shares the page's query, so the crumb costs no extra request. Not in the page's file, which
// would then load with the addon.
export function ClusterCrumb({ params }: AddonCrumbProps) {
  const api = useOakestraApi();
  const clusters = useQuery(clustersQuery(api));
  return (
    clusters.data?.find((cluster) => cluster._id === params.clusterId)?.cluster_name ?? 'Cluster'
  );
}
