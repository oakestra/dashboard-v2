import type { Cluster, Instance, Service } from '@oakestra/api';
import { useAddonPath } from '@oakestra/dashboard-sdk';
import {
  Badge,
  Button,
  LinkList,
  LinkListItem,
  MetaList,
  SectionCard,
  Stack,
  StatCard,
  StatGroup,
  formatBytes,
  formatMegabytes,
  formatPercent,
  Subsection,
} from '@oakestra/ui';
import type { ReactNode } from 'react';
import { ActivityIcon, ChevronRightIcon, CpuIcon, MemoryStickIcon, ServerIcon } from 'lucide-react';

import { environmentKeys } from '../sla';
import {
  instanceHost,
  instanceState,
  isMeasured,
  placedInstances,
  placementFailureStatus,
  summarizeInstances,
} from '../status';
import { DefinitionList } from './DefinitionList';
import { FailureNotice } from './FailureNotice';
import { PlacementPanel } from './PlacementPanel';
import { InstanceStatusBadge } from './StatusBadge';

const mono = (value: string | undefined) =>
  value ? <span className="font-mono text-xs">{value}</span> : undefined;

const mb = (value: number | undefined) => (value ? formatMegabytes(value, 0) : undefined);

interface OverviewProps {
  service: Service;
  appId: string;
  clusters: ReadonlyMap<string, Cluster>;
  /** Shown first, while the scheduler has not answered yet. */
  waiting: ReactNode;
  onShowInstances: () => void;
  onUndeploy: (instance: Instance) => void;
  onRetryPlacement: () => void;
  retryingPlacement: boolean;
}

/** What matters first: are instances running, how loaded, where. The spec comes below. */
function InstanceStats({ service, clusters }: Pick<OverviewProps, 'service' | 'clusters'>) {
  const instances = service.instance_list;
  const { running, completed, pending, failed, stale } = summarizeInstances(instances, clusters);
  // Finished one-shot instances are not supposed to run any more.
  const expected = instances.length - completed;
  const measured = instances.filter((i) => isMeasured(i, instanceState(i, clusters)));
  const cpu = measured.length
    ? measured.reduce((sum, i) => sum + (i.cpu_percent ?? 0), 0) / measured.length
    : undefined;
  const memory = measured.length
    ? measured.reduce((sum, i) => sum + (i.memory_percent ?? 0), 0)
    : undefined;
  const names = new Set(
    placedInstances(service).map(({ cluster_id: id }) => clusters.get(id!)?.cluster_name ?? id!),
  );
  const hint = [
    expected > 0 ? 'running' : undefined,
    pending > 0 ? `${pending} pending` : undefined,
    failed > 0 ? `${failed} failed` : undefined,
    completed > 0 ? `${completed} completed` : undefined,
    stale > 0 ? `${stale} last known` : undefined,
  ].filter((part) => part !== undefined);

  return (
    <StatGroup>
      <StatCard
        label="Instances"
        value={expected === 0 ? instances.length : `${running}/${expected}`}
        hint={instances.length === 0 ? 'None deployed' : hint.join(', ')}
        icon={<ActivityIcon />}
        tone={failed > 0 ? 'warning' : running > 0 ? 'success' : undefined}
      />
      <StatCard
        label="CPU"
        value={formatPercent(cpu)}
        hint={measured.length > 1 ? 'average' : undefined}
        icon={<CpuIcon />}
      />
      <StatCard
        label="Memory"
        value={formatBytes(memory)}
        hint={measured.length > 1 ? 'total' : undefined}
        icon={<MemoryStickIcon />}
      />
      <StatCard
        label="Clusters"
        value={names.size || '-'}
        hint={names.size ? [...names].join(', ') : undefined}
        icon={<ServerIcon />}
      />
    </StatGroup>
  );
}

function InstancePreview({ service, appId, clusters, onShowInstances }: OverviewProps) {
  const addonPath = useAddonPath();
  const rows = service.instance_list.slice(0, 5);
  return (
    <SectionCard
      title="Instances"
      description={
        service.instance_list.length > rows.length
          ? `Showing ${rows.length} of ${service.instance_list.length}.`
          : undefined
      }
      actions={
        service.instance_list.length > 0 ? (
          <Button variant="outline" size="sm" onClick={onShowInstances}>
            View all
          </Button>
        ) : undefined
      }
      flush
    >
      {rows.length === 0 ? (
        <p className="border-t px-5 py-3 text-sm text-muted-foreground">No instances yet.</p>
      ) : (
        <LinkList flush>
          {rows.map((instance) => (
            <LinkListItem
              key={instance.instance_number}
              href={addonPath(
                appId,
                'services',
                service._id,
                'instances',
                instance.instance_number,
              )}
              title={<span className="tabular-nums">Instance {instance.instance_number}</span>}
              description={
                <MetaList size="xs" className="flex-nowrap">
                  <span className="truncate">
                    {instance.cluster_id
                      ? (clusters.get(instance.cluster_id)?.cluster_name ?? instance.cluster_id)
                      : '-'}
                  </span>
                  <span className="font-mono">{instanceHost(instance) ?? '-'}</span>
                </MetaList>
              }
              trailing={<InstanceStatusBadge instance={instance} clusters={clusters} />}
            />
          ))}
        </LinkList>
      )}
    </SectionCard>
  );
}

function Constraints({ service }: { service: Service }) {
  return (
    <ul className="space-y-2 text-sm">
      {service.constraints.map((constraint, index) => {
        const { type, ...rest } = constraint;
        return (
          <li key={`${type}-${index}`}>
            <div className="mb-1 font-medium">{type}</div>
            <DefinitionList
              items={Object.entries(rest).map(([label, value]) => ({
                label,
                value: typeof value === 'string' ? value : JSON.stringify(value),
              }))}
            />
          </li>
        );
      })}
    </ul>
  );
}

export function ServiceOverview(props: OverviewProps) {
  const { service } = props;
  const addresses = service.addresses;
  const ports = service.port ? service.port.split(';').filter(Boolean) : [];
  const envKeys = environmentKeys(service.environment);
  const addressItems = [
    {
      label: 'Round robin (IPv4)',
      value: mono(addresses?.rr_ip ?? addresses?.RR_ip ?? service.RR_ip),
    },
    { label: 'Round robin (IPv6)', value: mono(addresses?.rr_ip_v6 ?? service.RR_ip_v6) },
    { label: 'Closest (IPv4)', value: mono(addresses?.closest_ip) },
    { label: 'Closest (IPv6)', value: mono(addresses?.closest_ip_v6) },
  ];
  const hasAddresses = addressItems.some((item) => item.value);
  const hasConstraints = service.constraints.length > 0;

  return (
    <Stack>
      {props.waiting}
      <FailureNotice
        service={service}
        appId={props.appId}
        clusters={props.clusters}
        onShowInstances={props.onShowInstances}
        onUndeploy={props.onUndeploy}
      />
      <InstanceStats service={service} clusters={props.clusters} />
      {placementFailureStatus(service) ? (
        // Keyed because the what-if limits start from this service's request.
        <PlacementPanel
          key={service._id}
          service={service}
          appId={props.appId}
          onRetry={props.onRetryPlacement}
          retrying={props.retryingPlacement}
        />
      ) : null}
      {service.instance_list.length > 0 ? <InstancePreview {...props} /> : null}
      <SectionCard title="Specification">
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
          <Subsection title="Requirements">
            <DefinitionList
              items={[
                { label: 'vCPUs', value: service.vcpus || undefined },
                { label: 'vGPUs', value: service.vgpus || undefined },
                { label: 'VRAM per GPU', value: mb(service.vram) },
                { label: 'vTPUs', value: service.vtpus || undefined },
                { label: 'Memory', value: mb(service.memory) },
                { label: 'Storage', value: mb(service.storage) },
                {
                  label: 'Bandwidth in',
                  value: service.bandwidth_in ? `${service.bandwidth_in} kbit/s` : undefined,
                },
                {
                  label: 'Bandwidth out',
                  value: service.bandwidth_out ? `${service.bandwidth_out} kbit/s` : undefined,
                },
              ]}
            />
          </Subsection>
          <Subsection title="Runtime">
            <DefinitionList
              items={[
                { label: 'Command', value: mono(service.cmd.join(' ')) },
                { label: 'Arguments', value: mono(service.args.join(' ')) },
                {
                  // Keys only: the values may be secrets.
                  label: 'Environment',
                  value: envKeys.length ? (
                    <span className="flex flex-wrap gap-1" data-testid="environment-keys">
                      {envKeys.map((key) => (
                        <Badge key={key} variant="outline" className="font-mono">
                          {key}
                        </Badge>
                      ))}
                    </span>
                  ) : undefined,
                },
                {
                  label: 'Ports',
                  value: ports.length ? <PortMappings ports={ports} /> : undefined,
                },
              ]}
              empty="No command, arguments, environment or ports set."
            />
          </Subsection>
          <Subsection title="Networking and placement" className="border-t pt-4 lg:col-span-2">
            <Stack gap="sm">
              {hasAddresses ? <DefinitionList items={addressItems} /> : null}
              {hasConstraints ? <Constraints service={service} /> : null}
              {!hasAddresses && !hasConstraints ? (
                <p className="text-sm text-muted-foreground">
                  Oakestra allocates addresses and may place this service on any cluster.
                </p>
              ) : null}
            </Stack>
          </Subsection>
        </div>
      </SectionCard>
    </Stack>
  );
}

const portEndClassName =
  'inline-flex items-baseline gap-1.5 rounded-md border bg-muted/40 px-2 py-1';

/**
 * One row per mapping, host port on the left and container port on the right. Both are labelled
 * because `8081 -> 80` alone does not say which side is which. The service form writes
 * `8081:80/tcp`; a value in any other shape is shown as it is.
 */
function PortMappings({ ports }: { ports: readonly string[] }) {
  return (
    <ul className="flex flex-col items-start gap-1.5 text-xs" data-testid="service-ports">
      {ports.map((port) => {
        const match = /^(\d+):(\d+)(?:\/(\w+))?$/.exec(port);
        if (!match) {
          return (
            <li key={port} className={`${portEndClassName} font-mono`}>
              {port}
            </li>
          );
        }
        const [, host, container, protocol] = match;
        return (
          <li key={port} className="inline-flex items-center">
            <span className={portEndClassName}>
              <span className="text-muted-foreground">Host</span>
              <span className="font-mono tabular-nums">{host}</span>
            </span>
            <span aria-hidden className="h-px w-4 bg-border" />
            <ChevronRightIcon aria-hidden className="-ml-2 size-3 text-muted-foreground" />
            <span className="sr-only">to</span>
            <span className={portEndClassName}>
              <span className="text-muted-foreground">Container</span>
              <span className="font-mono tabular-nums">{container}</span>
              {protocol ? <span className="text-muted-foreground">{protocol}</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
