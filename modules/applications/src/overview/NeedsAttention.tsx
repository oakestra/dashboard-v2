import { useAddonPath } from '@oakestra/dashboard-sdk';
import {
  LinkList,
  LinkListItem,
  SectionCard,
  QueryErrorAlert,
  Skeleton,
  Stack,
  captionClassName,
  cn,
  plural,
} from '@oakestra/ui';
import { CircleCheckIcon } from 'lucide-react';

import { StatusBadge } from '../services/components/StatusBadge';
import { useOverviewData } from './data';

const MAX_ROWS = 5;

/** Overview section (`home.widgets`, size `wide`) listing the services a person has to look at. */
export function NeedsAttention() {
  const addonPath = useAddonPath();
  const {
    applications,
    services,
    attention: items,
    servicesLoading: loading,
    error,
    missingServices,
    outdated,
    servicesError,
    retryServices,
  } = useOverviewData();
  const incomplete = missingServices.size > 0;
  // Nothing to look at: no applications (the getting-started card speaks for itself), a load
  // error (the recent applications section shows it), or no services at all.
  if (error || applications.length === 0) return null;
  if (!loading && !incomplete && items.length === 0 && services.length === 0) return null;

  const shown = items.slice(0, MAX_ROWS);
  const hidden = items.length - shown.length;

  return (
    <SectionCard
      title="Needs attention"
      description="Services that failed, cannot be scheduled or are not deployed yet."
      flush
      data-testid="needs-attention"
    >
      {!loading && incomplete ? (
        <div className="border-t px-5 py-3">
          <QueryErrorAlert
            title={`Could not load the services of ${plural(missingServices.size, 'application')}`}
            error={servicesError}
            onRetry={retryServices}
          />
        </div>
      ) : outdated ? (
        <div className="border-t px-5 py-3">
          <QueryErrorAlert
            variant="warning"
            role="status"
            title="Could not refresh your services"
            error={servicesError}
            onRetry={retryServices}
          >
            {' The overview may be out of date.'}
          </QueryErrorAlert>
        </div>
      ) : null}
      {loading ? (
        <Stack gap="sm" className="border-t px-5 py-3" aria-hidden>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </Stack>
      ) : items.length === 0 ? (
        incomplete ? null : (
          <p className="flex items-center gap-2 border-t px-5 py-3 text-sm text-muted-foreground">
            <CircleCheckIcon aria-hidden className="size-4 text-success" />
            All services are running or on their way.
          </p>
        )
      ) : (
        <LinkList flush>
          {shown.map((item) => (
            <LinkListItem
              key={item.key}
              href={addonPath(item.applicationId, 'services', item.service._id)}
              leading={<StatusBadge state={item.state} status={item.status} />}
              // A fixed column, so the service names of all rows start at the same place.
              leadingWidth="11rem"
              title={
                <>
                  <span className="text-muted-foreground">{item.applicationName} / </span>
                  {item.service.microservice_name}
                </>
              }
              description={item.note}
            />
          ))}
          {hidden > 0 ? (
            <li className={cn('px-5 py-3', captionClassName)}>
              And {hidden} more. Open an application to see them.
            </li>
          ) : null}
        </LinkList>
      )}
    </SectionCard>
  );
}
