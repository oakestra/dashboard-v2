import type { Instance } from '@oakestra/api';
import { LocationMap, toMapLocation } from '@oakestra/ui/location-map';
import { TimeSeriesChart } from '@oakestra/ui/chart';
import { parseClusterLocation } from '@oakestra/api';
import {
  clustersQuery,
  useAddonPath,
  useFeatureEnabled,
  useOakestraApi,
  usePermissions,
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

import { seededServiceQuery, selectClusterNames } from '../../queries';
import { useUndeployInstance } from '../mutations';
import { DefinitionList } from '../components/DefinitionList';
import { LogsCard } from '../components/LogsCard';
import { INFRASTRUCTURE_ROLES } from '../infrastructure-roles';
import { StatusBadge } from '../components/StatusBadge';
import {
  describeStatus,
  hasMetrics,
  instanceHost,
  instanceProblem,
  isAbnormalTone,
  usePollWhileTransitional,
} from '../status';

// Metrics and logs change constantly, so the page refreshes on its own; faster while the
// scheduler is still placing the instance.
const REFRESH_MS = 15_000;

export function InstanceDetailPage() {
  const { appId = '', serviceId = '', instanceNumber = '' } = useParams();
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const refetchInterval = usePollWhileTransitional(REFRESH_MS);
  const service = useQuery({
    ...seededServiceQuery(api, useQueryClient(), serviceId),
    refetchInterval,
  });
  const clusterNames = useQuery({ ...clustersQuery(api), select: selectClusterNames }).data;
  const navigate = useNavigate();
  const undeploy = useUndeployInstance();
  const [confirming, setConfirming] = useState(false);

  const instance = service.data?.instance_list.find(
    (candidate) => String(candidate.instance_number) === instanceNumber,
  );
  const clusterName =
    (instance?.cluster_id ? clusterNames?.[instance.cluster_id] : undefined) ??
    instance?.cluster_id;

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
      pending={service.isPending}
      meta={
        instance ? (
          <StatusBadge status={instance.status} detail={instanceProblem(instance)} />
        ) : null
      }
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
  clusterName,
  locations,
  updatedAt,
}: {
  serviceName: string;
  instance: Instance;
  clusterName: string | undefined;
  locations: NonNullable<ReturnType<typeof toMapLocation>>[];
  updatedAt: number;
}) {
  const permissions = usePermissions();
  const infrastructureEnabled = useFeatureEnabled('infrastructure');
  const host = instanceHost(instance);
  const mono = (value: string | undefined) =>
    value ? (
      <span className="inline-flex items-center gap-1">
        <span className="font-mono text-xs">{value}</span>
        <CopyButton value={value} label={`Copy ${value}`} size="icon-xs" />
      </span>
    ) : undefined;
  const { tone: statusTone, label: statusLabel } = describeStatus(instance.status);
  const problem = instanceProblem(instance);
  const measured = hasMetrics(instance);
  const cpuLabel = measured ? formatPercent(instance.cpu_percent) : '-';
  const memoryLabel = measured ? formatBytes(instance.memory_percent) : '-';
  const canOpenCluster = infrastructureEnabled && permissions.hasAnyRole(INFRASTRUCTURE_ROLES);
  const clusterValue =
    clusterName && instance.cluster_id ? (
      canOpenCluster ? (
        <Link
          to={`/infrastructure/clusters/${instance.cluster_id}`}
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
          <LocationMap locations={locations} ariaLabel="Cluster location" className="h-44 w-full" />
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
          <TimeSeriesChart title="CPU usage" unit="percent" data={instance.cpu_history} />
        </Subsection>
        <Subsection
          title="Memory"
          actions={<span className="text-sm tabular-nums">{memoryLabel}</span>}
        >
          <TimeSeriesChart
            title="Memory usage"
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
