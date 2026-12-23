import type { Application, Service } from '@oakestra/api';
import {
  applicationQuery,
  platformQueryKeys,
  seedFromLists,
  serviceQuery,
  type OakestraApi,
} from '@oakestra/dashboard-sdk';
import { queryOptions, type QueryClient } from '@tanstack/react-query';

// Every key of this package sits under `platformQueryKeys.applications()` or `.services()`: the
// lists are SDK platform queries other packages and the shell may share, and invalidating one
// prefix also refreshes the details below it.

/**
 * Newest first: ObjectIds start with their creation time, so they sort chronologically. Not a
 * `select` on `applicationsQuery`: that query is shared (with the overview tiles, among others),
 * and callers that only count the applications need no sorted copy.
 */
export function newestFirst(applications: readonly Application[]): Application[] {
  return [...applications].sort((a, b) => b._id.localeCompare(a._id));
}

/**
 * `applicationQuery` seeded from a cached list, so a page reached from the list renders at once.
 * Detail queries under the same prefix hold no arrays, so `seedFromLists` skips them.
 */
export function seededApplicationQuery(
  api: OakestraApi,
  queryClient: QueryClient,
  applicationId: string,
) {
  return queryOptions({
    ...applicationQuery(api, applicationId),
    ...seedFromLists<Application>(
      queryClient,
      platformQueryKeys.applications(),
      (application) => application._id === applicationId,
    ),
  });
}

/** `serviceQuery` seeded from the cached services of an application (see above). */
export function seededServiceQuery(api: OakestraApi, queryClient: QueryClient, serviceId: string) {
  return queryOptions({
    ...serviceQuery(api, serviceId),
    ...seedFromLists<Service>(
      queryClient,
      platformQueryKeys.services(),
      (service) => service._id === serviceId,
    ),
  });
}
