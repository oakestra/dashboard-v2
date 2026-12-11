import { clustersQuery, useAddonPath, useOakestraApi } from '@oakestra/dashboard-sdk';
import { Button, plural } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

// A widget with nothing to say returns null, and the shell hides its card.
export function ClustersWidget() {
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const clusters = useQuery(clustersQuery(api));
  if (!clusters.data) return null;
  const active = clusters.data.filter((cluster) => cluster.active).length;

  return (
    <div className="__PREFIX__:space-y-2">
      <p className="__PREFIX__:text-sm">
        {plural(active, 'active cluster')} of {clusters.data.length}.
      </p>
      <Button asChild variant="outline" size="sm">
        <Link to={addonPath()}>Open __LABEL__</Link>
      </Button>
    </div>
  );
}
