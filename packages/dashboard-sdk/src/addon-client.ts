import { createJsonClient, type JsonClient } from '@oakestra/api';
import { useMemo } from 'react';

import { addonApiBasePath, assertBelowAddonApi } from './addon-api';
import { useAddonContext, useHostContext } from './hooks';

export type {
  JsonClient as AddonClient,
  JsonQuery,
  JsonRequestOptions,
  JsonResponse,
  JsonSchemaOptions,
  StreamOptions,
} from '@oakestra/api';

/**
 * The typed client for the addon's own backend, the one behind `/addon-assets/<addon>/api`:
 *
 * ```ts
 * const client = useAddonClient();
 * const runs = useQuery({
 *   queryKey: addonQueryKey(ADDON_ID, 'runs'),
 *   queryFn: ({ signal }) => client.get('/runs', { signal, schema: runsSchema }),
 * });
 * ```
 *
 * It sends the user's token, parses JSON, validates against `schema` (any Standard Schema, such
 * as zod) and turns every failure into an `ApiError` with a readable `message`, the backend's
 * `code` and `fieldErrors`. Its `service` is the addon id, so a 401 from the addon's backend is
 * never mistaken for the end of the dashboard session. `stream()` returns the raw `Response` for
 * server-sent events. Only paths below the addon's own API are accepted.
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
