import type { Application } from '@oakestra/api';
import {
  servicesByApplicationQuery,
  useAddonPath,
  useListParams,
  useOakestraApi,
  useSearchParam,
} from '@oakestra/dashboard-sdk';
import {
  Button,
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
  DropdownMenuItem,
  DropdownMenuSeparator,
  BodySkeleton,
  EmptyState,
  Page,
  Progress,
  QueryState,
  Skeleton,
  StatusBadge,
  plural,
  stretchedLinkClassName,
  RowMenu,
  rowHoverClassName,
  Stack,
  ToggleGroup,
  ToggleGroupItem,
} from '@oakestra/ui';
import { DataList, type DataListSortOption } from '@oakestra/ui/data-table';
import { useQuery } from '@tanstack/react-query';
import { BoxesIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';

import { newestFirst } from '../../queries';
import { LIST_REFRESH_MS, type ClusterLookup } from '../../services/status';
import { useClusters } from '../../use-clusters';
import { useMyApplications } from '../../use-my-applications';
import { ApplicationFormDialog } from '../components/ApplicationFormDialog';
import { HealthBadge } from '../components/HealthBadge';
import { applicationHealth, describeServiceCounts } from '../health';
import { DeleteApplicationDialog } from '../components/DeleteApplicationDialog';

// The board brings its own queries, polling and lib; the list should not load any of it.
const BoardView = lazy(() =>
  import('../../board/BoardView').then((m) => ({ default: m.BoardView })),
);

const searchValue = (application: Application) =>
  [
    application.application_name,
    application.application_namespace,
    application.application_desc,
  ].join(' ');

const SORT_OPTIONS: readonly DataListSortOption<Application>[] = [
  { value: 'newest', label: 'Newest first', sortValue: () => 0 },
  { value: 'name', label: 'Name', sortValue: (application) => application.application_name },
  {
    value: 'services',
    label: 'Most services',
    sortValue: (application) => application.microservices.length,
    desc: true,
  },
];

function ApplicationCard({
  application,
  clusters,
  href,
  menu,
}: {
  application: Application;
  clusters: ClusterLookup;
  href: string;
  menu: ReactNode;
}) {
  const api = useOakestraApi();
  const { data: services, isError } = useQuery({
    ...servicesByApplicationQuery(api, application._id),
    refetchInterval: LIST_REFRESH_MS,
    // One failed round would toast once per card.
    meta: { silent: true },
  });
  const health = useMemo(
    () => (services ? applicationHealth(services, clusters) : undefined),
    [services, clusters],
  );
  // The card keeps its last figures when a poll fails, and says that they are not current.
  const outdated = isError && health !== undefined;
  const { running = 0, total = 0, completed = 0 } = health?.services ?? {};
  const expected = total - completed;
  return (
    <Card className={cn('h-full gap-3', rowHoverClassName)}>
      <CardHeader>
        <CardTitle className="min-w-0">
          <Link to={href} className={cn('block truncate', stretchedLinkClassName)}>
            {application.application_name}
          </Link>
        </CardTitle>
        <CardDescription className="min-w-0 truncate font-mono text-xs">
          {application.application_namespace}
        </CardDescription>
        <CardAction className="relative z-10">{menu}</CardAction>
      </CardHeader>
      <p className="line-clamp-2 min-h-10 px-5 text-sm text-muted-foreground">
        {application.application_desc || 'No description'}
      </p>
      <Stack gap="sm" className="mt-auto px-5">
        <Progress
          aria-label={`Running services of ${application.application_name}`}
          value={expected > 0 ? (running / expected) * 100 : 0}
          className="h-1"
        />
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
          {health ? (
            <HealthBadge health={outdated ? { ...health, stale: true } : health} />
          ) : isError ? (
            <StatusBadge tone="neutral">Services not loaded</StatusBadge>
          ) : (
            <Skeleton className="h-5 w-20" />
          )}
          <span className="text-muted-foreground tabular-nums">
            {health
              ? `${describeServiceCounts(health)}${outdated ? ', last known' : ''}`
              : plural(application.microservices.length, 'service')}
          </span>
        </div>
      </Stack>
    </Card>
  );
}

function ApplicationList({
  onCreate,
  onEdit,
  onDelete,
}: {
  onCreate: () => void;
  onEdit: (application: Application) => void;
  onDelete: (application: Application) => void;
}) {
  const addonPath = useAddonPath();
  // `q` is shared with the board view, so a search survives switching between the two.
  const list = useListParams({ defaultSort: SORT_OPTIONS[0]?.value, defaultPageSize: 12 });
  const { profile, applications } = useMyApplications();
  const clusters = useClusters();

  // A new application is on top.
  const rows = useMemo(() => newestFirst(applications.data ?? []), [applications.data]);

  return (
    <QueryState
      queries={[profile, applications]}
      skeleton="cards"
      errorTitle="Could not load your applications"
    >
      {() => (
        <DataList
          label="Applications"
          noun="application"
          layout="grid"
          data={rows}
          getRowId={(row) => row._id}
          searchValue={searchValue}
          sortOptions={SORT_OPTIONS}
          searchPlaceholder="Search applications"
          {...list.dataList}
          renderItem={(application) => (
            <ApplicationCard
              application={application}
              clusters={clusters}
              href={addonPath(application._id)}
              menu={
                <RowMenu label={`Actions for ${application.application_name}`}>
                  <DropdownMenuItem onSelect={() => onEdit(application)}>
                    <PencilIcon aria-hidden /> Edit
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => onDelete(application)}>
                    <Trash2Icon aria-hidden /> Delete
                  </DropdownMenuItem>
                </RowMenu>
              }
            />
          )}
          emptyState={
            <EmptyState
              icon={<BoxesIcon />}
              title="No applications yet"
              description="Create an application, then add services to deploy."
              actions={
                <Button onClick={onCreate}>
                  <PlusIcon aria-hidden /> New application
                </Button>
              }
            />
          }
        />
      )}
    </QueryState>
  );
}

export function ApplicationsPage() {
  const navigate = useNavigate();
  const addonPath = useAddonPath();
  // In the URL so the command palette can open the board.
  const [view, setView] = useSearchParam('view');
  const byCluster = view === 'clusters';
  // In the URL so the command palette can link to it.
  const [newParam, setNewParam] = useSearchParam('new');
  const creating = newParam !== '';
  const setCreating = (open: boolean) => setNewParam(open ? '1' : '');
  const [editing, setEditing] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState<Application | null>(null);

  return (
    <Page
      title="Applications"
      actions={
        <>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="View"
            value={byCluster ? 'clusters' : 'list'}
            // Radix reports '' when the active item is clicked again; one view always stays on.
            onValueChange={(value) => value && setView(value === 'clusters' ? 'clusters' : '')}
          >
            <ToggleGroupItem value="list" className="flex-none px-3">
              List
            </ToggleGroupItem>
            <ToggleGroupItem value="clusters" className="flex-none px-3">
              By cluster
            </ToggleGroupItem>
          </ToggleGroup>
          <Button onClick={() => setCreating(true)}>
            <PlusIcon aria-hidden /> New application
          </Button>
        </>
      }
    >
      {byCluster ? (
        <Suspense fallback={<BodySkeleton preset="cards" />}>
          <BoardView onCreate={() => setCreating(true)} />
        </Suspense>
      ) : (
        <ApplicationList
          onCreate={() => setCreating(true)}
          onEdit={setEditing}
          onDelete={setDeleting}
        />
      )}

      <ApplicationFormDialog
        open={creating}
        onOpenChange={setCreating}
        // Replaces the `?new=1` entry, so Back does not open the dialog again.
        onCreated={(created) => void navigate(addonPath(created._id), { replace: true })}
      />
      <ApplicationFormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        application={editing ?? undefined}
      />
      <DeleteApplicationDialog
        application={deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
      />
    </Page>
  );
}
