/**
 * Pieces of the shell that the SDK's test host has to reproduce exactly:
 * `@oakestra/dashboard-sdk/host`.
 *
 * Only the shell and `./testing` import it; lint keeps addons and linked modules out. It is not
 * part of the root entry because addons must never build a `QueryClient` of their own (they share
 * the shell's), so a cache factory in their API would only invite that mistake. It imports nothing
 * that holds React context: the shell loads this entry next to the shared root module, not
 * through it.
 */
import { describeError } from '@oakestra/api';
import { MutationCache, QueryCache } from '@tanstack/react-query';

import { isSessionError } from './session-error';
import type { Notify } from './types';

export interface QueryCaches {
  readonly queryCache: QueryCache;
  readonly mutationCache: MutationCache;
}

/**
 * The dashboard's error toast policy, as the caches of a `QueryClient`:
 *
 * - Mutations toast every failure unless `meta.silent`, titled `meta.errorMessage`.
 * - Queries toast only when a refetch fails while data is already on screen. A query without data
 *   renders its error inline, and a toast on top would say the same thing twice.
 * - Session errors (a 401 of the Oakestra API after the refresh attempt) never toast: the logout
 *   already explained it.
 *
 * ```ts
 * new QueryClient({ ...createQueryCaches(notify), defaultOptions: { ... } });
 * ```
 *
 * The test host uses the same caches, so a component that also toasts in `onError` shows two
 * toasts in an addon test, as it would in the shell.
 */
export function createQueryCaches(notify: Notify): QueryCaches {
  return {
    queryCache: new QueryCache({
      onError(error, query) {
        if (query.meta?.silent || isSessionError(error)) return;
        if (query.state.data === undefined) return;
        notify.error(query.meta?.errorMessage ?? 'Could not refresh the data on this page', {
          description: describeError(error),
          id: `query-error:${query.queryHash}`,
        });
      },
    }),
    mutationCache: new MutationCache({
      onError(error, _variables, _context, mutation) {
        if (mutation.meta?.silent || isSessionError(error)) return;
        notify.error(mutation.meta?.errorMessage ?? 'The action failed', {
          description: describeError(error),
        });
      },
    }),
  };
}
