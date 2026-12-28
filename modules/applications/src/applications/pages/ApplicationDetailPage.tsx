import type { Application } from '@oakestra/api';
import {
  servicesByApplicationQuery,
  SlotTabs,
  useAddonPath,
  useContributedActions,
  useOakestraApi,
} from '@oakestra/dashboard-sdk';
import {
  Button,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Page,
  QueryState,
  Stack,
  RowMenu,
} from '@oakestra/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { seededApplicationQuery } from '../../queries';
import { usePollWhileTransitional } from '../../services/status';
import { useClusters } from '../../use-clusters';
import { applicationHealth, describeServiceCounts } from '../health';
import { ContributedMenuItems } from '../../components/ContributedMenuItems';
import { TAB_COMPONENTS } from '../../components/tab-components';
import { ApplicationTopology } from '../components/ApplicationTopology';
import { DeploymentNotice } from '../components/DeploymentNotice';
import { HealthBadge } from '../components/HealthBadge';
import { SERVICES_LIST_PARAMS, ServicesList } from '../components/ServicesList';
import { ApplicationFormDialog } from '../components/ApplicationFormDialog';
import { DeleteApplicationDialog } from '../components/DeleteApplicationDialog';

// The list's params only mean something on the services tab, the selected node on the topology tab.
const TAB_PARAMS = [...SERVICES_LIST_PARAMS, 'node'];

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
  const clusters = useClusters();
  const tabContext = useMemo(() => ({ applicationId: appId }), [appId]);
  const contributedActions = useContributedActions('application.detail.actions', tabContext);

  const app = application.data;
  const health = applicationHealth(services.data ?? [], clusters);

  const servicesPanel = (target: Application) => (
    <Stack gap="sm" data-tour="application-services">
      <QueryState
        query={services}
        scope="section"
        skeleton="list"
        errorTitle="Could not load the services"
      >
        {(loaded) => (
          <>
            <DeploymentNotice applicationId={target._id} services={loaded} />
            <ServicesList
              applicationId={target._id}
              applicationNamespace={target.application_namespace}
              services={loaded}
            />
          </>
        )}
      </QueryState>
    </Stack>
  );

  return (
    <Page
      title={app?.application_name}
      fallbackTitle="Application"
      loading={application.isPending}
      description={app?.application_desc || undefined}
      meta={
        app ? (
          <>
            <span className="font-mono text-xs">{app.application_namespace}</span>
            {services.data ? (
              <>
                <HealthBadge health={health} />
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
              tabParams={TAB_PARAMS}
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
