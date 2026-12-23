import {
  servicesByApplicationQuery,
  useAddonPath,
  useCurrentUser,
  useOakestraApi,
} from '@oakestra/dashboard-sdk';
import { BodySkeleton, Page, QueryState } from '@oakestra/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router';

import { seededApplicationQuery, seededServiceQuery } from '../../queries';
import { NoOrganizationAlert } from '../components/NoOrganizationAlert';
import { ServiceForm } from '../components/ServiceForm';
import { fromService, parseLimitParam } from '../model/convert';

/**
 * Replaces editing: the backend answers `PUT /service/{id}` with 501, so a change means creating
 * a modified copy (and deleting the original afterwards).
 */
export function DuplicateServicePage() {
  const { appId = '', serviceId = '' } = useParams();
  const api = useOakestraApi();
  const queryClient = useQueryClient();
  const addonPath = useAddonPath();
  const customerId = useCurrentUser()?.organization ?? null;
  const application = useQuery(seededApplicationQuery(api, queryClient, appId));
  const service = useQuery(seededServiceQuery(api, queryClient, serviceId));
  // Only used to find a free name, so the form also shows when this fails.
  const siblings = useQuery(servicesByApplicationQuery(api, appId));
  // Set by "Duplicate with these limits" on the service page.
  const [searchParams] = useSearchParams();
  const memory = parseLimitParam(searchParams.get('memory'));
  const vcpus = parseLimitParam(searchParams.get('vcpus'));

  return (
    <Page
      title={service.data ? `Duplicate ${service.data.microservice_name}` : undefined}
      fallbackTitle="Duplicate service"
      loading={service.isPending}
      description={
        application.data
          ? `Creates a copy in ${application.data.application_name}. Services cannot be edited yet, so change the copy and delete the original afterwards.`
          : 'Services cannot be edited yet, so change the copy and delete the original afterwards.'
      }
    >
      <QueryState
        query={application}
        skeleton="form"
        // Keeps the draft when the application is deleted or no longer readable meanwhile.
        keepOnError
        errorTitle="Could not load the data for this form"
        notFound={{
          title: 'Application not found',
          description: 'It may have been deleted.',
          back: { href: addonPath(), label: 'All applications' },
        }}
      >
        {(loadedApplication) => (
          <QueryState
            query={service}
            skeleton="form"
            keepOnError
            errorTitle="Could not load the data for this form"
            notFound={{
              title: 'Service not found',
              description: 'It may have been deleted.',
              back: { href: addonPath(appId), label: 'Back to the application' },
            }}
          >
            {(loadedService) =>
              !customerId ? (
                <NoOrganizationAlert />
              ) : siblings.isPending ? (
                <BodySkeleton preset="form" />
              ) : (
                // Keyed so navigating between two duplicates never reuses the previous form state:
                // the form reads its initial values once, on mount.
                <ServiceForm
                  key={`${loadedService._id}:${memory ?? ''}:${vcpus ?? ''}`}
                  application={loadedApplication}
                  customerId={customerId}
                  initialValues={{
                    ...fromService(loadedService, siblings.data ?? []),
                    ...(memory && { memory }),
                    ...(vcpus && { vcpus }),
                  }}
                  source={{ id: loadedService._id, name: loadedService.microservice_name }}
                />
              )
            }
          </QueryState>
        )}
      </QueryState>
    </Page>
  );
}
