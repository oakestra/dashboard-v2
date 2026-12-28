import type { Instance, Service } from '@oakestra/api';
import { useAddonPath } from '@oakestra/dashboard-sdk';
import { Button, plural, SectionCard, StatusDot } from '@oakestra/ui';
import { Link } from 'react-router';

import {
  describeStatus,
  instanceProblem,
  instanceState,
  isAbnormalTone,
  isPlacementFailure,
  serviceState,
  type ClusterLookup,
} from '../status';

/** Instances that ran, or tried to, and broke. The placement panel explains the other failures. */
function failedInstances(service: Service): Instance[] {
  return service.instance_list.filter(
    ({ status }) => isAbnormalTone(describeStatus(status).tone) && !isPlacementFailure(status),
  );
}

export function hasFailed(service: Service): boolean {
  return failedInstances(service).length > 0 || serviceState(service).kind === 'failed';
}

/** Why the service or an instance of it broke, with a link to the logs. */
export function FailureNotice({
  service,
  appId,
  clusters,
  onShowInstances,
  onUndeploy,
}: {
  service: Service;
  appId: string;
  clusters: ClusterLookup;
  onShowInstances: () => void;
  onUndeploy: (instance: Instance) => void;
}) {
  const addonPath = useAddonPath();
  if (!hasFailed(service)) return null;

  const failed = failedInstances(service);
  const [first] = failed;
  const last = first && instanceState(first, clusters).stale ? ' at the last report' : '';
  const title = !first
    ? 'The service failed'
    : failed.length === 1
      ? `Instance ${first.instance_number} ${describeStatus(first.status).label.toLowerCase()}${last}`
      : `${failed.length} of ${plural(service.instance_list.length, 'instance')} failed`;
  const reason = first
    ? instanceProblem(first)
    : describeStatus(service.status, service.status_detail).hint;

  return (
    <SectionCard
      data-testid="failure-notice"
      title={
        <span className="flex items-center gap-2">
          <StatusDot tone="destructive" />
          {title}
        </span>
      }
      description={
        <span className="wrap-break-word">{reason || 'The backend gave no reason.'}</span>
      }
      flush
    >
      {first ? (
        <div className="flex flex-wrap gap-2 px-5 pb-4">
          <Button size="sm" asChild>
            <Link
              to={`${addonPath(appId, 'services', service._id, 'instances', first.instance_number)}#logs`}
            >
              {failed.length === 1 ? 'View logs' : `View logs of instance ${first.instance_number}`}
            </Link>
          </Button>
          {failed.length === 1 ? (
            <Button size="sm" variant="outline" onClick={() => onUndeploy(first)}>
              Undeploy failed instance
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={onShowInstances}>
              Show all instances
            </Button>
          )}
        </div>
      ) : null}
    </SectionCard>
  );
}
