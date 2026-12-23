# Testing an addon

This page covers testing the pages and components of an addon without the dashboard, the
system-manager or your own backend. A test renders your component inside a stand-in for the shell.
The stand-in answers every request from a list you write, and you assert on what the user would
see: text on the screen, the requests that were sent and the toasts that were shown.

The exact options and return values of every helper are in the
[reference](reference.md#testing). This page is about using them well. For the structure of
a page see [How a page is built](design.md), and for forms [Forms and settings](forms.md). The
`create-addon` template ships working tests: `src/index.test.tsx` opens the pages of the whole addon,
`src/pages/SettingsPage.test.tsx` tests a form against a fake backend.

## What you need

Your test files import from `@oakestra/dashboard-sdk/testing`. That entry is for tests only: lint
rejects it anywhere else, and it is not shared with the dashboard at runtime. It needs these
development dependencies, which `pnpm create:addon` already adds:

- `vitest` and `jsdom`,
- `@testing-library/react` and its peer `@testing-library/dom`,
- `@testing-library/jest-dom`, for matchers such as `toBeInTheDocument()`,
- `@testing-library/user-event`, to type and click like a person.

You do not write a `vitest.config.ts`. `oakestraAddon()` in your `vite.config.ts` gives Vitest the
defaults an addon needs, and Vitest reads that file when there is no config of its own:

- `environment: 'jsdom'`, so components render into a document,
- `css: false`, because tests do not need styles,
- `testTimeout: 30000`, because the first test of a file also waits for its modules,
- `setupFiles: ['@oakestra/dashboard-sdk/testing/setup']`, which registers the jest-dom matchers,
  unmounts rendered components after every test, gives `findBy...` and `waitFor` 10 seconds and fills
  the gaps of jsdom that the dashboard's
  components fall into (`matchMedia`, `ResizeObserver`, `IntersectionObserver`, scrolling and
  pointer capture for menus and selects, and a canvas that reports "no WebGL" so maps render their
  fallback).

Anything you set yourself in `vite.config.ts` under `test` wins over these defaults. If you list
your own `setupFiles`, add `@oakestra/dashboard-sdk/testing/setup` to the list, or you lose the
matchers and the cleanup. The plugin also has Vitest process `@oakestra/ui` and the SDK
(`test.server.deps.inline`) and resolve `@oakestra/ui` from the addon (`resolve.dedupe`). A setup
without `oakestraAddon()` needs both settings, or links and `leaveGuard` do not work in tests. To change the 10 seconds, call `configure({ asyncUtilTimeout })` of
`@testing-library/react`.

Run the tests with `pnpm --filter @oakestra/addon-<name> test`, or `pnpm test` for the whole
repository.

## Test the whole addon

Start with one file, `src/index.test.tsx`. It imports your definition and catches the mistakes that
otherwise only show in a running dashboard. This one belongs to the addon of the
[tutorial](README.md#tutorial-build-your-first-addon-ui):

```tsx
// src/index.test.tsx
import type { Cluster } from '@oakestra/dashboard-sdk';
import { checkAddon, renderAddon } from '@oakestra/dashboard-sdk/testing';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';

import addon from './index';

const clusters = [{ _id: 'c-1', cluster_name: 'berlin' }] as Cluster[];
const api = { clusters: { list: () => Promise.resolve(clusters) } };

it('has a valid definition', () => checkAddon(addon));

it('leads from the list to a cluster', async () => {
  const user = userEvent.setup();
  renderAddon(addon, { api });
  await user.click(await screen.findByRole('link', { name: 'berlin' }));

  expect(await screen.findByRole('heading', { name: 'berlin' })).toBeVisible();
  const crumbs = within(screen.getByRole('navigation', { name: 'breadcrumb' }));
  expect(crumbs.getByText('Cluster')).toBeVisible();
});

it('keeps the settings to admins', () => {
  renderAddon(addon, { route: 'settings', user: { username: 'alice', roles: [] } });
  expect(screen.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});
```

`checkAddon(addon)` throws one error that lists everything it finds:

- what makes the dashboard reject the addon: a missing component, a duplicate id, an absolute path,
- fields and values it would ignore: `role` instead of `roles`, an unknown nav group or widget size,
- nav, command, menu and settings paths that match none of your routes, or a route without a
  `Component`. An addon with a catch-all route (`path: '*'`) gets no link check.

`renderAddon(addon, options)` mounts all your routes at the addon's base path, with their `roles`,
breadcrumbs and working links between them:

- `route` is relative to the addon (`settings`, `pools/7?tab=logs`) and defaults to the index route.
  With a leading `/` it is a URL of the dashboard.
- A page the user may not open is a heading "Access denied", an address without a route a heading
  "Page not found". A link that leaves the addon ends at the text "Outside the addon: <path>".
- Your own contributions are always there, for the slots your pages host. The `contributions` option
  adds those of another addon, called `other-addon`.

It takes the other options of `renderInHost`, described below, and returns the same result. Use
`renderInHost` for one page or component on its own.

## Test one component

This is a page that lists the pools of an imaginary addon and deletes one. It talks to the
addon's own backend through `useAddonClient()` and `useAddonMutation()`:

```tsx
// src/pages/PoolsPage.tsx
import { useAddonClient, useAddonMutation, useAddonQueryKey } from '@oakestra/dashboard-sdk';
import { Button, EmptyState, Page, QueryState } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

const poolsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

export function PoolsPage() {
  const client = useAddonClient();
  const poolsKey = useAddonQueryKey()('pools');
  const pools = useQuery({
    queryKey: poolsKey,
    queryFn: ({ signal }) => client.get('/pools', { signal, schema: poolsSchema }),
  });
  const remove = useAddonMutation({
    mutationFn: (id: string, client) => client.delete(['pools', id]),
    errorMessage: 'Could not delete the pool',
    success: 'Pool deleted',
    invalidate: [poolsKey],
  });

  return (
    <Page title="Pools">
      <QueryState query={pools} skeleton="list" errorTitle="Could not load the pools">
        {(list) =>
          list.length === 0 ? (
            <EmptyState title="No pools yet" />
          ) : (
            <ul>
              {list.map((pool) => (
                <li key={pool.id}>
                  {pool.name}{' '}
                  <Button size="sm" variant="outline" onClick={() => remove.mutate(pool.id)}>
                    Delete {pool.name}
                  </Button>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </Page>
  );
}
```

And its first test:

```tsx
// src/pages/PoolsPage.test.tsx
import { createFakeBackend, deferred, json, renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { PoolsPage } from './PoolsPage';

const pools = [
  { id: 'p-1', name: 'edge' },
  { id: 'p-2', name: 'cloud' },
];

describe('PoolsPage', () => {
  it('lists the pools', async () => {
    const backend = createFakeBackend({ 'GET /pools': () => json(pools) });
    renderInHost(<PoolsPage />, { backend });

    expect(await screen.findByText('edge')).toBeInTheDocument();
    expect(screen.getByText('cloud')).toBeInTheDocument();
  });
});
```

Three things to notice:

- `renderInHost(ui, options)` renders `ui` with everything the shell gives an addon: the router,
  a query client, the signed-in user, the addon's identity and the toast recorder. The addon is
  called `test-addon` and lives at `/addons/test-addon`. Do not rely on that name in your code, an addon
  can be installed under any; `addon: { addonId }` sets another one. The components of `@oakestra/ui`
  need no provider around them: `PageLink` and `TabNavLink` go through the test's router, and a
  `Tooltip` opens as in the dashboard.
- `createFakeBackend(routes)` is your addon's backend. Each key is an HTTP method and a path
  below the addon's API root, such as `'GET /pools'` or `'DELETE /pools/:id'`, and each value is a
  function that answers. `json(data, init?)` builds a JSON response.
- The test is `async` and uses `findBy...` queries, because the data arrives after the first
  render. `await screen.findByText(...)` waits for it.

## The fake backend

The handler of a route receives `{ method, path, params, query, body, headers, request }`. The
`body` is the parsed JSON. It can return a `Response` (built with `json()`), any other value (sent
as JSON with status 200), or nothing (an empty 204 answer). It may be `async`.

A request that no route matches gets a 404 whose message lists the routes you declared, and the
same text is logged as a warning. That turns a misspelled path into a visible failure instead of a
page that quietly shows nothing. If a test sends such requests on purpose, create the backend with
`createFakeBackend(routes, { onUnmatched: 'silent' })`.

### Waiting, failing and recording

`deferred()` gives you a promise you settle yourself. Return its promise from a route to keep a
request pending while you check the loading state:

```tsx
it('shows a placeholder while the pools load', async () => {
  const answer = deferred<Response>();
  const backend = createFakeBackend({ 'GET /pools': () => answer.promise });
  renderInHost(<PoolsPage />, { backend });

  expect(screen.getByRole('status')).toHaveTextContent('Loading');

  answer.resolve(json(pools));
  expect(await screen.findByText('edge')).toBeInTheDocument();
});
```

To test a failure, answer with an error status. The page should say what failed, in the words of
[Errors](wording.md#errors):

```tsx
it('says what failed and offers a retry', async () => {
  const backend = createFakeBackend({
    'GET /pools': () => json({ message: 'Database is down' }, { status: 503 }),
  });
  renderInHost(<PoolsPage />, { backend });

  expect(await screen.findByText('Could not load the pools')).toBeInTheDocument();
  expect(screen.getByText('Database is down')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
});
```

`backend.calls` lists every request that reached the backend, oldest first, as
`{ method, path, body? }`. The path includes the query string. Assert on it to prove that an action
sent the right request:

```tsx
it('deletes a pool, refreshes the list and toasts once', async () => {
  const user = userEvent.setup();
  let remaining = pools;
  const backend = createFakeBackend({
    'GET /pools': () => json(remaining),
    'DELETE /pools/:id': ({ params }) => {
      remaining = remaining.filter((pool) => pool.id !== params.id);
    },
  });
  const { notify } = renderInHost(<PoolsPage />, { backend });

  await user.click(await screen.findByRole('button', { name: 'Delete edge' }));

  await waitFor(() => expect(screen.queryByText('edge')).not.toBeInTheDocument());
  expect(backend.calls).toContainEqual({ method: 'DELETE', path: '/pools/p-1' });
  expect(notify.calls).toEqual([{ level: 'success', message: 'Pool deleted' }]);
});
```

`backend.use(routes)` replaces routes for the rest of the test, which is the easy way to make one
endpoint fail after the page has loaded. Routes you do not mention keep working.
`backend.reset()` drops the replacements and the recorded calls.

### Event streams

`eventStream()` stands in for a server-sent event stream. Return its `response` from a route, then
send events from the test. `RunPage` is a page that follows a run with `useAddonEvents()`:

```tsx
import { act } from '@testing-library/react';
import { createFakeBackend, eventStream, renderInHost } from '@oakestra/dashboard-sdk/testing';

it('shows the state of the run as it changes', async () => {
  const events = eventStream();
  const backend = createFakeBackend({ 'GET /runs/:id/events': () => events.response });
  renderInHost(<RunPage />, { backend });

  act(() => events.send({ state: 'done' }, { id: '7' }));
  expect(await screen.findByText('Done')).toBeVisible();
});
```

`send(data, { event, id })` sends one event, `close()` ends the stream and `fail()` breaks the
connection. One stream serves one connection: for a test of the reconnect, return a new one from the
second call of the route.

## Toasts: `notify.calls`

`renderInHost` returns `notify`, a recorder that notes every toast the component asks for as
`{ level, message, options? }`. It is independent of the test runner, so a plain `toEqual` is
enough.

The query client in the test host applies the same toast rules as the shell. That makes `notify`
a faithful picture of what a user would see:

- A failed mutation toasts once, with its `errorMessage` as the title and the error's message as
  the description. It toasts nothing when it has `errorMessage: false` or `meta: { silent: true }`,
  because the component shows the error itself, as forms do.
- A failed query toasts only when a refetch fails while data is on screen. A query that never had
  data shows its error inline and toasts nothing.
- A query with `meta: { silent: true }` stays quiet only if every component on the page that uses it
  says so.
- A session error never toasts.

This is how double toasts show up. A component that has `errorMessage: 'Could not delete the
pool'` and also calls `notify.error` in `onError` produces two entries in `notify.calls`, exactly
as it would show two toasts in the dashboard. Assert on the whole list, not on one entry, and the
test finds it:

```tsx
it('toasts a failed delete exactly once', async () => {
  const user = userEvent.setup();
  const backend = createFakeBackend({ 'GET /pools': () => json(pools) });
  const { notify } = renderInHost(<PoolsPage />, { backend });
  const button = await screen.findByRole('button', { name: 'Delete edge' });

  // Replaces the route for the rest of the test; the list route keeps working.
  backend.use({ 'DELETE /pools/:id': () => json({ message: 'Pool is in use' }, { status: 409 }) });
  await user.click(button);

  await waitFor(() => expect(notify.calls).toHaveLength(1));
  expect(notify.calls[0]).toMatchObject({
    level: 'error',
    message: 'Could not delete the pool',
    options: { description: 'Pool is in use' },
  });
});
```

For a form that shows its own errors, assert the opposite: `expect(notify.calls).toEqual([])`, as
the settings test of the template does. `notify.clear()` empties the list between steps of one
test.

A toast with a button carries it in `options.action`. The recorder shows nothing on the screen, so
run the action itself and check where it leads:

```tsx
await waitFor(() => expect(notify.calls).toHaveLength(1));
act(() => notify.calls[0]?.options?.action?.onClick());
expect(await screen.findByRole('heading', { name: 'Run 7' })).toBeVisible();
```

## Unsaved changes: `leaveGuard`

The dashboard asks before a user leaves a page with unsaved changes. The test host does not ask, so
links keep working, but `renderInHost` and `renderAddon` return `leaveGuard`, whose `active` says
whether the dashboard would:

```tsx
it('asks before unsaved settings are lost', async () => {
  const user = userEvent.setup();
  const { leaveGuard } = renderAddon(addon, { route: 'settings', backend });
  await user.type(await screen.findByLabelText('Name'), 'edge');
  expect(leaveGuard.active).toBe(true);

  await user.click(screen.getByRole('button', { name: 'Discard' }));
  expect(leaveGuard.active).toBe(false);
});
```

## Who is signed in, and where

- `user: { username: 'alice', roles: ['Admin'] }` sets the signed-in user. `user: null` renders
  logged out. Without the option the user is `test-user` with no roles. Use roles to test what a
  page hides: `roles`, `visible` and `usePermissions()` all read this user.
- `route` is the initial URL and `path` the route pattern the component is rendered under. Give
  both to a detail page so that `useParams()` has something to return:

  ```tsx
  function Detail() {
    const { itemId } = useParams();
    return <p>Item {itemId}</p>;
  }

  it('reads route params', () => {
    renderInHost(<Detail />, {
      path: '/addons/test-addon/items/:itemId',
      route: '/addons/test-addon/items/7',
    });
    expect(screen.getByText('Item 7')).toBeInTheDocument();
  });
  ```

  Without `path` the component matches every URL and `useParams()` is empty. Both options are
  read once, so move between pages in a test with links or `useNavigate`.

- `features: ['infrastructure']` says which features the deployment has. `usePlatformPath()` gives
  each of them the path `/<id>` and `undefined` for all others, `useFeatureEnabled()` answers the
  same way. By default all are on. `links: { grafanaUrl: '...' }` is what `useHostLinks()` returns.

## The dashboard's API

For the endpoints of the Oakestra system-manager (clusters, applications, services, ...) pass `api`
with only the functions the component calls:

```tsx
renderInHost(<ClustersPage />, {
  api: { clusters: { list: async () => clusters } },
});
```

Anything you did not provide throws an error that names it (`api.clusters.listActive() was called,
but this test did not mock it`), so a page cannot quietly call more than you expected.
`createMockApi(partial)` builds the same object on its own, for code that takes an `OakestraApi`
as an argument.

## Contributions

A page that hosts extension points, with `<Slot>`, `SlotTabs`, `useContributions` or
`useContributedActions`, shows what other addons contribute. In a test nobody contributes unless
you say so, through the `contributions` option, which has the same shape as the `contributions` of
`defineAddon()`:

This is a page that hosts the tabs of the application page, with one tab of its own (see
[Tabs that addons can add to](reference.md#tabs-that-addons-can-add-to-slottabs)):

```tsx
import { SlotTabs } from '@oakestra/dashboard-sdk';
import { SourceTag, Tabs, TabsContent, TabsList, TabsTrigger } from '@oakestra/ui';

const TAB_COMPONENTS = { Tabs, TabsList, TabsTrigger, TabsContent, SourceTag };
const context = { applicationId: 'app-1' };

export function ApplicationTabs() {
  return (
    <SlotTabs
      point="application.detail.tabs"
      context={context}
      components={TAB_COMPONENTS}
      tabs={[{ id: 'services', label: 'Services', content: <p>The services</p> }]}
    />
  );
}
```

Its tests:

```tsx
import { Slot } from '@oakestra/dashboard-sdk';

it('shows a tab another addon contributes', async () => {
  const user = userEvent.setup();
  renderInHost(<ApplicationTabs />, {
    contributions: {
      'application.detail.tabs': [
        {
          id: 'extra',
          label: 'Costs',
          component: ({ applicationId }) => <p>Costs of {applicationId}</p>,
        },
      ],
    },
  });

  await user.click(screen.getByRole('tab', { name: 'Costs' }));
  expect(screen.getByText('Costs of app-1')).toBeInTheDocument();
});

it('renders the empty state of a slot nobody contributes to', () => {
  renderInHost(
    <Slot point="cluster.widgets" context={{ clusterId: 'c-1' }} empty={<p>No widgets</p>} />,
  );
  expect(screen.getByText('No widgets')).toBeInTheDocument();
});
```

The list is validated like the one in `defineAddon()`, and paths are relative there too. Roles,
`visible` and `order` are applied the way the shell applies them. The same list feeds `<Slot>`,
`SlotTabs`, `useContributions` and `useContributedActions`. To test how a page marks contributions
of runtime-loaded addons, add
`contributionSource: { remote: true, displayName: 'Costs', version: '1.0.0' }`.

To test a component you contribute yourself, render it directly with the props its slot passes,
for example `<ApplicationInsightsTab applicationId="app-1" />`.

### Crashes

The dashboard isolates a contribution that throws. In a test that would hide the bug, so by default
the error reaches the test: `render` or the event throws `"Costs" crashed while rendering: ...`, and a
crash after a late answer fails the run. The same goes for pages and crumbs in `renderAddon`.

To test the isolation itself, pass `onCrash: 'isolate'`. The place of the contribution then shows an
alert like in the dashboard, and the result lists it in `crashes` as `{ label, error }`.

## Preferences

A component that remembers something with `usePreference` reads and writes the host's preference
store. In a test that store is empty and in memory, one per `renderInHost`, so tests never see each
other's preferences. To start with a stored value, or to check what was stored, pass your own:

This component keeps a view mode:

```tsx
import { usePreference } from '@oakestra/dashboard-sdk';
import { Button } from '@oakestra/ui';

export function ViewToggle() {
  const [view, setView] = usePreference<'list' | 'grid'>('view', 'list');
  return <Button onClick={() => setView(view === 'list' ? 'grid' : 'list')}>Showing {view}</Button>;
}
```

And this is its test:

```tsx
import {
  createMemoryPreferenceStore,
  preferenceKey,
  renderInHost,
} from '@oakestra/dashboard-sdk/testing';

it('remembers a preference', async () => {
  const user = userEvent.setup();
  const preferences = createMemoryPreferenceStore();
  renderInHost(<ViewToggle />, {
    user: { username: 'alice' },
    preferences,
  });

  await user.click(screen.getByRole('button', { name: 'Showing list' }));

  expect(screen.getByRole('button', { name: 'Showing grid' })).toBeInTheDocument();
  expect(preferences.get(preferenceKey('alice', 'test-addon', 'view'))).toBe('"grid"');
});
```

Keys are made from the user, the addon and the name, and values are JSON, which is why the stored
text has quotes. `createMemoryPreferenceStore({ [key]: '"grid"' })` starts with a value.

## Commands and your own providers

`createCommandContext(options)` builds the context a command receives, so you can call the `run`
of a `command.actions` entry or the `search` of a `command.sources` entry directly, without
rendering anything. It is described, with a sample, in the
[reference](reference.md#testing).

If you must assemble the providers yourself, `createTestHost(options)` returns the context values,
`TestHostProvider` renders them (with the router, links and `leaveGuard`), and
`createTestQueryClient(notify?)` builds a query client with retries off. With `notify` it applies the shell's toast rules.

## Charts, maps and graphs

Their drawing is loaded when the first one renders. The figure of a `TimeSeriesChart`, named by its
`label`, and a summary of its numbers are there at once:

```tsx
const chart = screen.getByRole('figure', { name: 'CPU usage' });
```

Wait with `findBy...` or `waitFor` for anything inside it.

## A short checklist

- Have one `checkAddon` test per addon.
- Wait for data with `findBy...` or `waitFor`. Do not use fixed delays.
- Declare only the backend routes the page uses, and read the warning when a request is not
  matched.
- Assert on `backend.calls` for what was sent, on the screen for what was shown and on
  `notify.calls` for what was toasted, whole.
- Test the empty, loading and failed states of a page next to the happy path. They are what users
  see most often when something is wrong.
- Test every role that sees something different: render once per role and assert on the
  difference.
