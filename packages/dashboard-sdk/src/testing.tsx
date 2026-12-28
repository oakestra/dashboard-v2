/**
 * Test helpers for addon UIs: `@oakestra/dashboard-sdk/testing`.
 *
 * Test-only entry. It is not in `sharedDeps` and must never be imported by addon runtime code
 * (lint enforces that): it pulls in `@testing-library/react`, which is an optional peer
 * dependency. It deliberately imports the contexts from `./context` like the root entry does, so
 * the hooks under test see the very providers rendered here.
 */
import type { OakestraEndpoints } from '@oakestra/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions, type RenderResult } from '@testing-library/react';
import {
  createContext,
  Fragment,
  Suspense,
  useContext,
  useMemo,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  createMemoryRouter,
  Link,
  RouterProvider,
  useLocation,
  useRouteError,
  useRoutes,
  type RouteObject,
} from 'react-router';

import {
  AddonContext,
  HostContext,
  ContributionHostContext,
  SlotRendererContext,
  type ContributionHost,
  type ContributionSnapshot,
  type AddonContextValue,
  type HostContextValue,
  type HostLinks,
} from './context';
import type { AddonDefinition } from './define-addon';
import type { CommandContext, Contributions, RenderablePointId } from './extension-points';
import type { FakeBackend } from './fake-backend';
import {
  addonCrumbTrail,
  addonRouteObjects,
  assertAppPath,
  contributionLabel,
  createQueryCaches,
  ErrorBoundary,
  joinAddonPath,
  matchAddonRoutes,
  parseAddonDefinition,
  QUERY_CLIENT_DEFAULTS,
  resolveAddonContributions,
  selectContributions,
  type RegisteredContributions,
} from './host';
import { buildAddonPath } from './hooks';
import { hasAnyRole } from './permissions';
import { createMemoryPreferenceStore, type PreferenceStore } from './preferences';
import type { SlotProps, SlotSource } from './slot';
import { createLeaveGuard, TestPageChrome, type LeaveGuardRecorder } from './test-page-chrome';
import type { CurrentUser, Notify, NotifyOptions, OakestraApi } from './types';
import { SDK_VERSION } from './version';

export { checkAddon } from './check-addon';
export type { LeaveGuardRecorder } from './test-page-chrome';
// For the `preferences` option: a store that starts with values, and the key a value is kept under.
export { createMemoryPreferenceStore, preferenceKey, type PreferenceStore } from './preferences';

export {
  createFakeBackend,
  deferred,
  eventStream,
  json,
  type Deferred,
  type EventStream,
  type FakeBackend,
  type FakeBackendOptions,
  type FakeCall,
  type FakeMethod,
  type FakeRequest,
  type FakeRouteHandler,
  type FakeRouteKey,
  type FakeRoutes,
} from './fake-backend';

/** Endpoint groups of the API facade, each with only the functions a test needs. */
export type MockApiImplementation = {
  [Group in keyof OakestraEndpoints]?: Partial<OakestraEndpoints[Group]>;
} & {
  baseUrl?: string;
  fetch?: OakestraApi['fetch'];
};

export type NotifyLevel = 'success' | 'info' | 'warning' | 'error';

export interface NotifyCall {
  readonly level: NotifyLevel;
  readonly message: string;
  readonly options?: NotifyOptions;
}

/** A `Notify` that records its calls, so tests can assert on toasts with any test runner. */
export interface NotifyRecorder extends Notify {
  readonly calls: readonly NotifyCall[];
  clear(): void;
}

export function createNotifyRecorder(): NotifyRecorder {
  const calls: NotifyCall[] = [];
  const record =
    (level: NotifyLevel) =>
    (message: string, options?: NotifyOptions): void => {
      calls.push(options === undefined ? { level, message } : { level, message, options });
    };
  return {
    success: record('success'),
    info: record('info'),
    warning: record('warning'),
    error: record('error'),
    calls,
    clear: () => {
      calls.length = 0;
    },
  };
}

// `then` would make a proxy look like a promise to `await` and to React's `use`; `toJSON` is
// probed by JSON.stringify, which would otherwise throw on `JSON.stringify(api.applications)`.
function isInspection(prop: string | symbol): prop is symbol | 'then' | 'toJSON' {
  return typeof prop === 'symbol' || prop === 'then' || prop === 'toJSON';
}

/** `api.applications.list` becomes `{ applications: { list: async () => ... } }`. */
function hint(path: string): string {
  const parts = path.split('.').slice(1);
  const method = parts.pop() ?? '';
  const inner = `${method}: async () => ...`;
  return `{ ${parts.reduceRight((acc, group) => `${group}: { ${acc} }`, inner)} }`;
}

function missing(path: string): () => never {
  return () => {
    throw new Error(
      `${path}() was called, but this test did not mock it. ` +
        `Pass it to the test host, e.g. api: ${hint(path)}.`,
    );
  };
}

/**
 * Builds an `OakestraApi` from the endpoints a test provides. Calling an endpoint that was not
 * provided throws an error naming it, instead of returning `undefined` and failing somewhere
 * far from the cause.
 */
export function createMockApi(implementation: MockApiImplementation = {}): OakestraApi {
  const {
    baseUrl = 'http://localhost/api',
    fetch = missing('api.fetch'),
    ...groups
  } = implementation;
  const groupProxies = new Map<string, object>();

  const groupProxy = (group: string): object => {
    let proxy = groupProxies.get(group);
    if (!proxy) {
      const provided = (groups as Record<string, object | undefined>)[group] ?? {};
      proxy = new Proxy(provided, {
        get: (target, method, receiver) => {
          if (isInspection(method)) return undefined;
          return Reflect.has(target, method)
            ? (Reflect.get(target, method, receiver) as unknown)
            : missing(`api.${group}.${method}`);
        },
      });
      groupProxies.set(group, proxy);
    }
    return proxy;
  };

  return new Proxy({ baseUrl, fetch } as unknown as OakestraApi, {
    get: (target, prop, receiver) => {
      if (isInspection(prop)) return undefined;
      if (prop === 'baseUrl' || prop === 'fetch') return Reflect.get(target, prop, receiver);
      return groupProxy(prop);
    },
  });
}

export interface TestHostOptions {
  /** `null` renders logged out. Defaults to a user without roles. */
  user?: (Partial<CurrentUser> & { username: string }) | null;
  /** Endpoints to mock. Everything else throws when called. */
  api?: MockApiImplementation;
  /**
   * The addon the component belongs to. Defaults to the id `test-addon` at `/addons/test-addon`;
   * a test only needs to set it when it checks the id or a base path of its own.
   */
  addon?: Partial<AddonContextValue>;
  /** Initial URL of the memory router. Defaults to the addon's base path. */
  route?: string;
  /**
   * Route pattern the children are rendered under, e.g. `/addons/example/details/:itemId`, so
   * `useParams()` returns the params of `route`. Defaults to `*`, which matches any URL but yields
   * no named params.
   */
  path?: string;
  /**
   * What other addons or the shell contribute to the points the component hosts with `<Slot>`,
   * `SlotTabs` or the contribution hooks, written like in `defineAddon` and validated and resolved
   * the same way. Without it every slot renders its `empty` fallback.
   */
  contributions?: Contributions;
  /**
   * Where `contributions` claim to come from, as a `render` wrapper sees it. Pass
   * `{ remote: true, displayName, version }` to test how a page marks a runtime-loaded addon.
   */
  contributionSource?: Pick<SlotSource, 'remote' | 'displayName' | 'version'>;
  /**
   * What happens when a contribution (or a page or crumb of `renderAddon`) throws while rendering.
   * The dashboard isolates it, which in a test would hide the bug, so by default the error reaches
   * the test: `render` throws, or a later one fails the run. With `isolate` it shows an alert in
   * the contribution's place like the dashboard and is recorded in `crashes`.
   */
  onCrash?: 'throw' | 'isolate';
  /**
   * The features the deployment enables, for useFeatureEnabled() and usePlatformPath() (which
   * gives each the path `/<id>`). Defaults to all of them, like a shell without a preset.
   */
  features?: readonly string[];
  /** What useHostLinks() returns. Defaults to no links. */
  links?: HostLinks;
  /**
   * The store behind usePreference(). Defaults to an empty in-memory one per host, so tests never
   * see each other's preferences; pass `createMemoryPreferenceStore({...})` to start with some.
   */
  preferences?: PreferenceStore;
  /**
   * The addon's own backend, behind useAddonClient() and useAddonApi(): usually
   * `createFakeBackend({ 'GET /pools': () => json([...]) })`. A plain function stands in for the
   * shell's host function itself and receives the final `Request` (absolute URL on the test
   * origin). Without it every request rejects with a hint, like an unmocked API endpoint.
   */
  backend?: FakeBackend | ((request: Request) => Promise<Response>);
}

/** Who contributed something, with the addon context its components render in. */
export type TestSource = SlotSource & { readonly addon: AddonContextValue };

/** A contribution, page or crumb that threw with `onCrash: 'isolate'`. */
export interface TestCrash {
  /** Its title or label. */
  readonly label: string;
  readonly error: Error;
}

export interface TestHost {
  readonly host: HostContextValue;
  readonly addon: AddonContextValue;
  readonly user: CurrentUser | null;
  readonly api: OakestraApi;
  readonly notify: NotifyRecorder;
  readonly route: string;
  readonly path: string;
  /** The contributions of each source, with their paths resolved. */
  readonly sources: Readonly<Record<string, RegisteredContributions<TestSource>>>;
  readonly onCrash: 'throw' | 'isolate';
  readonly crashes: TestCrash[];
  /** Whether leaving the page would ask about unsaved changes. */
  readonly leaveGuard: LeaveGuardRecorder;
}

function registerSource(
  { basePath, addonId }: AddonContextValue,
  source: TestSource,
  contributions: Contributions,
  sequence: number,
): RegisteredContributions<TestSource> {
  // Validated like a loaded addon, or a test would pass with contributions the dashboard rejects.
  const definition = parseAddonDefinition({ contributions }, addonId);
  return { source, contributions: resolveAddonContributions(definition, basePath), sequence };
}

/** The context values `TestHostProvider` provides, for tests that assemble their own providers. */
export function createTestHost(options: TestHostOptions = {}): TestHost {
  const user: CurrentUser | null =
    options.user === null
      ? null
      : { roles: [], organization: null, ...(options.user ?? { username: 'test-user' }) };
  const addonId = options.addon?.addonId ?? 'test-addon';
  const addon: AddonContextValue = {
    addonId,
    version: '0.0.0',
    basePath: `/addons/${addonId}`,
    ...options.addon,
  };
  const api = createMockApi(options.api);
  const notify = createNotifyRecorder();
  const isFeatureEnabled = (id: string) => options.features?.includes(id) ?? true;
  return {
    host: {
      sdkVersion: SDK_VERSION,
      user,
      api,
      addonBackendFetch: backendFetch(options.backend),
      notify,
      isFeatureEnabled,
      featurePath: (id) => {
        if (!isFeatureEnabled(id)) return undefined;
        return id === addon.addonId ? addon.basePath : `/${id}`;
      },
      links: options.links ?? {},
      preferences: options.preferences ?? createMemoryPreferenceStore(),
    },
    addon,
    user,
    api,
    notify,
    route: options.route ?? addon.basePath,
    path: options.path ?? '*',
    sources: options.contributions
      ? { given: registerSource(addon, testSource(addon, options), options.contributions, 0) }
      : {},
    onCrash: options.onCrash ?? 'throw',
    crashes: [],
    leaveGuard: createLeaveGuard(),
  };
}

function testSource(
  addon: AddonContextValue,
  { contributionSource }: Pick<TestHostOptions, 'contributionSource'>,
): TestSource {
  return { kind: 'addon', id: addon.addonId, label: addon.addonId, ...contributionSource, addon };
}

function backendFetch(
  backend: TestHostOptions['backend'],
): (request: Request) => Promise<Response> {
  if (typeof backend === 'function') return backend;
  if (backend) return backend.fetch;
  return (request) => {
    const path = new URL(request.url).pathname.replace(/^\/addon-assets\/[^/]+\/api/, '');
    // Not missing(): its hint is shaped for api endpoints and would read `api: { : ... }`.
    return Promise.reject(
      new Error(
        `The addon backend got ${request.method} ${path}, but this test has none. Pass ` +
          `backend: createFakeBackend({ '${request.method} ${path}': () => json(...) }) to the test host.`,
      ),
    );
  };
}

export interface TestHostProviderProps {
  testHost: TestHost;
  /**
   * Defaults to a fresh client with retries off and the shell's toast policy reporting to
   * `testHost.notify`.
   */
  queryClient?: QueryClient;
  children: ReactNode;
}

/**
 * A `QueryClient` with retries off, so a failing query surfaces at once. With `notify` it toasts
 * failures exactly like the shell's client (`createQueryCaches`): a failed mutation once unless
 * `meta.silent`, a failed refetch while data is shown. A component that toasts in `onError` as
 * well then shows two calls in `notify.calls`, as it would show two toasts in the shell.
 */
export function createTestQueryClient(notify?: Notify): QueryClient {
  return new QueryClient({
    ...(notify ? createQueryCaches(notify) : {}),
    defaultOptions: {
      queries: { ...QUERY_CLIENT_DEFAULTS.queries, retry: false },
      mutations: { ...QUERY_CLIENT_DEFAULTS.mutations, retry: false },
    },
  });
}

// The router is created once, so the current children travel through context: the route element
// reads them from here and a rerender with new children still reaches the page.
const TestChildrenContext = createContext<ReactNode>(null);

function TestChildren() {
  return <>{useContext(TestChildrenContext)}</>;
}

interface TestBoundaryProps {
  testHost: TestHost;
  source: TestSource;
  label: string;
  /** A change clears the error, like in the shell. */
  resetKey: unknown;
  /** Shown while the content suspends. */
  loading?: ReactNode;
  /** Replaces the alert of an isolated crash. */
  fallback?: ReactNode;
  children: ReactNode;
}

/** The shell's isolation of one contribution, except that a crash reaches the test by default. */
function TestBoundary({
  testHost,
  source,
  label,
  resetKey,
  loading = null,
  fallback,
  children,
}: TestBoundaryProps) {
  return (
    <AddonContext.Provider value={source.addon}>
      <ErrorBoundary
        resetKey={resetKey}
        onError={(error) => testHost.crashes.push({ label, error })}
        fallback={(error, reset) => {
          if (testHost.onCrash === 'throw') {
            throw new Error(`"${label}" crashed while rendering: ${error.message}`, {
              cause: error,
            });
          }
          return (
            fallback ?? (
              <div role="alert">
                <p>
                  {label} from {source.displayName ?? source.id} failed to render.
                </p>
                <button type="button" aria-label={`Try again: ${label}`} onClick={reset}>
                  Try again
                </button>
                <code>{error.message}</code>
              </div>
            )
          );
        }}
      >
        <Suspense fallback={loading}>{children}</Suspense>
      </ErrorBoundary>
    </AddonContext.Provider>
  );
}

function TestContribution({
  testHost,
  source,
  item,
  context,
}: {
  testHost: TestHost;
  source: TestSource;
  item: object;
  context: object;
}) {
  // Every renderable point has a `component` taking that point's context.
  const { component: Contribution } = item as { component: ComponentType<object> };
  return (
    <TestBoundary
      testHost={testHost}
      source={source}
      label={contributionLabel(item)}
      resetKey={JSON.stringify(context)}
    >
      <Contribution {...context} />
    </TestBoundary>
  );
}

type AnyRender = (item: object, content: ReactNode, source: SlotSource) => ReactNode;

/** A stand-in for the shell's slot renderer, on the same selection of contributions. */
function createTestSlotRenderer(testHost: TestHost): ComponentType<SlotProps<RenderablePointId>> {
  return function TestSlot({ point, context, render, empty = null, wrap }) {
    const ctx: object = context ?? {};
    const contributions = selectContributions(testHost.sources, point, testHost.user, ctx);
    if (contributions.length === 0) return <>{empty}</>;
    const rendered = contributions.map(({ item, source }) => {
      const content = (
        <TestContribution testHost={testHost} source={source} item={item} context={ctx} />
      );
      return (
        <Fragment key={`${source.id}:${item.id}`}>
          {render ? (render as AnyRender)(item, content, source) : content}
        </Fragment>
      );
    });
    return <>{wrap ? wrap(rendered) : rendered}</>;
  };
}

/**
 * The same contributions as the slot renderer serves, for `useContributions`, `SlotTabs` and the
 * detail action hooks. Nothing loads later in a test, so the snapshot never changes.
 */
function createTestContributionHost(testHost: TestHost): ContributionHost {
  const snapshot: ContributionSnapshot = {
    loading: false,
    select: (point, user, context) =>
      selectContributions(testHost.sources, point, user, context).map(({ item, source }) => ({
        item,
        source,
        key: `${source.id}:${item.id}`,
        addon: source.addon,
      })),
  };
  return {
    subscribe: () => () => undefined,
    getSnapshot: () => snapshot,
    Contribution: ({ entry, context }) => (
      <TestContribution
        testHost={testHost}
        // The entries come from the snapshot above.
        source={entry.source as TestSource}
        item={entry.item}
        context={context}
      />
    ),
  };
}

/**
 * Without it react-router catches every render error and shows its own error page, and a test only
 * notices when it looks for text that is missing.
 */
function RethrowRouteError(): never {
  throw useRouteError();
}

export function TestHostProvider({ testHost, queryClient, children }: TestHostProviderProps) {
  // Created lazily and kept for the provider's lifetime; a new client per render would drop the cache.
  const [fallbackClient] = useState(() => createTestQueryClient(testHost.notify));
  // A data router (like the shell's) so useMatches, useNavigation, useBlocker and useFetcher work.
  // Route and path are read on the first render only; a new router per render would reset the URL.
  const [router] = useState(() =>
    createMemoryRouter(
      [{ path: testHost.path, element: <TestChildren />, errorElement: <RethrowRouteError /> }],
      { initialEntries: [testHost.route] },
    ),
  );
  const slotRenderer = useMemo(() => createTestSlotRenderer(testHost), [testHost]);
  const contributionHost = useMemo(() => createTestContributionHost(testHost), [testHost]);
  return (
    <QueryClientProvider client={queryClient ?? fallbackClient}>
      <HostContext.Provider value={testHost.host}>
        <AddonContext.Provider value={testHost.addon}>
          <SlotRendererContext.Provider value={slotRenderer}>
            <ContributionHostContext.Provider value={contributionHost}>
              <TestChildrenContext.Provider value={children}>
                <TestPageChrome leaveGuard={testHost.leaveGuard}>
                  <RouterProvider router={router} />
                </TestPageChrome>
              </TestChildrenContext.Provider>
            </ContributionHostContext.Provider>
          </SlotRendererContext.Provider>
        </AddonContext.Provider>
      </HostContext.Provider>
    </QueryClientProvider>
  );
}

export interface CommandContextOptions extends Pick<TestHostOptions, 'api' | 'addon' | 'features'> {
  /** Defaults to a user without roles. There is no logged-out case: the palette needs a login. */
  user?: Partial<CurrentUser> & { username: string };
  /** Defaults to a fresh client with retries off and the shell's toast policy. */
  queryClient?: QueryClient;
}

/** A `CommandContext` that records what the command did, with any test runner. */
export interface TestCommandContext extends CommandContext {
  readonly notify: NotifyRecorder;
  /** Every path passed to `navigate`, oldest first. */
  readonly navigations: readonly string[];
}

/**
 * What the shell passes to the `run` of a command and the `search` of a source, for calling them
 * directly in a test:
 *
 * ```ts
 * const ctx = createCommandContext({ api: { clusters: { list: async () => clusters } } });
 * const results = await source.search('edge', ctx, new AbortController().signal);
 * ```
 *
 * `navigate` rejects anything but a page of the dashboard, like the shell does.
 */
export function createCommandContext(options: CommandContextOptions = {}): TestCommandContext {
  const testHost = createTestHost(options);
  const { addonId, basePath } = testHost.addon;
  const navigations: string[] = [];
  return {
    api: testHost.api,
    notify: testHost.notify,
    // createTestHost only returns null for an explicit `user: null`, which the options rule out.
    user: testHost.user as CurrentUser,
    queryClient: options.queryClient ?? createTestQueryClient(testHost.notify),
    isFeatureEnabled: testHost.host.isFeatureEnabled,
    addon: {
      addonId,
      basePath,
      path: (...segments) => buildAddonPath(basePath, ...segments),
    },
    navigations,
    navigate: (path) => {
      assertAppPath(path);
      navigations.push(path);
    },
  };
}

export interface RenderInHostOptions extends TestHostOptions {
  queryClient?: QueryClient;
  renderOptions?: Omit<RenderOptions, 'wrapper'>;
}

export type RenderInHostResult = RenderResult &
  Pick<TestHost, 'user' | 'api' | 'notify' | 'host' | 'addon'> & {
    queryClient: QueryClient;
    /** What crashed with `onCrash: 'isolate'`, oldest first. */
    crashes: readonly TestCrash[];
    /**
     * `active` while a form on the page has unsaved changes (or an `UnsavedChangesGuard` is on),
     * when the dashboard would ask before leaving. The test host does not ask: links still work.
     */
    leaveGuard: { readonly active: boolean };
  };

/**
 * Renders `ui` inside everything the shell provides to an addon contribution. Its query client
 * applies the shell's toast policy and reports to the returned `notify`.
 */
export function renderInHost(
  ui: ReactElement,
  { queryClient, renderOptions, ...hostOptions }: RenderInHostOptions = {},
): RenderInHostResult {
  return renderInTestHost(ui, createTestHost(hostOptions), { queryClient, renderOptions });
}

function renderInTestHost(
  ui: ReactElement,
  testHost: TestHost,
  { queryClient: ownClient, renderOptions }: RenderInHostOptions,
): RenderInHostResult {
  const queryClient = ownClient ?? createTestQueryClient(testHost.notify);
  const result = render(ui, {
    ...renderOptions,
    wrapper: ({ children }) => (
      <TestHostProvider testHost={testHost} queryClient={queryClient}>
        {children}
      </TestHostProvider>
    ),
  });
  return {
    ...result,
    queryClient,
    host: testHost.host,
    addon: testHost.addon,
    user: testHost.user,
    api: testHost.api,
    notify: testHost.notify,
    crashes: testHost.crashes,
    leaveGuard: testHost.leaveGuard,
  };
}

export interface RenderAddonOptions extends Omit<RenderInHostOptions, 'path'> {
  /**
   * The page to open, relative to the addon like the paths in its definition: `settings`,
   * `pools/7?tab=logs`. With a leading `/` it is a URL of the dashboard. Defaults to the addon's
   * index route.
   */
  route?: string;
  /**
   * What other addons contribute to the points the addon hosts, next to the addon's own
   * contributions, which are always there.
   */
  contributions?: Contributions;
}

const OTHER_ADDON: AddonContextValue = {
  addonId: 'other-addon',
  version: '0.0.0',
  basePath: '/addons/other-addon',
};

/**
 * Renders a whole addon the way the dashboard does: the definition is validated (an invalid one
 * throws), all its routes are mounted at the base path with their `roles`, and the breadcrumbs
 * stand above the page as a `navigation` named "breadcrumb". Links between pages work.
 *
 * ```tsx
 * renderAddon(addon, { route: 'settings', user: { username: 'alice', roles: ['Admin'] }, backend });
 * expect(await screen.findByRole('heading', { name: 'Settings' })).toBeVisible();
 * ```
 *
 * A page the user lacks the roles for is a heading "Access denied", an address without a route one
 * "Page not found", as in the dashboard. A URL outside the addon shows the text "Outside the
 * addon: <path>", so a test can follow a link that leaves it.
 */
export function renderAddon(
  addon: AddonDefinition,
  options: RenderAddonOptions = {},
): RenderInHostResult {
  const { queryClient, renderOptions, contributions, route = '', ...hostOptions } = options;
  const base = createTestHost(hostOptions);
  const { addonId, basePath, version } = base.addon;
  const definition = parseAddonDefinition(addon, addonId);
  const own: TestSource = {
    kind: 'addon',
    id: addonId,
    label: addonId,
    remote: true,
    displayName: definition.label ?? addonId,
    version,
    addon: base.addon,
  };
  const testHost: TestHost = {
    ...base,
    route: route.startsWith('/') ? route : joinAddonPath(basePath, route),
    sources: {
      own: registerSource(base.addon, own, definition.contributions ?? {}, 0),
      ...(contributions && {
        other: registerSource(OTHER_ADDON, testSource(OTHER_ADDON, options), contributions, 1),
      }),
    },
  };
  return renderInTestHost(
    <TestAddon testHost={testHost} source={own} definition={definition} />,
    testHost,
    { queryClient, renderOptions },
  );
}

function TestAddon({
  testHost,
  source,
  definition,
}: {
  testHost: TestHost;
  source: TestSource;
  definition: AddonDefinition;
}) {
  const { basePath } = testHost.addon;
  const { user } = testHost;
  const routes = useMemo(
    () =>
      addonRouteObjects(definition.routes ?? [], (roles, content) =>
        hasAnyRole(user, roles) ? (
          content
        ) : (
          <>
            <h1>Access denied</h1>
            <p>You do not have permission to view this page.</p>
          </>
        ),
      ),
    [definition, user],
  );
  return useRoutes([
    {
      path: `${basePath}/*`,
      element: (
        <>
          <TestCrumbs testHost={testHost} source={source} routes={routes} />
          <TestPages testHost={testHost} source={source} routes={routes} />
        </>
      ),
    },
    { path: '*', element: <OutsideAddon /> },
  ]);
}

interface TestAddonPartProps {
  testHost: TestHost;
  source: TestSource;
  routes: RouteObject[];
}

function TestCrumbs({ testHost, source, routes }: TestAddonPartProps) {
  const { pathname } = useLocation();
  const { basePath } = testHost.addon;
  const trail = addonCrumbTrail(
    matchAddonRoutes(routes, basePath, pathname),
    basePath,
    testHost.user,
  );
  const crumbs: { key: string; to: string; label: ReactNode }[] = [
    { key: 'addon', to: basePath, label: source.displayName },
    ...trail.map(({ index, crumb: Crumb, params, to, fallback }) => ({
      key: `${index}:${to}`,
      to,
      label:
        typeof Crumb === 'string' ? (
          Crumb
        ) : (
          <TestBoundary
            testHost={testHost}
            source={source}
            label={`Breadcrumb of ${to}`}
            resetKey={to}
            loading={fallback}
            fallback={fallback}
          >
            <Crumb params={params} />
          </TestBoundary>
        ),
    })),
  ];
  return (
    <nav aria-label="breadcrumb">
      <ol>
        {crumbs.map(({ key, to, label }, index) => (
          <li key={key}>
            {index === crumbs.length - 1 ? (
              <span aria-current="page">{label}</span>
            ) : (
              <Link to={to}>{label}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function TestPages({ testHost, source, routes }: TestAddonPartProps) {
  const { pathname, search } = useLocation();
  const element = useRoutes([
    ...routes,
    {
      path: '*',
      element: (
        <>
          <h1>Page not found</h1>
          <p>{source.displayName} has no page at this address.</p>
        </>
      ),
    },
  ]);
  return (
    <TestBoundary
      testHost={testHost}
      source={source}
      label="Page"
      resetKey={`${pathname}${search}`}
      loading={<div data-testid="addon-loading" aria-busy="true" />}
    >
      {element}
    </TestBoundary>
  );
}

function OutsideAddon() {
  const { pathname, search, hash } = useLocation();
  return (
    <p>
      Outside the addon: {pathname}
      {search}
      {hash}
    </p>
  );
}
