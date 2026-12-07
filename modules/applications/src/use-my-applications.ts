import {
  applicationsQuery,
  profileQuery,
  useCurrentUser,
  useOakestraApi,
} from '@oakestra/dashboard-sdk';
import { useQuery } from '@tanstack/react-query';

/**
 * The current user's applications. `GET /applications/{userId}` takes the user's `_id`, not the
 * name, so the profile has to load first. `silent` keeps failures out of the toasts for a page
 * that shows them itself, `refetchInterval` polls the application list.
 */
export function useMyApplications({
  silent = false,
  refetchInterval,
}: { silent?: boolean; refetchInterval?: number } = {}) {
  const user = useCurrentUser();
  const api = useOakestraApi();

  const quiet = silent ? { meta: { silent: true } } : {};
  // The pages are behind the login, so the user is always set; `enabled` only satisfies types.
  const profile = useQuery({
    ...profileQuery(api, user?.username ?? ''),
    ...quiet,
    enabled: user !== null,
  });
  const userId = profile.data?._id;
  const applications = useQuery({
    ...applicationsQuery(api, userId ?? ''),
    ...quiet,
    refetchInterval,
    enabled: userId !== undefined,
  });

  return {
    profile,
    applications,
    /** The profile or the application list is still loading. */
    isPending: profile.isPending || applications.isPending,
    error: profile.error ?? applications.error,
    retry: () => void (profile.isError ? profile.refetch() : applications.refetch()),
  };
}
