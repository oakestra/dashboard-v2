import type { Service } from '@oakestra/api';
import { useAddonPath } from '@oakestra/dashboard-sdk';
import { Alert, Button, cn, focusRingClassName, plural } from '@oakestra/ui';
import { InfoIcon, PlayIcon, TriangleAlertIcon } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router';

import { useDeployAll } from '../../services/mutations';
import { serviceState } from '../../services/status';

const MAX_NAMES = 3;

/**
 * Which services of an application do not run and what to do about it. A service the scheduler
 * turned down gets a link to the explanation, because a retry would most likely fail again.
 */
export function DeploymentNotice({
  applicationId,
  services,
}: {
  applicationId: string;
  services: readonly Service[];
}) {
  const addonPath = useAddonPath();
  const deployAll = useDeployAll();

  const states = services.map((service) => ({ service, kind: serviceState(service).kind }));
  const unplaced = states.filter(({ kind }) => kind === 'unplaced');
  const undeployed = states.filter(({ kind }) => kind === 'not-deployed');
  const failed = states.filter(
    ({ service, kind }) =>
      service.instance_list.length === 0 && (kind === 'failed' || kind === 'unknown'),
  );
  const deployable = [...undeployed, ...failed];
  if (unplaced.length + deployable.length === 0) return null;

  const abnormal = unplaced.length + failed.length > 0;
  const Icon = abnormal ? TriangleAlertIcon : InfoIcon;
  const named = unplaced.slice(0, MAX_NAMES);
  return (
    // role=alert, the default of a warning, would interrupt screen readers.
    <Alert
      role="status"
      variant={abnormal ? 'warning' : 'info'}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <span className="flex items-start gap-2">
        <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span className="space-y-1 text-foreground">
          {unplaced.length > 0 ? (
            <span className="block">
              {plural(unplaced.length, 'service')} could not be scheduled:{' '}
              {named.map(({ service }, index) => (
                <Fragment key={service._id}>
                  {index > 0 ? ', ' : null}
                  <Link
                    to={`${addonPath(applicationId, 'services', service._id)}#placement`}
                    aria-label={`Why ${service.microservice_name} could not be scheduled`}
                    className={cn(
                      'rounded-sm font-medium text-primary hover:underline',
                      focusRingClassName,
                    )}
                  >
                    {service.microservice_name}
                  </Link>
                </Fragment>
              ))}
              {unplaced.length > named.length
                ? ` and ${unplaced.length - named.length} more`
                : null}
            </span>
          ) : null}
          {failed.length > 0 ? (
            <span className="block">
              {plural(failed.length, 'service')} failed and {failed.length === 1 ? 'has' : 'have'}{' '}
              no instance.
            </span>
          ) : null}
          {undeployed.length > 0 ? (
            <span className="block">
              {plural(undeployed.length, 'service')} {undeployed.length === 1 ? 'is' : 'are'} not
              deployed yet.
            </span>
          ) : null}
        </span>
      </span>
      {deployable.length > 0 ? (
        <Button
          size="sm"
          pending={deployAll.isPending}
          onClick={() => deployAll.mutate(deployable.map(({ service }) => service._id))}
        >
          <PlayIcon aria-hidden /> Deploy {plural(deployable.length, 'service')}
        </Button>
      ) : null}
    </Alert>
  );
}
