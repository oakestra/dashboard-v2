import type { Service } from '@oakestra/api';
import { useAddonPath, useListParams } from '@oakestra/dashboard-sdk';
import {
  Button,
  ConfirmDialog,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  MetaList,
  formatMegabytes,
  plural,
  stretchedLinkClassName,
  RowMenu,
} from '@oakestra/ui';
import { DataList, type DataListSortOption } from '@oakestra/ui/data-table';
import { CopyIcon, PlayIcon, PlusIcon, ServerIcon, Trash2Icon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { ServiceStatusBadge } from '../../services/components/StatusBadge';
import { useDeleteService, useDeployInstance } from '../../services/mutations';
import {
  formatVirtualization,
  serviceAttention,
  serviceState,
  summarizeInstances,
  toneOrder,
  type ClusterLookup,
} from '../../services/status';
import { useClusters } from '../../use-clusters';

const searchValue = (service: Service) =>
  [
    service.microservice_name,
    service.microservice_namespace,
    serviceState(service).label,
    service.image ?? service.code,
    formatVirtualization(service.virtualization),
  ].join(' ');

const SORT_OPTIONS: readonly DataListSortOption<Service>[] = [
  { value: 'name', label: 'Name', sortValue: (service) => service.microservice_name },
  {
    value: 'status',
    label: 'Needs attention first',
    sortValue: (service) => toneOrder((serviceAttention(service) ?? serviceState(service)).tone),
  },
  {
    value: 'instances',
    label: 'Most instances',
    sortValue: (service) => service.instance_list.length,
    desc: true,
  },
];

/** The params of the list, which only mean something on the page's Services tab. */
export const SERVICES_LIST_PARAMS = ['q', 'sort', 'page', 'size'];

/** "2/2 running", with the other counts only when there are any. */
function InstanceCount({ service, clusters }: { service: Service; clusters: ClusterLookup }) {
  const { total, running, completed, pending, failed, stale } = summarizeInstances(
    service.instance_list,
    clusters,
  );
  const expected = total - completed;
  if (total === 0) return <span className="text-sm text-muted-foreground">No instances</span>;
  return (
    <span className="text-sm tabular-nums" data-testid="instance-count">
      {expected > 0 ? (
        <>
          {running}/{expected}
          <span className="text-muted-foreground"> running</span>
        </>
      ) : null}
      {completed > 0 ? (
        <span className="ml-2 text-xs text-muted-foreground">{completed} completed</span>
      ) : null}
      {stale > 0 ? (
        <span className="ml-2 text-xs text-muted-foreground">{stale} last known</span>
      ) : null}
      {pending > 0 ? <span className="ml-2 text-xs text-info">{pending} pending</span> : null}
      {failed > 0 ? <span className="ml-2 text-xs text-destructive">{failed} failed</span> : null}
    </span>
  );
}

function describeResources(service: Service): string[] {
  return [
    formatVirtualization(service.virtualization),
    service.vcpus ? plural(service.vcpus, 'vCPU') : undefined,
    service.memory ? formatMegabytes(service.memory) : undefined,
  ].filter((text) => text !== undefined);
}

function ServiceItem({
  service,
  href,
  showNamespace,
  clusters,
  menu,
}: {
  service: Service;
  clusters: ClusterLookup;
  href: string;
  showNamespace: boolean;
  menu: ReactNode;
}) {
  const image = service.image ?? service.code;
  const resources = describeResources(service);
  return (
    <Item>
      <ItemContent className="basis-64">
        <ItemTitle>
          <Link to={href} className={`truncate ${stretchedLinkClassName}`}>
            {service.microservice_name}
          </Link>
          {/* Above the stretched link: the badge's title is the only place with the raw status. */}
          <span className="relative z-10 flex">
            <ServiceStatusBadge service={service} />
          </span>
        </ItemTitle>
        {showNamespace ? (
          <div className="truncate font-mono text-xs text-muted-foreground">
            {service.microservice_namespace}
          </div>
        ) : null}
        {image ? (
          <ItemDescription className="font-mono text-xs break-all">{image}</ItemDescription>
        ) : null}
        {resources.length > 0 ? (
          <MetaList size="xs" className="tabular-nums">
            {resources.map((text) => (
              <span key={text}>{text}</span>
            ))}
          </MetaList>
        ) : null}
      </ItemContent>
      <InstanceCount service={service} clusters={clusters} />
      <ItemActions className="ml-auto">{menu}</ItemActions>
    </Item>
  );
}

interface ServicesListProps {
  applicationId: string;
  /** Services in a different namespace than their application show it under the name. */
  applicationNamespace: string;
  services: readonly Service[];
}

export function ServicesList({ applicationId, applicationNamespace, services }: ServicesListProps) {
  const addonPath = useAddonPath();
  const list = useListParams({ defaultSort: 'name' });
  const clusters = useClusters();
  const deploy = useDeployInstance();
  const remove = useDeleteService();
  const [deleting, setDeleting] = useState<Service | null>(null);

  return (
    <>
      <DataList
        label="Services"
        noun="service"
        data={services}
        getRowId={(row) => row._id}
        searchValue={searchValue}
        sortOptions={SORT_OPTIONS}
        searchPlaceholder="Search services"
        {...list.dataList}
        renderItem={(service) => (
          <ServiceItem
            service={service}
            clusters={clusters}
            href={addonPath(applicationId, 'services', service._id)}
            showNamespace={service.microservice_namespace !== applicationNamespace}
            menu={
              <RowMenu label={`Actions for ${service.microservice_name}`}>
                <DropdownMenuItem
                  disabled={deploy.isPending}
                  onSelect={() => deploy.mutate(service._id)}
                >
                  <PlayIcon aria-hidden /> Deploy instance
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to={addonPath(applicationId, 'services', service._id, 'duplicate')}>
                    <CopyIcon aria-hidden /> Duplicate
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(service)}>
                  <Trash2Icon aria-hidden /> Delete
                </DropdownMenuItem>
              </RowMenu>
            }
          />
        )}
        emptyState={
          <EmptyState
            icon={<ServerIcon />}
            title="No services yet"
            description="Add a service to describe what this application runs."
            actions={
              <Button asChild>
                <Link to={addonPath(applicationId, 'services', 'new')}>
                  <PlusIcon aria-hidden /> New service
                </Link>
              </Button>
            }
          />
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.microservice_name ?? 'service'}?`}
        description="Its instances are stopped and removed. This cannot be undone."
        confirmLabel="Delete service"
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(
            { id: deleting._id, name: deleting.microservice_name },
            { onSettled: () => setDeleting(null) },
          );
        }}
      />
    </>
  );
}
