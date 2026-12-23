import type { Instance, Service } from '@oakestra/api';
import { StatusBadge as BaseStatusBadge } from '@oakestra/ui';

import { instanceState, serviceState, type ClusterLookup, type StatusDescription } from '../status';

/** The raw backend value stays in `title` and `data-status` for debugging and tests. */
export function StatusBadge({
  state,
  status,
}: {
  state: StatusDescription & { stale?: boolean };
  status: string | undefined;
}) {
  const { tone, label, hint, pulse, stale = false } = state;
  return (
    <BaseStatusBadge
      tone={tone}
      stale={stale}
      // A pulse means "changing now", which a last known state is not.
      pulse={pulse && !stale}
      data-testid="status-badge"
      data-status={status ?? ''}
      title={hint ? `${status ?? label}: ${hint}` : (status ?? label)}
    >
      {stale ? `${label}, last known` : label}
    </BaseStatusBadge>
  );
}

export function ServiceStatusBadge({ service }: { service: Service }) {
  const state = serviceState(service);
  return <StatusBadge state={state} status={state.status} />;
}

export function InstanceStatusBadge({
  instance,
  clusters,
}: {
  instance: Instance;
  clusters: ClusterLookup;
}) {
  return <StatusBadge state={instanceState(instance, clusters)} status={instance.status} />;
}
