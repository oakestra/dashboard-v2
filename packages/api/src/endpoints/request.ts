import type { z } from 'zod';

import {
  ApiError,
  INVALID_RESPONSE_CODE,
  apiErrorFromResponse,
  isMarkedSessionAlive,
} from '../errors.ts';

/** Options every read accepts, so TanStack Query can cancel requests it no longer needs. */
export interface RequestOptions {
  signal?: AbortSignal;
}

interface RawResult {
  data?: unknown;
  error?: unknown;
  response: Response;
}

export interface Call {
  method: string;
  /** Concrete path for error messages, e.g. `/user/Admin`. */
  path: string;
}

/**
 * Request options of calls without a result: the body is not parsed, so a successful answer in
 * plain text ("ok") does not fail.
 */
export const IGNORE_BODY = { parseAs: 'text' } as const;

function invalidResponse(call: Call, details: { body?: unknown; cause: unknown }): ApiError {
  return new ApiError('The Oakestra API returned data in an unexpected format.', {
    kind: 'invalid-response',
    status: 200,
    ...call,
    code: INVALID_RESPONSE_CODE,
    ...details,
  });
}

/** What openapi-fetch threw instead of returning a result, sorted like in `createJsonClient`. */
function failed(error: unknown, call: Call): unknown {
  // openapi-fetch parses the body of a 2xx itself: an HTML page here usually means that the
  // configured API URL points at some other server.
  if (error instanceof SyntaxError) return invalidResponse(call, { cause: error });
  // fetch rejects with a TypeError when no response arrived (offline, DNS, CORS, reset).
  if (error instanceof TypeError) {
    return new ApiError('Could not reach the Oakestra API. Check your connection and try again.', {
      kind: 'network',
      status: 0,
      ...call,
      cause: error,
    });
  }
  // An abort (TanStack Query expects it as is), an ApiError of the token refresh, or a bug in a
  // fetch wrapper.
  return error;
}

/** Runs one openapi-fetch call and turns every failure into an ApiError. */
export async function send(call: Call, run: () => Promise<RawResult>): Promise<unknown> {
  let result: RawResult;
  try {
    result = await run();
  } catch (error) {
    throw failed(error, call);
  }
  const { response } = result;
  if (!response.ok) {
    throw apiErrorFromResponse({
      status: response.status,
      ...call,
      body: result.error,
      sessionAlive: isMarkedSessionAlive(response) || undefined,
    });
  }
  return result.data;
}

export function parse<T extends z.ZodType>(schema: T, data: unknown, call: Call): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw invalidResponse(call, { body: data, cause: result.error });
  return result.data;
}

/**
 * Request bodies are typed by our models, not by the spec: most endpoints declare no request body
 * at all, and the ones that do are sometimes wrong (login documents `organization`, the backend
 * reads `organization_name`). This hands a model-typed body to openapi-fetch.
 */
export function body<T>(value: T): never {
  return value as never;
}
