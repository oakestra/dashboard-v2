import { createJsonClient, type JsonClient, type JsonClientFetch } from '../json-client.ts';

export interface AddonsClientOptions {
  /** Base URL up to the service root, e.g. `/addons-api` or `http://localhost:11101/api/v1/addons`. */
  baseUrl: string;
  /** Defaults to the global fetch, looked up per request so test interceptors are honoured. */
  fetch?: JsonClientFetch;
  /** `ApiError.service` of failures: `'addons-manager'` (the default) or `'marketplace'`. */
  service?: 'addons-manager' | 'marketplace';
}

/**
 * The transport for the addons-manager and marketplace-manager. They are not part of the
 * system-manager OpenAPI spec and live behind other base URLs, so they do not use the
 * openapi-fetch client of `createOakestraClient`.
 */
export function createAddonsClient(options: AddonsClientOptions): JsonClient {
  return createJsonClient({
    baseUrl: options.baseUrl,
    fetch: options.fetch,
    service: options.service ?? 'addons-manager',
    // Both backends keep one wording: to an Admin they are one feature, and the addon manager
    // pages show these messages as they are.
    serviceLabel: 'addons service',
  });
}
