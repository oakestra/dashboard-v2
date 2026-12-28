/**
 * An in-memory stand-in for an addon's own backend, for tests: the `backend` option of
 * `renderInHost` and `createTestHost`. Part of `./testing`; it has no dependencies, so it works with
 * any test runner.
 */

/** The HTTP methods a route can be declared for. */
export type FakeMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

const METHODS: readonly string[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

/** What a route handler gets. Paths are relative to the addon's API root. */
export interface FakeRequest {
  readonly method: FakeMethod;
  /** E.g. `/pools/p-1`, without the query string. */
  readonly path: string;
  /** The `:name` segments of the route, decoded. */
  readonly params: Readonly<Record<string, string>>;
  readonly query: URLSearchParams;
  /**
   * The parsed JSON body, the text when it is not JSON, `undefined` without a body. FormData and
   * other binary bodies are left to `request`.
   */
  readonly body: unknown;
  readonly headers: Headers;
  /** The request as the addon sent it (its body already read). */
  readonly request: Request;
}

/**
 * Answers a request: a `Response` (build one with `json()`), any other value (sent as JSON with
 * status 200) or nothing (204). It may be async; return `deferred().promise` to keep the request
 * pending until the test resolves it. A thrown error rejects the request like a network failure.
 */
export type FakeRouteHandler = (request: FakeRequest) => unknown;

/** `'GET /pools'`, `'DELETE /pools/:id'`: a method, a space, a path. */
export type FakeRouteKey = `${FakeMethod} /${string}`;

export type FakeRoutes = Partial<Record<FakeRouteKey, FakeRouteHandler>>;

/** One request the backend received, matched or not. */
export interface FakeCall {
  readonly method: string;
  /** Relative to the API root, with the query string as sent: `/pools?status=ready`. */
  readonly path: string;
  /** Parsed like `FakeRequest.body`. Left out when the request had none. */
  readonly body?: unknown;
}

export interface FakeBackendOptions {
  /**
   * What happens on a request no route matches, besides the 404 it gets: `'warn'` (the default)
   * logs it with the declared routes, so a typo is found even when the UI swallows the error.
   * `'silent'` for tests that send such requests on purpose.
   */
  onUnmatched?: 'warn' | 'silent';
}

export interface FakeBackend {
  /**
   * The host function the shell would provide (`addonBackendFetch`). `renderInHost` and
   * `createTestHost` take the whole backend and wire this in.
   */
  readonly fetch: (request: Request) => Promise<Response>;
  /** Every request so far, oldest first. */
  readonly calls: readonly FakeCall[];
  /**
   * Overrides routes for the rest of the test (or until `reset()`), e.g. to make one endpoint
   * fail. The latest `use` wins over earlier ones and over the routes the backend was created
   * with; other routes keep working.
   */
  use(routes: FakeRoutes): void;
  /** Drops the overrides of `use` and the recorded calls. */
  reset(): void;
}

/**
 * A JSON `Response`: `json(pools)`, `json({ message: 'Pool is in use' }, { status: 409 })`.
 * Headers in `init` win over the JSON content type.
 */
export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has('content-type')) headers.set('content-type', 'application/json');
  const status = init.status ?? 200;
  // These statuses must not have a body; the Response constructor throws otherwise.
  const body = status === 204 || status === 205 || status === 304 ? null : JSON.stringify(data);
  return new Response(body, { ...init, status, headers });
}

export interface EventStream {
  /** What the route handler returns. Good for one connection. */
  readonly response: Response;
  /** Sends an event. A string goes out as it is, anything else as JSON. */
  send(data: unknown, options?: { event?: string; id?: string }): void;
  /** Ends the stream the way a server does. `useAddonEvents()` then connects again. */
  close(): void;
  /** Breaks the connection off, which the client sees as a network error. */
  fail(): void;
}

/**
 * A server-sent event stream driven by the test:
 *
 * ```ts
 * const events = eventStream();
 * const backend = createFakeBackend({ 'GET /runs/:id/events': () => events.response });
 * renderInHost(<RunPage />, { backend });
 * act(() => events.send({ state: 'done' }, { id: '7' }));
 * ```
 */
export function eventStream(): EventStream {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start: (started) => {
      controller = started;
    },
  });
  const encoder = new TextEncoder();
  return {
    response: new Response(body, { headers: { 'content-type': 'text/event-stream' } }),
    send(data, { event, id } = {}) {
      const text = typeof data === 'string' ? data : JSON.stringify(data);
      const lines = [
        ...(event === undefined ? [] : [`event: ${event}`]),
        ...(id === undefined ? [] : [`id: ${id}`]),
        ...text.split('\n').map((line) => `data: ${line}`),
      ];
      controller.enqueue(encoder.encode(`${lines.join('\n')}\n\n`));
    },
    close: () => controller.close(),
    fail: () => controller.error(new TypeError('The connection was lost')),
  };
}

export interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T | PromiseLike<T>): void;
  reject(reason?: unknown): void;
}

/**
 * A promise to settle from the test, for asserting pending states:
 *
 * ```ts
 * const pools = deferred<Response>();
 * const backend = createFakeBackend({ 'GET /pools': () => pools.promise });
 * // ... assert the loading state, then
 * pools.resolve(json([]));
 * ```
 */
export function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

interface CompiledRoute {
  readonly key: string;
  readonly method: string;
  readonly segments: readonly string[];
  readonly handler: FakeRouteHandler;
}

function compile(routes: FakeRoutes): CompiledRoute[] {
  return Object.entries(routes).flatMap(([key, handler]) => {
    if (handler === undefined) return [];
    const match = /^([A-Z]+) (\/\S*)$/.exec(key);
    if (!match || !METHODS.includes(match[1]!)) {
      throw new Error(
        `createFakeBackend: "${key}" is not a route. Write a method and a path relative to the ` +
          `addon's API root, e.g. 'GET /pools' or 'DELETE /pools/:id'.`,
      );
    }
    if (typeof handler !== 'function') {
      throw new Error(
        `createFakeBackend: the route "${key}" needs a function, e.g. () => json(data).`,
      );
    }
    return [{ key, method: match[1]!, segments: split(match[2]!), handler }];
  });
}

function split(path: string): string[] {
  return path.split('/').slice(1);
}

function matchRoute(route: CompiledRoute, method: string, segments: readonly string[]) {
  if (route.method !== method || route.segments.length !== segments.length) return undefined;
  const params: Record<string, string> = {};
  for (const [index, pattern] of route.segments.entries()) {
    const actual = segments[index]!;
    if (pattern.startsWith(':') && pattern.length > 1) {
      if (actual === '') return undefined;
      params[pattern.slice(1)] = safeDecode(actual);
    } else if (pattern !== actual) {
      return undefined;
    }
  }
  return params;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

// The shell proxies /addon-assets/<name>/api/* to the addon's backend; routes see the rest.
const API_ROOT = /^\/addon-assets\/[^/]+\/api(?=\/|$)/;

async function readBody(request: Request): Promise<unknown> {
  if (request.body === null) return undefined;
  const text = await request.text();
  if (text === '') return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function toResponse(result: unknown): Response {
  if (result instanceof Response) return result;
  if (result === undefined) return new Response(null, { status: 204 });
  return json(result);
}

function aborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    const fail = () =>
      reject(signal.reason instanceof Error ? signal.reason : new DOMException('', 'AbortError'));
    if (signal.aborted) fail();
    else signal.addEventListener('abort', fail, { once: true });
  });
}

/**
 * An in-memory backend for the addon under test, the one `useAddonClient()` and `useAddonApi()`
 * talk to. Routes are declared by method and path below the addon's API root
 * (`/addon-assets/<addon>/api`), with `:name` params:
 *
 * ```ts
 * const backend = createFakeBackend({
 *   'GET /pools': () => json([{ id: 'p-1', name: 'edge' }]),
 *   'POST /pools': ({ body }) => json({ id: 'p-2', ...(body as object) }, { status: 201 }),
 *   'DELETE /pools/:id': () => undefined,
 * });
 * renderInHost(<PoolsPage />, { backend });
 * // ...
 * expect(backend.calls).toContainEqual({ method: 'DELETE', path: '/pools/p-1' });
 * ```
 *
 * A request no route matches gets a 404 whose JSON `message` lists the declared routes, so a
 * misspelled path shows up in the error the page renders (and as a warning, see `onUnmatched`).
 */
export function createFakeBackend(
  routes: FakeRoutes = {},
  options: FakeBackendOptions = {},
): FakeBackend {
  const { onUnmatched = 'warn' } = options;
  const base = compile(routes);
  let overrides: CompiledRoute[] = [];
  const calls: FakeCall[] = [];

  const declared = () => {
    const keys = [...new Set([...overrides, ...base].map((route) => route.key))];
    return keys.length > 0 ? keys.join(', ') : 'none';
  };

  const notFound = (message: string) => {
    if (onUnmatched === 'warn') console.warn(`[createFakeBackend] ${message}`);
    return json({ message }, { status: 404 });
  };

  const handle = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const root = API_ROOT.exec(url.pathname);
    const path = root ? url.pathname.slice(root[0].length) || '/' : url.pathname;
    const body = await readBody(request);
    calls.push({ method, path: `${path}${url.search}`, ...(body === undefined ? {} : { body }) });

    if (!root) {
      return notFound(
        `${method} ${url.pathname} is not below an addon's API root (/addon-assets/<addon>/api).`,
      );
    }
    const segments = split(path);
    for (const route of [...overrides, ...base]) {
      const params = matchRoute(route, method, segments);
      if (params === undefined) continue;
      const result: unknown = await route.handler({
        method: method as FakeMethod,
        path,
        params,
        query: url.searchParams,
        body,
        headers: request.headers,
        request,
      });
      return toResponse(result);
    }
    return notFound(`No fake route for ${method} ${path}. Declared routes: ${declared()}.`);
  };

  return {
    fetch: (request) => Promise.race([handle(request), aborted(request.signal)]),
    calls,
    use(next) {
      overrides = [...compile(next), ...overrides];
    },
    reset() {
      overrides = [];
      calls.length = 0;
    },
  };
}
