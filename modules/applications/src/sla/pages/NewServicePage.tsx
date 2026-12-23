import { useAddonPath, useCurrentUser, useOakestraApi } from '@oakestra/dashboard-sdk';
import { Page, QueryState } from '@oakestra/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router';

import { seededApplicationQuery } from '../../queries';
import { NoOrganizationAlert } from '../components/NoOrganizationAlert';
import { ServiceForm } from '../components/ServiceForm';
import { defaultServiceValues } from '../model/schema';

export function NewServicePage() {
  const { appId = '' } = useParams();
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const customerId = useCurrentUser()?.organization ?? null;
  const application = useQuery(seededApplicationQuery(api, useQueryClient(), appId));

  return (
    <Page title="New service" description="Describe the service. You can also import an SLA file.">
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
        {(loaded) =>
          customerId ? (
            <ServiceForm
              application={loaded}
              customerId={customerId}
              initialValues={defaultServiceValues(loaded.application_namespace)}
            />
          ) : (
            <NoOrganizationAlert />
          )
        }
      </QueryState>
    </Page>
  );
}
