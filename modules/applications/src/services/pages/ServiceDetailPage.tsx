import type { Instance } from '@oakestra/api';
import {
  clustersQuery,
  SlotTabs,
  useAddonPath,
  useContributedActions,
  useCurrentUser,
  useOakestraApi,
  useTabParam,
} from '@oakestra/dashboard-sdk';
import {
  Badge,
  Button,
  ConfirmDialog,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  Page,
  QueryState,
  Stack,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  CopyButton,
  JsonViewer,
  downloadJson,
  RowMenu,
} from '@oakestra/ui';
import { DataList, type DataListSortOption } from '@oakestra/ui/data-table';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircleAlertIcon,
  CopyIcon,
  DownloadIcon,
  Loader2Icon,
  PlayIcon,
  Trash2Icon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { ContributedMenuItems } from '../../components/ContributedMenuItems';
import { TAB_COMPONENTS } from '../../components/tab-components';
import { NO_CLUSTER_NAMES, seededServiceQuery, selectClusterNames } from '../../queries';
import { useDeleteService, useDeployInstance, useUndeployInstance } from '../mutations';
import { placementFailureStatus } from '../placement';
import { InstanceItem } from '../components/InstanceItem';
import { ServiceOverview } from '../components/ServiceOverview';
import { StatusBadge } from '../components/StatusBadge';
import { redactEnvironment, redactSlaEnvironment, serviceToSla } from '../sla';
import {
  describeStatus,
  formatVirtualization,
  isTransitionalStatus,
  usePollWhileTransitional,
} from '../status';
import { useScrollToPlacement } from './use-scroll-to-placement';

const OWN_TABS = ['overview', 'instances', 'json'] as const;

const INSTANCE_SORT_OPTIONS: readonly DataListSortOption<Instance>[] = [
  { id: 'number', label: 'Instance number', value: (row) => row.instance_number },
  { id: 'cpu', label: 'Highest CPU', value: (row) => row.cpu_percent ?? -1, desc: true },
  { id: 'memory', label: 'Highest memory', value: (row) => row.memory_percent ?? -1, desc: true },
];

export function ServiceDetailPage() {
  const { appId = '', serviceId = '' } = useParams();
  const api = useOakestraApi();
  const user = useCurrentUser();
  const navigate = useNavigate();
  const addonPath = useAddonPath();
  const refetchInterval = usePollWhileTransitional();
  const service = useQuery({
    ...seededServiceQuery(api, useQueryClient(), serviceId),
    refetchInterval,
  });
  const clusters = useQuery({ ...clustersQuery(api), select: selectClusterNames });
  const deploy = useDeployInstance();
  const undeploy = useUndeployInstance();
  const remove = useDeleteService();
  const [deleting, setDeleting] = useState(false);
  const [undeploying, setUndeploying] = useState<Instance | null>(null);
  // SlotTabs keeps the tab in the URL; this reads the same param for the overview's "show
  // instances" link and for the placement scroll. A link to `#placement` carries no `tab`, so it
  // always lands on Overview, where the section is.
  const [tab, setTab] = useTabParam(OWN_TABS);
  // Inactive tab panels are unmounted, so the section only exists on Overview.
  useScrollToPlacement(
    tab === 'overview' &&
      service.data !== undefined &&
      placementFailureStatus(service.data) !== undefined,
  );

  const clusterNames = clusters.data ?? NO_CLUSTER_NAMES;
  const slotContext = useMemo(() => ({ applicationId: appId, serviceId }), [appId, serviceId]);
  const contributedActions = useContributedActions('service.detail.actions', slotContext);

  // Computed once per service response: JsonViewer memoizes its serialized text on `data`.
  const organization = user?.organization ?? '';
  const sla = useMemo(
    () => (service.data ? serviceToSla(service.data, organization) : undefined),
    [service.data, organization],
  );
  const slaJson = useMemo(() => (sla ? redactSlaEnvironment(sla) : undefined), [sla]);
  const serviceJson = useMemo(
    () => (service.data ? redactEnvironment(service.data) : undefined),
    [service.data],
  );

  const data = service.data;
  const waiting = data
    ? data.instance_list.length === 0 && isTransitionalStatus(data.status)
    : false;
  const placementFailure = data ? placementFailureStatus(data) : undefined;
  const failure = placementFailure ? describeStatus(placementFailure) : undefined;
  const virtualization = data ? formatVirtualization(data.virtualization) : undefined;
  const image = data ? (data.image ?? data.code) : undefined;
  const duplicateTo = addonPath(appId, 'services', serviceId, 'duplicate');
  const deployDisabled = deploy.isPending || waiting;

  const deployButton = (
    <Button
      // The placement panel explains why deploying will not help yet, so it takes the emphasis.
      variant={placementFailure ? 'outline' : 'default'}
      disabled={deployDisabled}
      onClick={() => deploy.mutate(serviceId)}
    >
      <PlayIcon aria-hidden /> Deploy instance
    </Button>
  );

  return (
    <Page
      title={data?.microservice_name}
      fallbackTitle="Service"
      pending={service.isPending}
      meta={
        data ? (
          <>
            <StatusBadge status={data.status} detail={data.status_detail} />
            {data.microservice_namespace ? <span>{data.microservice_namespace}</span> : null}
            {image ? (
              <span className="inline-flex items-center gap-1">
                <span className="font-mono text-xs">{image}</span>
                <CopyButton value={image} label="Copy image" />
              </span>
            ) : null}
            {virtualization ? <span>{virtualization}</span> : null}
          </>
        ) : null
      }
      actions={
        data ? (
          <>
            {waiting ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex">{deployButton}</span>
                </TooltipTrigger>
                <TooltipContent>
                  Waiting for the scheduler to place the first instance
                </TooltipContent>
              </Tooltip>
            ) : (
              deployButton
            )}
            <Button variant="outline" asChild>
              <Link to={duplicateTo}>
                <CopyIcon aria-hidden /> Duplicate
              </Link>
            </Button>
            <RowMenu label="More actions" size="icon">
              <DropdownMenuItem
                onSelect={() => downloadJson(`${data.microservice_name}.sla.json`, sla)}
              >
                <DownloadIcon aria-hidden />
                <span>
                  Download SLA
                  <span className="block text-xs text-muted-foreground">
                    Includes environment values
                  </span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                <Trash2Icon aria-hidden /> Delete
              </DropdownMenuItem>
              <ContributedMenuItems actions={contributedActions} />
            </RowMenu>
          </>
        ) : null
      }
    >
      <QueryState
        query={service}
        errorTitle="Could not load the service"
        notFound={{
          title: 'Service not found',
          description: 'It may have been deleted.',
          back: { href: addonPath(appId), label: 'Back to the application' },
        }}
      >
        {(loaded) => (
          <>
            <SlotTabs
              point="service.detail.tabs"
              context={slotContext}
              components={TAB_COMPONENTS}
              panelClassName="min-w-0"
              tabs={[
                {
                  id: 'overview',
                  label: 'Overview',
                  content: (
                    <ServiceOverview
                      service={loaded}
                      appId={appId}
                      clusterNames={clusterNames}
                      onShowInstances={() => setTab('instances')}
                      onRetryPlacement={() => deploy.mutate(loaded._id)}
                      retryingPlacement={deploy.isPending}
                    />
                  ),
                },
                {
                  id: 'instances',
                  label: (
                    <>
                      Instances
                      <Badge variant="neutral" className="tabular-nums">
                        {loaded.instance_list.length}
                      </Badge>
                    </>
                  ),
                  content: (
                    <DataList
                      label="Instances"
                      noun="instance"
                      data={loaded.instance_list}
                      getRowId={(row) => String(row.instance_number)}
                      hideSearch
                      sortOptions={INSTANCE_SORT_OPTIONS}
                      renderItem={(instance) => (
                        <InstanceItem
                          instance={instance}
                          clusterName={
                            instance.cluster_id
                              ? (clusterNames[instance.cluster_id] ?? instance.cluster_id)
                              : undefined
                          }
                          href={addonPath(
                            appId,
                            'services',
                            serviceId,
                            'instances',
                            instance.instance_number,
                          )}
                          onUndeploy={() => setUndeploying(instance)}
                        />
                      )}
                      emptyState={
                        waiting ? (
                          <EmptyState
                            icon={<Loader2Icon className="animate-spin" />}
                            title="Waiting for the scheduler"
                            description="The instance appears here once it is placed on a node."
                          />
                        ) : failure ? (
                          <EmptyState
                            icon={<CircleAlertIcon />}
                            title={failure.label}
                            description={`${failure.hint}. The Overview tab shows why, cluster by cluster.`}
                            actions={deployButton}
                          />
                        ) : (
                          <EmptyState
                            icon={<PlayIcon />}
                            title="No instances"
                            description="Deploy an instance to run this service."
                            actions={deployButton}
                          />
                        )
                      }
                    />
                  ),
                },
                {
                  id: 'json',
                  label: 'JSON',
                  content: (
                    <Stack>
                      <p className="text-sm text-muted-foreground">
                        Environment values are masked here. Download SLA in the more actions menu
                        includes them.
                      </p>
                      <JsonViewer title="SLA" data={slaJson} maxHeightClassName="max-h-[32rem]" />
                      <JsonViewer
                        title="Raw service"
                        data={serviceJson}
                        defaultOpen={false}
                        maxHeightClassName="max-h-[32rem]"
                      />
                    </Stack>
                  ),
                },
              ]}
            />

            <ConfirmDialog
              open={undeploying !== null}
              onOpenChange={(open) => !open && setUndeploying(null)}
              title={`Undeploy instance ${undeploying?.instance_number ?? ''}?`}
              description="The instance is stopped and removed. The service stays."
              confirmLabel="Undeploy"
              destructive
              pending={undeploy.isPending}
              onConfirm={() => {
                if (!undeploying) return;
                undeploy.mutate(
                  { serviceId: loaded._id, instanceNumber: undeploying.instance_number },
                  { onSettled: () => setUndeploying(null) },
                );
              }}
            />
            <ConfirmDialog
              open={deleting}
              onOpenChange={setDeleting}
              title={`Delete ${loaded.microservice_name}?`}
              description="Its instances are stopped and removed. This cannot be undone."
              confirmLabel="Delete"
              destructive
              pending={remove.isPending}
              onConfirm={() =>
                remove.mutate(loaded._id, {
                  onSuccess: () => void navigate(addonPath(appId), { replace: true }),
                  onSettled: () => setDeleting(false),
                })
              }
            />
          </>
        )}
      </QueryState>
    </Page>
  );
}
