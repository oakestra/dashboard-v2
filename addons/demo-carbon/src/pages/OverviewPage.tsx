import { usePlatformPath } from '@oakestra/dashboard-sdk';
import {
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  Page,
  QueryState,
  SectionCard,
  StatCard,
  StatGroup,
  StatusBadge,
} from '@oakestra/ui';
import { TimeSeriesChart } from '@oakestra/ui/chart';
import { ServerIcon } from 'lucide-react';
import { Link } from 'react-router';

import { formatIntensity, formatKg, formatKw, summarize, type ClusterFootprint } from '../estimate';
import { useFootprints } from '../use-footprints';

export default function OverviewPage() {
  const { query, footprints } = useFootprints();
  // Undefined when the deployment leaves the infrastructure pages out.
  const infrastructurePath = usePlatformPath('infrastructure');

  return (
    <Page
      title="Carbon and energy"
      description="Estimated power and emissions of your clusters. Demo data, not measured."
    >
      <QueryState query={query} errorTitle="Could not load clusters" skeleton="detail">
        {() => {
          // The footprints are derived from the same data in a memo; they exist once the query has.
          const rows = footprints ?? [];
          const fleet = summarize(rows);
          const none = fleet.reporting === 0;
          return (
            <>
              <StatGroup>
                <StatCard label="Total power" value={none ? '-' : formatKw(fleet.powerKw)} />
                <StatCard label="CO2, last 24 h" value={none ? '-' : formatKg(fleet.co2KgDay)} />
                <StatCard
                  label="Average intensity"
                  value={fleet.intensity === null ? '-' : formatIntensity(fleet.intensity)}
                />
                <StatCard
                  label="Greenest cluster"
                  value={fleet.greenest?.name ?? '-'}
                  hint={fleet.greenest ? formatIntensity(fleet.greenest.intensity) : undefined}
                />
              </StatGroup>
              {fleet.history.length > 0 && (
                <SectionCard
                  title="Fleet power"
                  description="Estimated draw of reporting clusters, 24 h."
                >
                  <TimeSeriesChart
                    label="Fleet power over 24 hours"
                    data={fleet.history}
                    unit={(value) => formatKw(value)}
                  />
                </SectionCard>
              )}
              <SectionCard title="Clusters" flush>
                {rows.length === 0 ? (
                  <EmptyState
                    size="sm"
                    icon={<ServerIcon />}
                    title="No clusters"
                    description="Estimates appear once a cluster is registered."
                  />
                ) : (
                  <ItemGroup>
                    {rows.map((footprint) => (
                      <ClusterRow
                        key={footprint.clusterId}
                        footprint={footprint}
                        href={infrastructurePath?.('clusters', footprint.clusterId)}
                      />
                    ))}
                  </ItemGroup>
                )}
              </SectionCard>
            </>
          );
        }}
      </QueryState>
    </Page>
  );
}

function ClusterRow({ footprint, href }: { footprint: ClusterFootprint; href?: string }) {
  const title = href ? (
    <Link className="co:hover:underline" to={href}>
      {footprint.name}
    </Link>
  ) : (
    footprint.name
  );

  return (
    <Item className="co:px-5">
      <ItemContent>
        <ItemTitle>{title}</ItemTitle>
        <ItemDescription>
          {footprint.kind === 'estimate'
            ? `${formatIntensity(footprint.estimate.intensity)} grid, ${formatKg(footprint.estimate.co2KgDay)} CO2 per day`
            : footprint.reason}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {footprint.kind === 'estimate' ? (
          <span className="co:text-sm co:font-medium co:tabular-nums">
            {formatKw(footprint.estimate.powerKw)}
          </span>
        ) : (
          <StatusBadge tone="neutral">
            {footprint.kind === 'silent' ? 'Not reporting' : 'Never reported'}
          </StatusBadge>
        )}
      </ItemActions>
    </Item>
  );
}
