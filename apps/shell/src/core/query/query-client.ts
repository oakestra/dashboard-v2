import { isApiError } from '@oakestra/api';
// The `meta` typing (`silent`, `errorMessage`) is declared by the SDK, so addons get it too.
import type { Notify } from '@oakestra/dashboard-sdk';
import { createQueryCaches, QUERY_CLIENT_DEFAULTS } from '@oakestra/dashboard-sdk/host';
import { QueryClient } from '@tanstack/react-query';

/** Client errors will not fix themselves on a retry; network and server errors might. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
  return failureCount < 1;
}

/**
 * The toast policy (which failures toast, which render inline) and the shared defaults come from
 * the SDK, so the test host that addons render in applies the same ones.
 */
export function createQueryClient(notify: Notify): QueryClient {
  return new QueryClient({
    ...createQueryCaches(notify),
    defaultOptions: {
      queries: {
        ...QUERY_CLIENT_DEFAULTS.queries,
        staleTime: 10_000,
        retry: shouldRetry,
      },
      mutations: {
        ...QUERY_CLIENT_DEFAULTS.mutations,
        retry: false,
      },
    },
  });
}
