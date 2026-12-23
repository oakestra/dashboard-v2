import type { StandardSchemaV1 } from '@standard-schema/spec';

import {
  ApiError,
  INVALID_RESPONSE_CODE,
  OAKESTRA_SERVICE,
  apiErrorFromResponse,
  defaultServiceLabel,
  isApiError,
  isMarkedSessionAlive,
  networkErrorMessage,
} from './errors.ts';
import {
  createServerEventParser,
  type EventsResumeState,
  type ServerEvent,
} from './server-events.ts';

export type { EventsResumeState, ServerEvent } from './server-events.ts';

export type JsonClientMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type JsonClientFetch = (request: Request) => Promise<Response>;

export interface JsonClientOptions {
  /** Base URL up to the service root, e.g. `/addons-api` or `/addon-assets/carbon/api`. */
  baseUrl: string;
  /** Defaults to the global fetch, looked up per request so test interceptors are honoured. */
  fetch?: JsonClientFetch;
  /**
   * Which backend this is, copied into every `ApiError.service`: `'oakestra'` (the default),
   * `'addons-manager'`, `'marketplace'` or an addon id.
   */
  service?: string;
  /** Names the backend in fallback messages; defaults to one derived from `service`. */
  serviceLabel?: string;
}

/**
 * A path below the base URL: a string that is used as it is, or a list of segments that are each
 * URI-encoded, so `['pools', id]` is safe for any id. An empty segment, `.` and `..` are refused:
 * they would turn the request into one for another resource.
 */
export type JsonPath = string | readonly (string | number)[];

/** Repeated keys come from arrays. `undefined`, `null` and `''` are left out. */
export type JsonQuery = Record<
  string,
  string | number | boolean | null | undefined | readonly (string | number | boolean)[]
>;

export interface JsonRequestOptions {
  query?: JsonQuery;
  /**
   * Sent as JSON, except `FormData`, `URLSearchParams`, `Blob` and `ArrayBuffer`, which go out
   * as they are (with the Content-Type fetch derives for them).
   */
  body?: unknown;
  signal?: AbortSignal;
  /** Merged over the defaults (`Accept: application/json`, and a JSON Content-Type for bodies). */
  headers?: HeadersInit;
}

export interface JsonSchemaOptions<Schema extends StandardSchemaV1> extends JsonRequestOptions {
  /**
   * Any Standard Schema (zod 4, valibot, arktype); the result is its output. A 204 skips it and
   * resolves to `undefined`.
   */
  schema: Schema;
}

export interface JsonResponse<T = unknown> {
  status: number;
  headers: Headers;
  /** Parsed JSON, the text when it is not JSON, or `undefined` for an empty body. */
  body: T;
}

export interface StreamOptions extends JsonRequestOptions {
  method?: JsonClientMethod;
}

export interface EventsOptions<T> extends StreamOptions {
  /**
   * How to read the `data` of an event. `json` (the default) parses it and keeps data that is not JSON
   * as text. Use `text` for a stream of plain text, where a chunk like `1.0` or `true` would
   * otherwise arrive as a number or a boolean.
   */
  parse?: 'json' | 'text';
  /** Any Standard Schema, checked against the `data` of every event. */
  schema?: StandardSchemaV1<unknown, T>;
  /** Resumes after this event (`Last-Event-ID`), if the server supports it. */
  lastEventId?: string;
  /** Called once the server has accepted the stream, before the first event. */
  onOpen?: () => void;
  /**
   * Called as the stream is read, after the events received so far were handed out, with what is
   * needed to continue it later. Servers may send `id:` and `retry:` without an event.
   */
  onResumeState?: (state: EventsResumeState) => void;
}

interface Call {
  method: string;
  path: string;
}

type Output<Schema extends StandardSchemaV1> = StandardSchemaV1.InferOutput<Schema>;

/**
 * A JSON client for a backend outside the system-manager's OpenAPI spec. Every failure is an
 * `ApiError` carrying `service`, except an abort, which is rethrown as it is because TanStack
 * Query expects to see the AbortError.
 */
export interface JsonClient {
  readonly baseUrl: string;
  readonly service: string;
  readonly serviceLabel: string;
  request<Schema extends StandardSchemaV1>(
    method: JsonClientMethod,
    path: JsonPath,
    options: JsonSchemaOptions<Schema>,
  ): Promise<Output<Schema>>;
  request<T = unknown>(
    method: JsonClientMethod,
    path: JsonPath,
    options?: JsonRequestOptions,
  ): Promise<T>;
  /** Like `request`, but with the status and headers (a DELETE that answers 200 or 204). */
  send<Schema extends StandardSchemaV1>(
    method: JsonClientMethod,
    path: JsonPath,
    options: JsonSchemaOptions<Schema>,
  ): Promise<JsonResponse<Output<Schema>>>;
  send<T = unknown>(
    method: JsonClientMethod,
    path: JsonPath,
    options?: JsonRequestOptions,
  ): Promise<JsonResponse<T>>;
  get: Shorthand;
  post: Shorthand;
  put: Shorthand;
  patch: Shorthand;
  delete: Shorthand;
  /**
   * The raw `Response` of a successful request, for SSE and other streamed bodies. A non-2xx
   * answer is read and thrown as an `ApiError` like in `request`. No Accept header is set unless
   * given.
   */
  stream(path: JsonPath, options?: StreamOptions): Promise<Response>;
  /**
   * The server-sent events of one connection. The request goes out when the iteration starts and
   * is cancelled when it stops (`break`) or `signal` aborts. The loop ends when the server closes
   * the stream, at once for a 204; a refused, broken or invalid stream throws an `ApiError`.
   *
   * ```ts
   * const reply = client.events('/chat', { method: 'POST', body, signal, parse: 'text' });
   * for await (const { data } of reply) {
   *   if (data !== '[DONE]') append(data);
   * }
   * ```
   */
  events<T = string>(
    path: JsonPath,
    options: EventsOptions<T> & { parse: 'text' },
  ): AsyncGenerator<ServerEvent<T>>;
  events<T = unknown>(path: JsonPath, options?: EventsOptions<T>): AsyncGenerator<ServerEvent<T>>;
}

interface Shorthand {
  <Schema extends StandardSchemaV1>(
    path: JsonPath,
    options: JsonSchemaOptions<Schema>,
  ): Promise<Output<Schema>>;
  <T = unknown>(path: JsonPath, options?: JsonRequestOptions): Promise<T>;
}

/**
 * Some backends (the addons-manager returns `json.dumps(...)` strings) label JSON `text/html`,
 * so the text is parsed whatever the Content-Type says. Anything that does not parse (an nginx
 * HTML error page) stays a string.
 */
function parseBody(text: string): unknown {
  if (text.trim() === '') return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function parseEventData(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function isRawBody(body: unknown): body is BodyInit {
  return (
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    body instanceof URLSearchParams ||
    (typeof Blob !== 'undefined' && body instanceof Blob) ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body)
  );
}

function searchFrom(query: JsonQuery | undefined): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    // Array.isArray does not narrow readonly arrays, hence the annotation.
    const values: readonly (string | number | boolean | null | undefined)[] = Array.isArray(value)
      ? (value as readonly (string | number | boolean)[])
      : [value as string | number | boolean | null | undefined];
    for (const item of values) {
      if (item === undefined || item === null || item === '') continue;
      search.append(key, String(item));
    }
  }
  return search.size > 0 ? `?${search.toString()}` : '';
}

function pathFrom(path: JsonPath): string {
  if (typeof path === 'string') return path === '' || path.startsWith('/') ? path : `/${path}`;
  return path
    .map((segment) => {
      const text = String(segment);
      // `DELETE /pools/` for a missing id could empty the collection, and the URL parser resolves
      // dots even when they are escaped.
      if (text === '' || text === '.' || text === '..') {
        throw new Error(`"${text}" cannot be a path segment (in ${JSON.stringify(path)}).`);
      }
      return `/${encodeURIComponent(text)}`;
    })
    .join('');
}

// Header values are bytes; an id may hold any character, so it goes out as UTF-8 like EventSource
// sends it.
function headerBytes(text: string): string {
  return Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join('');
}

function isAbort(error: unknown, signal: AbortSignal | undefined): boolean {
  // An abort with a custom reason rejects with that reason, not with an AbortError.
  if (signal?.aborted) return true;
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

export function createJsonClient(options: JsonClientOptions): JsonClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const service = options.service ?? OAKESTRA_SERVICE;
  const serviceLabel = options.serviceLabel ?? defaultServiceLabel(service);
  const fetchFn = options.fetch ?? ((request: Request) => globalThis.fetch(request));

  function build(
    method: string,
    path: JsonPath,
    init: JsonRequestOptions,
    accept: string | undefined,
  ): { request: Request; call: Call } {
    const relative = pathFrom(path);
    const suffix = searchFrom(init.query);
    const headers = new Headers();
    if (accept) headers.set('Accept', accept);
    let body: BodyInit | undefined;
    if (init.body !== undefined) {
      if (isRawBody(init.body)) {
        body = init.body;
      } else {
        headers.set('Content-Type', 'application/json');
        body = JSON.stringify(init.body);
      }
    }
    new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    // Relative base URLs ("/addons-api") need an origin to form a Request, unlike fetch(). Built
    // outside the network try block so a malformed URL is reported as itself.
    const origin = (globalThis as { location?: { href: string } }).location?.href;
    const request = new Request(new URL(`${baseUrl}${relative}${suffix}`, origin), {
      method,
      headers,
      body,
      signal: init.signal,
    });
    return { request, call: { method, path: `${relative}${suffix}` } };
  }

  function failed(error: unknown, signal: AbortSignal | undefined, call: Call): unknown {
    if (isAbort(error, signal) || isApiError(error)) return error;
    // fetch rejects with a TypeError when no response arrived (offline, DNS, CORS, reset).
    // Anything else is a bug in a fetch wrapper and should surface as itself.
    if (error instanceof TypeError) {
      return new ApiError(networkErrorMessage(serviceLabel), {
        kind: 'network',
        status: 0,
        ...call,
        service,
        cause: error,
      });
    }
    return error;
  }

  async function exchange(
    method: string,
    path: JsonPath,
    init: JsonRequestOptions,
    accept: string | undefined,
    readBody: boolean,
  ): Promise<{ response: Response; body: unknown; call: Call }> {
    const { request, call } = build(method, path, init, accept);
    let response: Response;
    let body: unknown;
    try {
      response = await fetchFn(request);
      if (readBody || !response.ok) body = parseBody(await response.text());
    } catch (error) {
      throw failed(error, init.signal, call);
    }
    if (!response.ok) {
      throw apiErrorFromResponse({
        status: response.status,
        ...call,
        body,
        service,
        serviceLabel,
        sessionAlive: isMarkedSessionAlive(response) || undefined,
      });
    }
    return { response, body, call };
  }

  async function validate(
    schema: StandardSchemaV1,
    body: unknown,
    status: number,
    call: Call,
  ): Promise<unknown> {
    const result = await schema['~standard'].validate(body);
    if (!result.issues) return result.value;
    throw new ApiError(`The ${serviceLabel} returned data in an unexpected format.`, {
      kind: 'invalid-response',
      status,
      ...call,
      body,
      service,
      code: INVALID_RESPONSE_CODE,
      cause: result.issues,
    });
  }

  async function send(
    method: JsonClientMethod,
    path: JsonPath,
    init: JsonRequestOptions & { schema?: StandardSchemaV1 } = {},
  ): Promise<JsonResponse> {
    const { response, body, call } = await exchange(method, path, init, 'application/json', true);
    // 204 has no body by definition, so there is nothing to hold against the schema.
    const value =
      init.schema && response.status !== 204
        ? await validate(init.schema, body, response.status, call)
        : body;
    return { status: response.status, headers: response.headers, body: value };
  }

  async function request(
    method: JsonClientMethod,
    path: JsonPath,
    init?: JsonRequestOptions & { schema?: StandardSchemaV1 },
  ): Promise<unknown> {
    return (await send(method, path, init)).body;
  }

  async function* events<T>(
    path: JsonPath,
    init: EventsOptions<T> = {},
  ): AsyncGenerator<ServerEvent<T>> {
    const { signal, schema, parse = 'json', lastEventId, onOpen, onResumeState } = init;
    const headers = new Headers(init.headers);
    if (lastEventId) headers.set('Last-Event-ID', headerBytes(lastEventId));
    const { response, call } = await exchange(
      init.method ?? 'GET',
      path,
      { ...init, headers },
      'text/event-stream',
      false,
    );
    if (response.status === 204 || !response.body) return;
    const reader = response.body.getReader();
    // Not every fetch wrapper ties the body to the signal, and a pending read would never settle.
    const cancel = () => void reader.cancel().catch(() => undefined);
    signal?.addEventListener('abort', cancel);
    try {
      signal?.throwIfAborted();
      // A proxy's HTML page or a JSON answer would otherwise read as a stream without events.
      if (!/^text\/event-stream\b/i.test(response.headers.get('Content-Type') ?? '')) {
        throw new ApiError(`The ${serviceLabel} did not answer with an event stream.`, {
          kind: 'invalid-response',
          status: response.status,
          ...call,
          service,
          code: INVALID_RESPONSE_CODE,
        });
      }
      onOpen?.();
      const parser = createServerEventParser(lastEventId);
      const decoder = new TextDecoder();
      for (;;) {
        const chunk = await reader.read().catch((error: unknown) => {
          throw failed(error, signal, call);
        });
        signal?.throwIfAborted();
        if (chunk.done) return;
        for (const event of parser.push(decoder.decode(chunk.value, { stream: true }))) {
          let data = parse === 'text' ? event.data : parseEventData(event.data);
          if (schema) data = await validate(schema, data, response.status, call);
          signal?.throwIfAborted();
          yield { ...event, data: data as T };
        }
        onResumeState?.(parser.resumeState());
      }
    } finally {
      signal?.removeEventListener('abort', cancel);
      cancel();
    }
  }

  const shorthand =
    (method: JsonClientMethod): Shorthand =>
    (path: JsonPath, init?: JsonRequestOptions & { schema?: StandardSchemaV1 }) =>
      request(method, path, init) as never;

  return {
    baseUrl,
    service,
    serviceLabel,
    request,
    send,
    get: shorthand('GET'),
    post: shorthand('POST'),
    put: shorthand('PUT'),
    patch: shorthand('PATCH'),
    delete: shorthand('DELETE'),
    async stream(path, init = {}) {
      const { response } = await exchange(init.method ?? 'GET', path, init, undefined, false);
      return response;
    },
    events,
  };
}
