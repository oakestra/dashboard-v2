import { useAddonPath } from '@oakestra/dashboard-sdk';
import {
  LinkList,
  LinkListItem,
  SectionCard,
  Skeleton,
  Stack,
  captionClassName,
  cn,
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
  } = useOverviewData();
  // Nothing to look at: no applications (the getting-started card speaks for itself), a load
  // error (the recent applications section shows it), or no services at all.
  if (error || applications.length === 0) return null;
  if (!loading && items.length === 0 && services.length === 0) return null;

  const shown = items.slice(0, MAX_ROWS);
  const hidden = items.length - shown.length;

  return (
    <SectionCard
      title="Needs attention"
      description="Services that failed, cannot be scheduled or are not deployed yet."
      flush
      data-testid="needs-attention"
    >
      {loading ? (
        <Stack gap="sm" className="border-t px-5 py-3" aria-hidden>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </Stack>
      ) : items.length === 0 ? (
        <p className="flex items-center gap-2 border-t px-5 py-3 text-sm text-muted-foreground">
          <CircleCheckIcon aria-hidden className="size-4 text-success" />
          All services are running or on their way.
        </p>
      ) : (
        <LinkList flush>
          {shown.map((item) => (
            <LinkListItem
              key={item.key}
              href={addonPath(item.applicationId, 'services', item.service._id)}
              leading={<StatusBadge status={item.status} detail={item.detail} />}
              // A fixed column, so the service names of all rows start at the same place.
              leadingClassName="w-28 sm:w-44"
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
