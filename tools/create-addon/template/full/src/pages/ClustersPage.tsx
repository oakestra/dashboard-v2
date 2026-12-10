import { clustersQuery, useAddonPath, useOakestraApi } from '@oakestra/dashboard-sdk';
import {
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  Page,
  QueryState,
  StatusBadge,
  stretchedLinkClassName,
} from '@oakestra/ui';
import { DataList } from '@oakestra/ui/data-table';
import { useQuery } from '@tanstack/react-query';
import { ServerIcon } from 'lucide-react';
import { Link } from 'react-router';

import type { Cluster } from '../queries';

// Module scope: DataList rebuilds its row model when this function changes.
const searchValue = (cluster: Cluster) => `${cluster.cluster_name} ${cluster._id}`;

export function ClustersPage() {
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const clusters = useQuery(clustersQuery(api));

  return (
    <Page title="__LABEL__" description="The clusters of this Oakestra deployment.">
      <QueryState query={clusters} errorTitle="Could not load the clusters" skeleton="list">
        {(list) => (
          <DataList
            label="Clusters"
            noun="cluster"
            data={list}
            getRowId={(cluster) => cluster._id}
            searchValue={searchValue}
            searchPlaceholder="Search clusters"
            emptyState={
              <EmptyState
                icon={<ServerIcon />}
                title="No clusters yet"
                description="Clusters show up here once they register with the root orchestrator."
              />
            }
            renderItem={(cluster) => (
              <Item>
                <ItemContent>
                  <ItemTitle>
                    <Link
                      to={addonPath('clusters', cluster._id)}
                      className={stretchedLinkClassName}
                    >
                      {cluster.cluster_name}
                    </Link>
                  </ItemTitle>
                  <ItemDescription>
                    {cluster.vcpus === undefined ? 'No figures reported' : `${cluster.vcpus} vCPUs`}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <StatusBadge tone={cluster.active ? 'success' : 'neutral'}>
                    {cluster.active ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </ItemActions>
              </Item>
            )}
          />
        )}
      </QueryState>
    </Page>
  );
}
