import { createJsonClient, type JsonClientFetch } from '../json-client.ts';
import type { RequestOptions } from './request.ts';

export interface AddonsClientOptions {
  /** Base URL up to the service root, e.g. `/addons-api` or `http://localhost:11101/api/v1/addons`. */
  baseUrl: string;
  /** Defaults to the global fetch, looked up per request so test interceptors are honoured. */
  fetch?: JsonClientFetch;
  /** `ApiError.service` of failures: `'addons-manager'` (the default) or `'marketplace'`. */
  service?: 'addons-manager' | 'marketplace';
}

export interface AddonsRequest extends RequestOptions {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  /** Path below the base URL. A trailing slash is kept: Flask redirects the collection without. */
  path: string;
  query?: Record<string, string | undefined>;
  body?: unknown;
}

export interface AddonsResponse {
  status: number;
  /** Parsed JSON, or undefined for an empty body. */
  body: unknown;
}

/**
 * Minimal transport for the addons-manager and marketplace-manager. They are not part of the
 * system-manager OpenAPI spec and live behind other base URLs, so they do not use the
 * openapi-fetch client of `createOakestraClient`.
 */
export interface AddonsClient {
  readonly baseUrl: string;
  request(request: AddonsRequest): Promise<AddonsResponse>;
}

export function createAddonsClient(options: AddonsClientOptions): AddonsClient {
  const client = createJsonClient({
    baseUrl: options.baseUrl,
    fetch: options.fetch,
    service: options.service ?? 'addons-manager',
    // Both backends keep one wording: to an Admin they are one feature, and the addon manager
    // pages show these messages as they are.
    serviceLabel: 'addons service',
  });

  return {
    baseUrl: client.baseUrl,
    async request({ method, path, query, body, signal }) {
      const { status, body: parsed } = await client.send(method, path, { query, body, signal });
      return { status, body: parsed };
    },
  };
}
