import { clustersQuery, useOakestraApi } from '@oakestra/dashboard-sdk';
import {
  EmptyState,
  Item,
  ItemContent,
  ItemGroup,
  ItemTitle,
  Page,
  QueryState,
} from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { ServerIcon } from 'lucide-react';

export default function ClustersPage() {
  const api = useOakestraApi();
  // A platform query of the SDK: it shares the shell's cache entry and poll. Data of your own goes
  // under a key of `useAddonQueryKey()`, so the keys of addons never collide.
  const clusters = useQuery(clustersQuery(api));

  return (
    <Page title="__LABEL__" description="The clusters of this Oakestra deployment.">
      <QueryState query={clusters} errorTitle="Could not load the clusters" skeleton="list">
        {(list) =>
          list.length === 0 ? (
            <EmptyState
              icon={<ServerIcon />}
              title="No clusters yet"
              description="Clusters show up here once they register with the root orchestrator."
            />
          ) : (
            <ItemGroup aria-label="Clusters">
              {list.map((cluster) => (
                <Item key={cluster._id}>
                  <ItemContent>
                    <ItemTitle>{cluster.cluster_name}</ItemTitle>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          )
        }
      </QueryState>
    </Page>
  );
}
