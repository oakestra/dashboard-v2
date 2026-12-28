import {
  compareTones,
  describeStatus,
  instanceProblem,
  type Application,
  type Cluster,
} from '@oakestra/api';
import { useAddonPath, usePermissions } from '@oakestra/dashboard-sdk';
import {
  Button,
  LinkList,
  LinkListItem,
  SectionCard,
  SectionSkeleton,
  Stack,
  StatusBadge,
  Subsection,
} from '@oakestra/ui';
import { useMemo } from 'react';
import { Link } from 'react-router';

import { clusterPresentation } from '../lib';
import { clusterNodeId, UNKNOWN_WORKER, workersByCluster, type WorkerInstance } from '../topology';
import { sortWorkerInstances, workerTitle } from '../topology-details';
import { useServiceAccess } from '../use-service-access';
import { useTopologyServices } from '../use-topology-services';

/** What runs on one cluster, by worker, with whatever failed at the top. */
export function ClusterInstances({ cluster }: { cluster: Cluster }) {
  const { services, applications, pending, failed, outdated } = useTopologyServices();
  const addonPath = useAddonPath();
  const isAdmin = usePermissions().hasRole('Admin');
  const { stale } = clusterPresentation(cluster);

  const workers = useMemo(() => {
    const onCluster = workersByCluster(services, new Set([cluster._id])).get(cluster._id);
    return [...(onCluster ?? [])].sort(
      ([a, first], [b, second]) => compareTones(first.tone, second.tone) || a.localeCompare(b),
    );
  }, [services, cluster._id]);

  return (
    <SectionCard
      title={stale ? 'Last known instances' : 'Running here'}
      description={
        isAdmin
          ? 'The instances on this cluster, by worker.'
          : 'The instances of your own applications on this cluster, by worker.'
      }
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link to={addonPath({ search: { node: clusterNodeId(cluster._id) } })}>
            Show in topology
          </Link>
        </Button>
      }
    >
      {pending ? (
        <SectionSkeleton />
      ) : (
        <Stack>
          {failed ? (
            <p role="status" className="text-muted-foreground text-sm">
              {workers.length > 0
                ? 'Some instances are missing: their services could not be loaded.'
                : 'The instances are not shown: the services could not be loaded.'}
            </p>
          ) : workers.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {isAdmin
                ? 'No instances on this cluster.'
                : 'None of your instances are on this cluster.'}
            </p>
          ) : null}
          {outdated ? (
            <p role="status" className="text-muted-foreground text-sm">
              Shown as last loaded: the services could not be refreshed.
            </p>
          ) : null}
          {workers.map(([workerId, entry]) => (
            <Subsection
              key={workerId}
              title={
                workerId === UNKNOWN_WORKER ? (
                  workerTitle(workerId)
                ) : (
                  <>
                    Worker <span className="font-mono">{workerTitle(workerId)}</span>
                  </>
                )
              }
            >
              <LinkList>
                {sortWorkerInstances(entry.instances).map((item) => (
                  <InstanceRow
                    key={`${item.service._id}:${item.instance.instance_number}`}
                    item={item}
                    applications={applications}
                    stale={stale}
                  />
                ))}
              </LinkList>
            </Subsection>
          ))}
        </Stack>
      )}
    </SectionCard>
  );
}

function InstanceRow({
  item: { service, instance },
  applications,
  stale,
}: {
  item: WorkerInstance;
  applications: ReadonlyMap<string, Application>;
  stale: boolean;
}) {
  const { application, instancePath, owner } = useServiceAccess(applications)(service, instance);
  const status = describeStatus(instance.status);
  const problem = instanceProblem(instance);
  const title = application
    ? `${application.application_name} / ${service.microservice_name}`
    : service.microservice_name;
  const description = [
    `Instance ${instance.instance_number}${owner ? `, owned by ${owner}` : ''}`,
    problem,
  ]
    .filter(Boolean)
    .join('. ');
  const badge = (
    <StatusBadge tone={status.tone} stale={stale} pulse={status.pulse}>
      {status.label}
    </StatusBadge>
  );
  if (instancePath) {
    return (
      <LinkListItem href={instancePath} title={title} description={description} trailing={badge} />
    );
  }
  // The same row without a page to open, so the reason of a failure is not cut off here.
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="text-muted-foreground block text-xs leading-5">{description}</span>
      </span>
      {badge}
    </li>
  );
}
