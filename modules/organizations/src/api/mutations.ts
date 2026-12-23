import type { Organization } from '@oakestra/api';
import {
  organizationsQuery,
  platformQueryKeys,
  useNotify,
  useOakestraApi,
  type OakestraApi,
} from '@oakestra/dashboard-sdk';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { applyMemberChange, type MemberChange } from '../members';

// Members and their organization roles are served by the user endpoints too; the user queries
// belong to the users package, so they are reached through the platform keys.
function invalidateOrganizationsAndUsers(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: platformQueryKeys.organizations() }),
    queryClient.invalidateQueries({ queryKey: platformQueryKeys.users() }),
  ]);
}

export function useCreateOrganization() {
  const api = useOakestraApi();
  const queryClient = useQueryClient();
  const notify = useNotify();
  return useMutation({
    mutationFn: (name: string) => api.organizations.create({ name, member: [] }),
    meta: { silent: true },
    onSuccess: async (_data, name) => {
      notify.success(`Organization ${name} created`);
      await invalidateOrganizationsAndUsers(queryClient);
    },
  });
}

export function useDeleteOrganization() {
  const api = useOakestraApi();
  const queryClient = useQueryClient();
  const notify = useNotify();
  return useMutation({
    mutationFn: (organization: Organization) => api.organizations.delete(organization._id),
    meta: { errorMessage: 'Could not delete the organization' },
    onSuccess: async (_data, organization) => {
      notify.success(`Organization ${organization.name} deleted`);
      await invalidateOrganizationsAndUsers(queryClient);
    },
  });
}

/**
 * `PUT /organization/{id}` replaces name and member list together, so both hooks below read the
 * organization again and apply their one change to that. A list from the cache would drop everyone
 * added since the page loaded. A change made between this read and the write is still lost,
 * because the backend has no endpoint for single members.
 */
async function readOrganization(
  api: OakestraApi,
  queryClient: QueryClient,
  organizationId: string,
) {
  const organizations = await api.organizations.list();
  // If the change is refused now, the page should show the state that refused it.
  queryClient.setQueryData(organizationsQuery(api).queryKey, organizations);
  const organization = organizations.find((candidate) => candidate._id === organizationId);
  if (!organization) throw new Error('The organization no longer exists.');
  return organization;
}

export function useUpdateMembers({ _id, name }: Organization) {
  const api = useOakestraApi();
  const queryClient = useQueryClient();
  const notify = useNotify();
  return useMutation({
    mutationFn: async (change: MemberChange) => {
      const current = await readOrganization(api, queryClient, _id);
      await api.organizations.update(_id, {
        name: current.name,
        member: applyMemberChange(current, change),
      });
    },
    meta: { errorMessage: 'Could not update the members' },
    onSuccess: async () => {
      notify.success(`Members of ${name} updated`);
      await invalidateOrganizationsAndUsers(queryClient);
    },
  });
}

export function useRenameOrganization({ _id }: Organization) {
  const api = useOakestraApi();
  const queryClient = useQueryClient();
  const notify = useNotify();
  return useMutation({
    mutationFn: async (name: string) => {
      const { member } = await readOrganization(api, queryClient, _id);
      await api.organizations.update(_id, { name, member });
    },
    meta: { silent: true },
    onSuccess: async (_data, name) => {
      notify.success(`Organization renamed to ${name}`);
      await invalidateOrganizationsAndUsers(queryClient);
    },
  });
}
