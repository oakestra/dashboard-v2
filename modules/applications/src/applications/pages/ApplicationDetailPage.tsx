import type { Application } from '@oakestra/api';
import {
  servicesByApplicationQuery,
  SlotTabs,
  useAddonPath,
  useContributedActions,
  useOakestraApi,
} from '@oakestra/dashboard-sdk';
import {
  Alert,
  Button,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Page,
  QueryState,
  Stack,
  StatusBadge,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  QueryErrorAlert,
  plural,
  RowMenu,
} from '@oakestra/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  InfoIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { seededApplicationQuery } from '../../queries';
import { useDeployAll } from '../../services/mutations';
import { isUndeployed, usePollWhileTransitional } from '../../services/status';
import { applicationHealth, describeServiceCounts } from '../health';
import { ContributedMenuItems } from '../../components/ContributedMenuItems';
import { TAB_COMPONENTS } from '../../components/tab-components';
import { ApplicationTopology } from '../components/ApplicationTopology';
import { ServicesList } from '../components/ServicesList';
import { ApplicationFormDialog } from '../components/ApplicationFormDialog';
import { DeleteApplicationDialog } from '../components/DeleteApplicationDialog';

// The selected node only means something on the topology tab.
const TOPOLOGY_PARAMS = ['node'];

export function ApplicationDetailPage() {
  const { appId = '' } = useParams();
  const api = useOakestraApi();
  const navigate = useNavigate();
  const addonPath = useAddonPath();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const application = useQuery(seededApplicationQuery(api, useQueryClient(), appId));
  const refetchInterval = usePollWhileTransitional();
  const services = useQuery({ ...servicesByApplicationQuery(api, appId), refetchInterval });
  const deployAll = useDeployAll();
  const tabContext = useMemo(() => ({ applicationId: appId }), [appId]);
  const contributedActions = useContributedActions('application.detail.actions', tabContext);

  const app = application.data;
  // The backend marks a service REQUESTED right away but only adds the instance once it is
  // scheduled, so an empty instance list alone would let a second click deploy it again.
  const undeployed = (services.data ?? []).filter(isUndeployed);

  const health = applicationHealth(services.data ?? []);
  const canDeploy = undeployed.length > 0 && !deployAll.isPending;
  const deployUndeployed = () => deployAll.mutate(undeployed.map((service) => service._id));

  // A service the scheduler already looked at (no capacity, failed) is not "not deployed": it was
  // tried and needs a retry, which is what deploying it again does.
  const stuck = undeployed.filter((service) => service.status !== undefined).length;
  const onlyStuck = undeployed.length > 0 && stuck === undeployed.length;
  const bannerText = onlyStuck
    ? `${plural(stuck, 'service')} could not be scheduled.`
    : stuck > 0
      ? `${plural(undeployed.length - stuck, 'service')} not deployed yet, ${stuck} could not be scheduled.`
      : `${plural(undeployed.length, 'service')} ${undeployed.length === 1 ? 'is' : 'are'} not deployed yet.`;

  const servicesPanel = (target: Application) => (
    <Stack gap="sm" data-tour="application-services">
      {undeployed.length > 0 ? (
        // A standing hint, not an event: role=status keeps screen readers from interrupting.
        <Alert
          role="status"
          variant={stuck > 0 ? 'warning' : 'info'}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            {stuck > 0 ? (
              <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />
            ) : (
              <InfoIcon aria-hidden className="size-4 shrink-0" />
            )}
            <span className="text-foreground">{bannerText}</span>
          </span>
          <Button size="sm" disabled={!canDeploy} onClick={deployUndeployed}>
            <PlayIcon aria-hidden />{' '}
            {onlyStuck ? 'Try again' : undeployed.length === 1 ? 'Deploy it' : 'Deploy them'}
          </Button>
        </Alert>
      ) : null}
      {services.isError ? (
        <QueryErrorAlert
          title="Could not load the services"
          error={services.error}
          onRetry={() => void services.refetch()}
        />
      ) : (
        <ServicesList
          applicationId={target._id}
          applicationNamespace={target.application_namespace}
          services={services.data}
          loading={services.isPending}
        />
      )}
    </Stack>
  );

  return (
    <Page
      title={app?.application_name}
      fallbackTitle="Application"
      pending={application.isPending}
      description={app?.application_desc || undefined}
      meta={
        app ? (
          <>
            <span className="font-mono text-xs">{app.application_namespace}</span>
            {services.data ? (
              <>
                <StatusBadge tone={health.tone}>{health.label}</StatusBadge>
                <span className="tabular-nums">{describeServiceCounts(health)}</span>
              </>
            ) : null}
          </>
        ) : null
      }
      actions={
        // Nothing to act on while the application is missing or failed to load.
        !app ? null : (
          <>
            <Button asChild>
              <Link to={addonPath(appId, 'services', 'new')}>
                <PlusIcon aria-hidden /> New service
              </Link>
            </Button>
            <Tooltip>
              {/* A disabled button swallows pointer events, so the span carries the tooltip. */}
              <TooltipTrigger asChild>
                <span tabIndex={canDeploy ? undefined : 0}>
                  <Button variant="outline" disabled={!canDeploy} onClick={deployUndeployed}>
                    <PlayIcon aria-hidden /> Deploy all
                  </Button>
                </span>
              </TooltipTrigger>
              {!canDeploy && !deployAll.isPending ? (
                <TooltipContent>Every service already has an instance</TooltipContent>
              ) : null}
            </Tooltip>
            <RowMenu label="More actions" size="icon">
              <DropdownMenuItem onSelect={() => setEditing(true)}>
                <PencilIcon aria-hidden /> Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                <Trash2Icon aria-hidden /> Delete
              </DropdownMenuItem>
              <ContributedMenuItems actions={contributedActions} />
            </RowMenu>
          </>
        )
      }
    >
      <QueryState
        query={application}
        errorTitle="Could not load the application"
        notFound={{
          title: 'Application not found',
          description: 'It may have been deleted.',
          back: { href: addonPath(), label: 'All applications' },
        }}
      >
        {(loaded) => (
          <>
            <SlotTabs
              point="application.detail.tabs"
              context={tabContext}
              components={TAB_COMPONENTS}
              tabParams={TOPOLOGY_PARAMS}
              tabs={[
                { id: 'services', label: 'Services', content: servicesPanel(loaded) },
                {
                  id: 'topology',
                  label: 'Topology',
                  content: <ApplicationTopology application={loaded} />,
                },
              ]}
            />

            <ApplicationFormDialog open={editing} onOpenChange={setEditing} application={loaded} />
            <DeleteApplicationDialog
              application={deleting ? loaded : null}
              onOpenChange={setDeleting}
              onDeleted={() => void navigate(addonPath(), { replace: true })}
            />
          </>
        )}
      </QueryState>
    </Page>
  );
}
