import type { Instance } from '@oakestra/api';
import {
  SlotTabs,
  useAddonPath,
  useContributedActions,
  useCurrentUser,
  useListParams,
  useOakestraApi,
  useTabParam,
} from '@oakestra/dashboard-sdk';
import {
  Button,
  captionClassName,
  ConfirmDialog,
  DisabledReason,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  Page,
  QueryState,
  Stack,
  TabCount,
  CopyButton,
  JsonViewer,
  downloadJson,
  RowMenu,
  cn,
} from '@oakestra/ui';
import { DataList, type DataListSortOption } from '@oakestra/ui/data-table';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleAlertIcon, CopyIcon, DownloadIcon, PlayIcon, Trash2Icon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { ContributedMenuItems } from '../../components/ContributedMenuItems';
import { TAB_COMPONENTS } from '../../components/tab-components';
import { seededServiceQuery } from '../../queries';
import { useClusters } from '../../use-clusters';
import { useDeleteService, useDeployInstance, useUndeployInstance } from '../mutations';
import { hasFailed } from '../components/FailureNotice';
import { InstanceItem } from '../components/InstanceItem';
import { SchedulerWait } from '../components/SchedulerWait';
import { ServiceOverview } from '../components/ServiceOverview';
import { ServiceStatusBadge } from '../components/StatusBadge';
import { redactEnvironment, redactSlaEnvironment, serviceToSla } from '../sla';
import {
  describeStatus,
  formatVirtualization,
  placementFailureStatus,
  serviceState,
  toneOrder,
  usePollWhileTransitional,
  useSchedulerTimeout,
} from '../status';
import { useScrollToSection } from './use-scroll-to-section';

const OWN_TABS = ['overview', 'instances', 'json'] as const;

// Search params of the instance list, dropped on the other tabs.
const TAB_PARAMS = ['sort', 'page', 'size'];

const INSTANCE_SORT_OPTIONS: readonly DataListSortOption<Instance>[] = [
  { value: 'number', label: 'Instance number', sortValue: (row) => row.instance_number },
  {
    value: 'status',
    label: 'Needs attention first',
    sortValue: (row) => toneOrder(describeStatus(row.status).tone),
  },
  { value: 'cpu', label: 'Highest CPU', sortValue: (row) => row.cpu_percent ?? -1, desc: true },
  {
    value: 'memory',
    label: 'Highest memory',
    sortValue: (row) => row.memory_percent ?? -1,
    desc: true,
  },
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
  const clusters = useClusters();
  const instanceList = useListParams({ defaultSort: 'number' });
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
  useScrollToSection(
    'placement',
    tab === 'overview' &&
      service.data !== undefined &&
      placementFailureStatus(service.data) !== undefined,
  );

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
  const waiting = data ? serviceState(data).kind === 'requested' : false;
  const { timedOut, restart } = useSchedulerTimeout(waiting);
  const placementFailure = data ? placementFailureStatus(data) : undefined;
  const failure = placementFailure ? describeStatus(placementFailure) : undefined;
  const virtualization = data ? formatVirtualization(data.virtualization) : undefined;
  const image = data ? (data.image ?? data.code) : undefined;
  const duplicateTo = addonPath(appId, 'services', serviceId, 'duplicate');
  const locked = waiting && !timedOut;
  const deployInstance = () => deploy.mutate(serviceId, { onSuccess: restart });
  const schedulerWait = (framed: boolean) => (
    <SchedulerWait
      framed={framed}
      timedOut={timedOut}
      checking={service.isFetching}
      requesting={deploy.isPending}
      onCheck={() => void service.refetch()}
      onRequest={deployInstance}
    />
  );

  const deployButton = (
    <Button
      // Another instance would most likely fail too, so the failure notice gets the emphasis.
      variant={placementFailure || (data && hasFailed(data)) ? 'outline' : 'default'}
      disabled={locked}
      pending={deploy.isPending}
      onClick={deployInstance}
    >
      <PlayIcon aria-hidden /> Deploy instance
    </Button>
  );

  return (
    <Page
      title={data?.microservice_name}
      fallbackTitle="Service"
      loading={service.isPending}
      description={data?.description || undefined}
      meta={
        data ? (
          <>
            <ServiceStatusBadge service={data} />
            {data.microservice_namespace ? (
              <span className="font-mono text-xs">{data.microservice_namespace}</span>
            ) : null}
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
            <DisabledReason
              reason={locked ? 'Waiting for the scheduler to place the first instance.' : undefined}
            >
              {deployButton}
            </DisabledReason>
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
                  <span className={cn('block', captionClassName)}>Includes environment values</span>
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
              tabParams={TAB_PARAMS}
              tabs={[
                {
                  id: 'overview',
                  label: 'Overview',
                  content: (
                    <ServiceOverview
                      service={loaded}
                      appId={appId}
                      clusters={clusters}
                      waiting={waiting ? schedulerWait(true) : null}
                      onShowInstances={() => setTab('instances')}
                      onUndeploy={setUndeploying}
                      onRetryPlacement={deployInstance}
                      retryingPlacement={deploy.isPending}
                    />
                  ),
                },
                {
                  id: 'instances',
                  label: (
                    <>
                      Instances
                      <TabCount count={loaded.instance_list.length} />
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
                      {...instanceList.dataList}
                      renderItem={(instance) => (
                        <InstanceItem
                          instance={instance}
                          clusterName={
                            instance.cluster_id
                              ? (clusters.get(instance.cluster_id)?.cluster_name ??
                                instance.cluster_id)
                              : undefined
                          }
                          clusters={clusters}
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
                          schedulerWait(false)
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
                      <p className={captionClassName}>
                        Environment values are masked here. Download SLA in the more actions menu
                        includes them.
                      </p>
                      <JsonViewer title="SLA" data={slaJson} maxHeight="32rem" />
                      <JsonViewer
                        title="Raw service"
                        data={serviceJson}
                        defaultOpen={false}
                        maxHeight="32rem"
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
              confirmLabel="Undeploy instance"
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
              confirmLabel="Delete service"
              destructive
              pending={remove.isPending}
              onConfirm={() =>
                remove.mutate(
                  { id: loaded._id, name: loaded.microservice_name },
                  {
                    onSuccess: () => void navigate(addonPath(appId), { replace: true }),
                    onSettled: () => setDeleting(false),
                  },
                )
              }
            />
          </>
        )}
      </QueryState>
    </Page>
  );
}
