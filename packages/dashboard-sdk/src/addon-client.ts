import { createJsonClient, type JsonClient } from '@oakestra/api';
import { useMemo } from 'react';

import { addonApiBasePath, assertBelowAddonApi } from './addon-api';
import { useAddonContext, useHostContext } from './hooks';

export type {
  EventsOptions,
  JsonClient as AddonClient,
  JsonPath,
  JsonQuery,
  JsonRequestOptions,
  JsonResponse,
  JsonSchemaOptions,
  ServerEvent,
  StreamOptions,
} from '@oakestra/api';

/**
 * The typed client for the addon's own backend, the one behind `/addon-assets/<addon>/api`:
 *
 * ```ts
 * const client = useAddonClient();
 * const addonKey = useAddonQueryKey();
 * const run = useQuery({
 *   queryKey: addonKey('runs', id),
 *   queryFn: ({ signal }) => client.get(['runs', id], { signal, schema: runSchema }),
 * });
 * ```
 *
 * It sends the user's token, parses JSON, validates against `schema` (any Standard Schema, such
 * as zod) and turns every failure into an `ApiError` with a readable `message`, the backend's
 * `code` and `fieldErrors`. Its `service` is the addon id, so a 401 from the addon's backend is
 * never mistaken for the end of the dashboard session. `events()` reads one server-sent event
 * stream (`useAddonEvents()` keeps one open), `stream()` returns the raw `Response` of any other
 * streamed body. Only paths below the addon's own API are accepted.
 *
 * For the bare `fetch`, use `useAddonApi()`.
 */
export function useAddonClient(): JsonClient {
  const { addonBackendFetch } = useHostContext();
  const { addonId } = useAddonContext();
  return useMemo(() => {
    const baseUrl = addonApiBasePath(addonId);
    return createJsonClient({
      baseUrl,
      service: addonId,
      // async, so a refused path rejects like any failed request instead of throwing in render.
      fetch: async (request) => {
        assertBelowAddonApi(baseUrl, new URL(request.url));
        return addonBackendFetch(request);
      },
    });
  }, [addonId, addonBackendFetch]);
}

export { isSessionError } from './session-error';
