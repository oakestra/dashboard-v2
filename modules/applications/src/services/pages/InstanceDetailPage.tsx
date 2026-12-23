import type { Cluster, Instance } from '@oakestra/api';
import { LocationMap, toMapLocation } from '@oakestra/ui/location-map';
import { TimeSeriesChart } from '@oakestra/ui/chart';
import { parseClusterLocation } from '@oakestra/api';
import {
  useAddonPath,
  useOakestraApi,
  usePermissions,
  usePlatformPath,
} from '@oakestra/dashboard-sdk';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  cn,
  ConfirmDialog,
  EmptyState,
  focusRingClassName,
  NotFoundState,
  Page,
  QueryState,
  SectionCard,
  StatCard,
  StatGroup,
  Subsection,
  CopyButton,
  formatBytes,
  formatPercent,
  formatRelativeTime,
} from '@oakestra/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ClockIcon,
  CpuIcon,
  HardDriveIcon,
  MapPinOffIcon,
  MemoryStickIcon,
  SquareIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { seededServiceQuery } from '../../queries';
import { useClusters } from '../../use-clusters';
import { useUndeployInstance } from '../mutations';
import { DefinitionList } from '../components/DefinitionList';
import { LogsCard } from '../components/LogsCard';
import { INFRASTRUCTURE_ROLES } from '../infrastructure-roles';
import { InstanceStatusBadge } from '../components/StatusBadge';
import {
  instanceHost,
  instanceProblem,
  instanceState,
  isAbnormalTone,
  isMeasured,
  usePollWhileTransitional,
} from '../status';
import { useScrollToSection } from './use-scroll-to-section';

export function InstanceDetailPage() {
  const { appId = '', serviceId = '', instanceNumber = '' } = useParams();
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const refetchInterval = usePollWhileTransitional();
  const service = useQuery({
    ...seededServiceQuery(api, useQueryClient(), serviceId),
    refetchInterval,
  });
  const clusters = useClusters();
  const navigate = useNavigate();
  const undeploy = useUndeployInstance();
  const [confirming, setConfirming] = useState(false);

  const instance = service.data?.instance_list.find(
    (candidate) => String(candidate.instance_number) === instanceNumber,
  );
  const cluster = instance?.cluster_id ? clusters.get(instance.cluster_id) : undefined;
  const clusterName = cluster?.cluster_name ?? instance?.cluster_id;
  useScrollToSection('logs', instance !== undefined);

  const locations = useMemo(() => {
    const location = toMapLocation(
      clusterName ?? 'Cluster',
      parseClusterLocation(instance?.cluster_location),
    );
    return location ? [location] : [];
  }, [clusterName, instance?.cluster_location]);

  const back = addonPath(appId, 'services', serviceId);

  return (
    <Page
      // The breadcrumbs name the service; the browser tab has no breadcrumbs, so it names both.
      title={instance ? `Instance ${instance.instance_number}` : undefined}
      documentTitle={
        instance && service.data
          ? `${service.data.microservice_name}, instance ${instance.instance_number}`
          : undefined
      }
      fallbackTitle="Instance"
      loading={service.isPending}
      meta={instance ? <InstanceStatusBadge instance={instance} clusters={clusters} /> : null}
      actions={
        instance ? (
          <Button variant="outline" onClick={() => setConfirming(true)}>
            <SquareIcon aria-hidden /> Undeploy
          </Button>
        ) : null
      }
    >
      <QueryState
        query={service}
        errorTitle="Could not load the instance"
        notFound={{
          title: 'Service not found',
          description: 'It may have been deleted.',
          back: { href: addonPath(appId), label: 'Back to the application' },
        }}
      >
        {(loaded) =>
          instance ? (
            <>
              <InstanceBody
                serviceName={loaded.microservice_name}
                instance={instance}
                cluster={cluster}
                clusterName={clusterName}
                locations={locations}
                updatedAt={service.dataUpdatedAt}
              />
              <ConfirmDialog
                open={confirming}
                onOpenChange={setConfirming}
                title={`Undeploy instance ${instance.instance_number}?`}
                description="The instance is stopped and removed. The service stays."
                confirmLabel="Undeploy instance"
                destructive
                pending={undeploy.isPending}
                onConfirm={() =>
                  undeploy.mutate(
                    { serviceId, instanceNumber: instance.instance_number },
                    {
                      onSuccess: () => void navigate(back, { replace: true }),
                      onSettled: () => setConfirming(false),
                    },
                  )
                }
              />
            </>
          ) : (
            <NotFoundState
              title="Instance not found"
              back={{ href: back, label: 'Back to the service' }}
            >
              It may have been undeployed.
            </NotFoundState>
          )
        }
      </QueryState>
    </Page>
  );
}

function InstanceBody({
  serviceName,
  instance,
  cluster,
  clusterName,
  locations,
  updatedAt,
}: {
  serviceName: string;
  instance: Instance;
  /** Undefined while the clusters load, or when it is not registered any more. */
  cluster: Cluster | undefined;
  clusterName: string | undefined;
  locations: NonNullable<ReturnType<typeof toMapLocation>>[];
  updatedAt: number;
}) {
  const permissions = usePermissions();
  const infrastructurePath = usePlatformPath('infrastructure');
  const host = instanceHost(instance);
  const mono = (value: string | undefined) =>
    value ? (
      <span className="inline-flex items-center gap-1">
        <span className="font-mono text-xs">{value}</span>
        <CopyButton value={value} label={`Copy ${value}`} size="icon-xs" />
      </span>
    ) : undefined;
  const state = instanceState(instance, new Map(cluster && [[cluster._id, cluster]]));
  const { tone: statusTone, label: statusLabel } = state;
  const problem = instanceProblem(instance);
  const measured = isMeasured(instance, state);
  const cpuLabel = measured ? formatPercent(instance.cpu_percent) : '-';
  const memoryLabel = measured ? formatBytes(instance.memory_percent) : '-';
  const clusterValue =
    clusterName && instance.cluster_id ? (
      infrastructurePath && permissions.hasAnyRole(INFRASTRUCTURE_ROLES) ? (
        <Link
          to={infrastructurePath('clusters', instance.cluster_id)}
          className={cn('rounded-sm font-medium text-primary hover:underline', focusRingClassName)}
        >
          {clusterName}
        </Link>
      ) : (
        clusterName
      )
    ) : undefined;

  return (
    <>
      {state.stale ? (
        <Alert role="status">
          <AlertTitle>Last known state</AlertTitle>
          <AlertDescription>
            {clusterName} stopped reporting
            {cluster?.last_modified_timestamp
              ? `, its last report was ${formatRelativeTime(cluster.last_modified_timestamp)}`
              : null}
            . The instance may have changed since.
          </AlertDescription>
        </Alert>
      ) : null}

      {problem ? (
        <Alert variant={isAbnormalTone(statusTone) ? statusTone : 'default'}>
          <AlertTitle>{statusLabel}</AlertTitle>
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      ) : null}

      <StatGroup>
        <StatCard label="CPU" value={cpuLabel} icon={<CpuIcon />} />
        <StatCard label="Memory" value={memoryLabel} icon={<MemoryStickIcon />} />
        <StatCard
          label="Disk"
          value={instance.disk === undefined ? '-' : formatBytes(instance.disk)}
          icon={<HardDriveIcon />}
        />
        <StatCard
          label="Last update"
          value={
            instance.last_modified_timestamp
              ? formatRelativeTime(instance.last_modified_timestamp)
              : '-'
          }
          icon={<ClockIcon />}
        />
      </StatGroup>

      <SectionCard title="Placement" contentClassName="grid gap-x-8 gap-y-4 lg:grid-cols-2">
        <DefinitionList
          items={[
            { label: 'Cluster', value: clusterValue },
            { label: 'Worker node', value: mono(instance.worker_id) },
            { label: 'Host address', value: mono(host) },
            { label: 'Public IP', value: mono(instance.publicip) },
          ]}
          empty="Not placed on a node yet."
        />
        {locations.length > 0 ? (
          <LocationMap locations={locations} label="Cluster location" className="h-44 w-full" />
        ) : (
          <EmptyState icon={<MapPinOffIcon />} title="No location reported yet" size="sm" />
        )}
      </SectionCard>

      <SectionCard
        title="Usage"
        description="Recent samples, refreshed every 15 s."
        contentClassName="grid gap-x-8 gap-y-4 lg:grid-cols-2"
      >
        <Subsection title="CPU" actions={<span className="text-sm tabular-nums">{cpuLabel}</span>}>
          <TimeSeriesChart label="CPU usage" unit="percent" data={instance.cpu_history} />
        </Subsection>
        <Subsection
          title="Memory"
          actions={<span className="text-sm tabular-nums">{memoryLabel}</span>}
        >
          <TimeSeriesChart
            label="Memory usage"
            color="var(--chart-2)"
            unit="bytes"
            data={instance.memory_history}
          />
        </Subsection>
      </SectionCard>

      <LogsCard
        logs={instance.logs}
        filename={`${serviceName}-${instance.instance_number}.log`}
        updatedAt={updatedAt}
      />
    </>
  );
}
