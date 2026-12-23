/**
 * `@oakestra/dashboard-sdk/host`: what the shell and the SDK's test host have to do the same way.
 * That is validating an addon definition, resolving, filtering and ordering contributions, turning
 * addon routes into react-router's, and the toast policy.
 *
 * Only the shell and `./testing` import it; lint keeps addons and linked modules out. It is not
 * part of the root entry because addons must never build a `QueryClient` of their own (they share
 * the shell's), so a cache factory in their API would only invite that mistake. It imports nothing
 * that holds React context (so neither `./context` nor `./hooks`): the shell loads this entry next
 * to the shared root module, not through it, and would get a second context object.
 */
import { describeError } from '@oakestra/api';
import { MutationCache, QueryCache, type DefaultOptions, type Query } from '@tanstack/react-query';

import { isSessionError } from './session-error';
import type { Notify } from './types';

export { isContributionVisible } from './contribution-visibility';
export {
  compareOrder,
  contributionLabel,
  joinAddonPath,
  relativeAddonPath,
  resolveAddonContributions,
  selectContributions,
  type RegisteredContributions,
  type ResolvedContribution,
} from './addon-contributions';
export {
  AddonDefinitionError,
  callable,
  navGroupSchema,
  parseAddonDefinition,
  reactComponent,
  readAddonDefinition,
  type AddonDefinitionReading,
} from './addon-definition';
export {
  addonCrumbTrail,
  addonRouteObjects,
  matchAddonRoutes,
  type AddonCrumb,
  type AddonRoleGate,
} from './addon-routes';
export { assertAppPath, parseAppPath } from './app-path';
export { ErrorBoundary, type ErrorBoundaryProps } from './error-boundary';

/**
 * Query client defaults the shell and the test host share. `networkMode: 'always'` because
 * an orchestrator on localhost or an edge LAN is reachable while the browser reports offline. By
 * default TanStack Query would hold requests back and send a paused "Delete" once the browser is
 * online again. That mode turns off the refetch on reconnect, hence the explicit option.
 */
export const QUERY_CLIENT_DEFAULTS = {
  queries: { networkMode: 'always', refetchOnReconnect: true },
  mutations: { networkMode: 'always' },
} as const satisfies DefaultOptions;

export interface QueryCaches {
  readonly queryCache: QueryCache;
  readonly mutationCache: MutationCache;
}

function toastMeta(query: Query<unknown, unknown>) {
  // `query.meta` is that of the last fetch, so one silent badge would mute every page that shows the
  // same data. It is only used when no observer is mounted.
  const metas =
    query.observers.length > 0
      ? query.observers.map((observer) => observer.options.meta)
      : [query.meta];
  const loud = metas.filter((meta) => !meta?.silent);
  if (loud.length === 0) return null;
  return { errorMessage: loud.find((meta) => meta?.errorMessage)?.errorMessage };
}

/**
 * The dashboard's error toast policy, as the caches of a `QueryClient`:
 *
 * - Mutations toast every failure unless `meta.silent`, titled `meta.errorMessage`.
 * - Queries toast only when a refetch fails while data is already on screen. A query without data
 *   renders its error inline, and a toast on top would say the same thing twice. A query is silent
 *   only if every mounted component using it says so, whichever of them fetched.
 * - Session errors (a 401 of the Oakestra API after the refresh attempt) never toast: the logout
 *   already explained it.
 *
 * ```ts
 * new QueryClient({ ...createQueryCaches(notify), defaultOptions: QUERY_CLIENT_DEFAULTS });
 * ```
 *
 * The test host uses the same caches, so a component that also toasts in `onError` shows two
 * toasts in an addon test, as it would in the shell.
 */
export function createQueryCaches(notify: Notify): QueryCaches {
  return {
    queryCache: new QueryCache({
      onError(error, query) {
        if (query.state.data === undefined || isSessionError(error)) return;
        const meta = toastMeta(query);
        if (!meta) return;
        notify.error(meta.errorMessage ?? 'Could not refresh the data on this page', {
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
