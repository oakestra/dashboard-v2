import type { Application } from '@oakestra/api';
import { useAddonPath } from '@oakestra/dashboard-sdk';
import {
  Button,
  LinkList,
  LinkListItem,
  MetaList,
  QueryErrorAlert,
  SectionCard,
  Skeleton,
  Stack,
  StatusBadge,
  plural,
} from '@oakestra/ui';
import { PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { ApplicationFormDialog } from '../applications/components/ApplicationFormDialog';
import { HealthBadge } from '../applications/components/HealthBadge';
import { describeServiceCounts, type ApplicationHealth } from '../applications/health';
import { newestFirst } from '../queries';
import { useOverviewData } from './data';
import { GettingStarted } from './GettingStarted';

const RECENT_APPLICATIONS = 5;

/**
 * Overview section (`home.widgets`, size `wide`): the newest applications, or the first steps for
 * someone who has none. Also where a failed load of the applications shows, since the tiles only
 * show numbers.
 */
export function RecentApplications() {
  const addonPath = useAddonPath();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const { applications, healthById, missingServices, applicationsLoading, error, retry } =
    useOverviewData();

  const dialog = (
    <ApplicationFormDialog
      open={creating}
      onOpenChange={setCreating}
      onCreated={(created) => void navigate(addonPath(created._id))}
    />
  );

  if (error) {
    return (
      <QueryErrorAlert title="Could not load your applications" error={error} onRetry={retry} />
    );
  }

  if (!applicationsLoading && applications.length === 0) {
    return (
      <>
        <GettingStarted onCreate={() => setCreating(true)} />
        {dialog}
      </>
    );
  }

  return (
    <>
      <SectionCard
        title="Recent applications"
        actions={
          <>
            {applications.length > RECENT_APPLICATIONS ? (
              <Button variant="outline" size="sm" asChild>
                <Link to={addonPath()}>View all</Link>
              </Button>
            ) : null}
            <Button size="sm" onClick={() => setCreating(true)} disabled={applicationsLoading}>
              <PlusIcon aria-hidden /> New application
            </Button>
          </>
        }
        flush
        data-testid="recent-applications"
      >
        {applicationsLoading ? (
          <RecentApplicationsSkeleton />
        ) : (
          <ApplicationList
            applications={newestFirst(applications).slice(0, RECENT_APPLICATIONS)}
            healthById={healthById}
            missingServices={missingServices}
          />
        )}
      </SectionCard>
      {dialog}
    </>
  );
}

function RecentApplicationsSkeleton() {
  return (
    <ul className="divide-y border-t" aria-hidden>
      {[0, 1, 2].map((index) => (
        <li key={index} className="flex items-center justify-between gap-3 px-5 py-3">
          <Stack gap="xs">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-52" />
          </Stack>
          <Skeleton className="h-5 w-20" />
        </li>
      ))}
    </ul>
  );
}

function ApplicationList({
  applications,
  healthById,
  missingServices,
}: {
  applications: readonly Application[];
  healthById: ReadonlyMap<string, ApplicationHealth | undefined>;
  missingServices: ReadonlySet<string>;
}) {
  const addonPath = useAddonPath();
  return (
    <LinkList flush>
      {applications.map((application) => {
        const health = healthById.get(application._id);
        return (
          <LinkListItem
            key={application._id}
            href={addonPath(application._id)}
            title={application.application_name}
            description={
              <MetaList size="xs" className="flex-nowrap">
                <span className="shrink-0">
                  {health
                    ? describeServiceCounts(health)
                    : plural(application.microservices.length, 'service')}
                </span>
                {application.application_desc ? (
                  <span className="min-w-0 truncate">{application.application_desc}</span>
                ) : null}
              </MetaList>
            }
            trailing={
              health ? (
                <HealthBadge health={health} />
              ) : missingServices.has(application._id) ? (
                <StatusBadge tone="neutral">Services not loaded</StatusBadge>
              ) : undefined
            }
          />
        );
      })}
    </LinkList>
  );
}
