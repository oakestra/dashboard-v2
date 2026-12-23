import type { Application, Service } from '@oakestra/api';
import {
  allApplicationsQuery,
  allServicesQuery,
  applicationsQuery,
  profileQuery,
  servicesByApplicationQuery,
  useCurrentUser,
  useOakestraApi,
  usePermissions,
} from '@oakestra/dashboard-sdk';
import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';

const SILENT = { meta: { silent: true } };
// Slower than the clusters' poll: without a list of all their services, a viewer costs one request
// per application and round.
const POLLED = { ...SILENT, refetchInterval: 30_000 };
// One empty array for all renders, so a pending or failed list doesn't rebuild the graph each time.
const NO_SERVICES: readonly Service[] = [];

/** Failed with nothing to show. A failed refetch keeps the data and is only outdated. */
const isMissing = (query: UseQueryResult) => query.isError && query.data === undefined;
const isOutdated = (query: UseQueryResult) => query.isError && query.data !== undefined;

// Kept out of the hook on purpose: TanStack reruns `combine` whenever it gets a new function.
function combineServices(results: UseQueryResult<Service[]>[]) {
  return {
    services: results.flatMap((result) => result.data ?? []),
    pending: results.some((result) => result.isPending),
    failed: results.some(isMissing),
    outdated: results.some(isOutdated),
  };
}

/**
 * The services the viewer may see, for the workers in the topology. An Admin reads the
 * platform-wide list, everyone else only has endpoints for their own applications (the profile
 * gives the `_id`, then one list per application). An Infrastructure_Provider may have none of
 * these, so failures are silent and `failed` only tells the page to say the workers are missing;
 * the cluster tree never depends on it.
 */
export function useTopologyServices(): {
  services: readonly Service[];
  /** By id, for names and owners. May lack applications whose services are listed. */
  applications: ReadonlyMap<string, Application>;
  /** Never true together with `failed`. */
  pending: boolean;
  failed: boolean;
  /** The last refresh failed, so `services` may no longer be where they run. */
  outdated: boolean;
} {
  const api = useOakestraApi();
  const username = useCurrentUser()?.username ?? null;
  const isAdmin = usePermissions().hasRole('Admin');

  const allApplications = useQuery({
    ...allApplicationsQuery(api),
    ...SILENT,
    enabled: isAdmin,
  });
  const all = useQuery({ ...allServicesQuery(api), ...POLLED, enabled: isAdmin });
  const profile = useQuery({
    ...profileQuery(api, username ?? ''),
    ...SILENT,
    enabled: !isAdmin && username !== null,
  });
  const userId = profile.data?._id;
  const ownApplications = useQuery({
    ...applicationsQuery(api, userId ?? ''),
    ...SILENT,
    enabled: !isAdmin && userId !== undefined,
  });
  const own = useQueries({
    queries: (ownApplications.data ?? []).map((application) => ({
      ...servicesByApplicationQuery(api, application._id),
      ...POLLED,
    })),
    combine: combineServices,
  });

  const visibleApplications = isAdmin ? allApplications.data : ownApplications.data;
  const applications = useMemo(
    () => new Map((visibleApplications ?? []).map((application) => [application._id, application])),
    [visibleApplications],
  );

  if (isAdmin) {
    return {
      services: all.data ?? NO_SERVICES,
      applications,
      pending: all.isPending,
      failed: isMissing(all),
      outdated: isOutdated(all),
    };
  }
  const failed = isMissing(profile) || isMissing(ownApplications) || own.failed;
  return {
    services: own.services,
    applications,
    // Without a profile the application list never starts, so it stays pending for good.
    pending: !failed && (profile.isPending || ownApplications.isPending || own.pending),
    failed,
    outdated: own.outdated,
  };
}
