# Building addon UIs

An Oakestra addon can ship its own user interface for the dashboard. This guide shows how to
build one: what an addon UI can do, how the dashboard loads it, and a step-by-step tutorial.

More pages:

- [SDK reference](reference.md): every type, extension point and hook.
- [How a page is built](design.md): the page frame, loading and error states, lists, status,
  numbers, charts and the data hooks, so your pages look like the dashboard's own.
- [Components](components.md): every export of `@oakestra/ui` by purpose, and when to use it.
- [Forms and settings](forms.md): the save model, settings pages, dialog forms, server errors and
  secrets.
- [Words](wording.md): button labels, error messages, empty states and status words.
- [Testing](testing.md): check the definition, open pages of the whole addon and test components
  against a fake backend.
- [Packaging and shipping](packaging.md): build setup, styling, the container, versions.
- [Deployment presets](presets.md): choose built-in features, rename sidebar items and ship
  addons with a deployment.
- [Troubleshooting](troubleshooting.md): symptoms, causes and fixes.

## What is an addon UI?

The dashboard is split in two parts:

- The **shell** (`apps/shell`) is the dashboard application itself: login, navigation, the
  built-in pages for applications, services and infrastructure.
- An **addon UI** is a separate JavaScript bundle that the shell downloads at runtime, while the
  dashboard is already running. It is built and deployed on its own, in its own container.

The shell loads addon UIs with **Module Federation**. Module Federation is a way to load code
from another build into a running web application. The application that loads the code is the
**host** (here: the shell). The bundle that is loaded is a **remote** (here: your addon). The
host and the remote agree on a list of **shared singletons**: libraries such as React that must
exist only once on the page. Your addon does not bundle these libraries. It uses the copy the
shell already loaded.

Your addon talks to the shell only through one package, `@oakestra/dashboard-sdk` (the SDK). The
SDK gives you:

- `defineAddon()` to declare your pages and contributions,
- hooks such as `useOakestraApi()`, `useAddonClient()` (your addon's own backend) and
  `useCurrentUser()` to get data and the user,
- the types of all **extension points**.

An **extension point** is a named place in the shell where addons can add UI, for example the
widget grid on the home page. In the shell code, an extension point is rendered by a **slot**
(the `<Slot point="..." />` component, or `SlotTabs` for tabs; `nav.items`, the two command
points and the `*.detail.actions` points are data the shell reads itself). Each item you add to an extension point is a
**contribution**.

## What an addon UI can do

An addon UI can:

- add its own pages, mounted at `/addons/<name>/...`,
- add items to the extension points below,
- call the Oakestra system-manager API as the logged-in user,
- show toast notifications,
- use the dashboard's UI components from `@oakestra/ui`, so it looks like the rest of the
  dashboard.

| Extension point           | What you add                         | Where it shows up                                                                    |
| ------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------ |
| `nav.items`               | A link in the sidebar, optionally with nested sub-items | Sidebar, in the "Addons" group by default ("Platform", "Management" or the bottom of the sidebar on request) |
| `home.widgets`            | A card with a title and your content, or a stat tile or full-width section (`size`) | Overview page (`/`): widget grid at the bottom, summary row or sections above it |
| `application.detail.tabs` | A tab                                | Application page (`/applications/:appId`), next to the "Services" tab                |
| `service.detail.tabs`     | A tab                                | Service page (`/applications/:appId/services/:serviceId`), after "Overview", "Instances", "JSON" |
| `cluster.widgets`         | A card with a title and your content | Cluster page (`/infrastructure/clusters/:clusterId`), at the bottom                  |
| `application.detail.actions`, `service.detail.actions`, `cluster.detail.actions` | A menu entry that opens a page or runs a function | The "More actions" menu of the application, service or cluster page |
| `command.actions`         | An entry that opens a page or runs a function | The "Find or run anything" palette (Ctrl or Cmd K)                          |
| `command.sources`         | A live search over your own data     | The same palette, as a group of results                                              |

Notes:

- The cluster page is only open to users with the `Admin` or `Infrastructure_Provider` role, so
  other users never see `cluster.widgets`.
- The application page shows tabs only when at least one addon contributes a tab. Without
  contributions it shows the service list without tabs.
- Commands are described in the [reference](reference.md#command-palette-commandactions-commandsources).
  If a contribution throws while rendering, only its place shows a short message with a
  **Try again** button; the rest of the page keeps working.
- Addon pages are only reachable for logged-in users.
- The shell's Settings page is for the dashboard's own settings. An addon puts its settings on
  its own page and declares it with `settings` in `defineAddon()`, so the addon manager and the
  command palette link to it. The Settings page does not list addons (see
  [Forms and settings](forms.md) and
  [Addon settings](reference.md#addon-settings)).

All details (fields, props, ordering) are in the [reference](reference.md#extension-points).

## How it works at runtime

```mermaid
sequenceDiagram
    participant Shell as Shell (browser)
    participant Nginx as Dashboard nginx
    participant Manager as Addons manager
    participant UI as Container addonui-{name}

    loop every addonsPollIntervalMs (default 15 s)
        Shell->>Nginx: GET /ui-addons
        Nginx->>Manager: GET /api/v1/ui-addons
        Manager-->>Shell: [{ name, version, sdk }]
    end
    Shell->>Nginx: GET /addon-assets/{name}/mf-manifest.json
    Nginx->>UI: GET /mf-manifest.json (port 80)
    UI-->>Shell: manifest with the SDK range of the build
    Shell->>Shell: Check the shell's SDK version against that range
    Note over Shell: Not in range: state "incompatible", no addon code runs
    Shell->>UI: GET the entry file, JS chunks, CSS (hashed names)
    Shell->>Shell: loadRemote("{name}/addon"), validate the default export with Zod
    Note over Shell: Invalid: state "failed"
    Shell->>Shell: Register routes and contributions (state "loaded")
```

Step by step:

1. Once someone is logged in, the shell polls `GET /ui-addons` (the login page loads no addon
   code). The answer lists the active addons that ship a UI, as
   `{ name, version, sdk? }` entries. The URL and the interval come from the shell's runtime
   `config.json` (`uiAddonsUrl`, default `/ui-addons`; `addonsPollIntervalMs`, default `15000`).
   Entries with an invalid `name` (allowed: `a-z`, `0-9`, `-`) or an invalid semver range in
   `sdk` are ignored with a console warning.
2. For each new addon, the shell reads `/addon-assets/<name>/mf-manifest.json`. `oakestraAddon()`
   wrote the SDK range of the build into it. If the shell's SDK version is not in that range, the
   addon is marked `incompatible` and none of its code runs. An `sdk` range in the list that
   excludes the shell has the same result without the download.
3. The shell registers the addon with the Module Federation runtime under the name from the list
   and loads the module `<name>/addon`.
4. The dashboard's nginx proxies `/addon-assets/<name>/...` to the container `addonui-<name>` on
   port 80. That container is your addon UI image (see [packaging](packaging.md)).
5. The shell validates the module's default export (your `defineAddon({...})` object) with Zod.
   If something is wrong, the addon is marked `failed` with the error message, and the rest of
   the dashboard keeps working. An addon that could not be reached is tried again, see
   [addon states](troubleshooting.md#addon-states).
6. The shell registers your routes and contributions. Nav items, widgets and tabs appear without
   a page reload.

If an addon disappears from `/ui-addons` (disabled or uninstalled), the shell removes its
contributions. If a new version appears while the old one runs, the shell asks the user once to
reload the page. Details are in [packaging](packaging.md#upgrades).

> **Status of the backend:** the `ui` block in the addon definition and the `GET /ui-addons`
> endpoint are planned for the real Oakestra addons-manager and marketplace, but not implemented
> there yet. This repository has a mock that implements them (`tools/mock-addons-manager`). See
> [packaging](packaging.md#the-marketplace-definition-and-ui-addons).

## Tutorial: build your first addon UI

In this tutorial you build an addon called `insights`. It adds:

- a page that lists clusters, and a detail page per cluster,
- a sidebar link,
- a home page widget,
- a tab on the application page,
- a settings page that only administrators can open, linked under the sidebar link.

All code in this tutorial type-checks against the SDK in this repository.

### Prerequisites

- Node.js 24 or newer and pnpm (the repository pins pnpm 12).
- A clone of this repository. Run `pnpm install` once at the root.

This tutorial builds the addon inside this monorepo, under `addons/`. It can also live in a
repository of its own, see [packaging](packaging.md#an-addon-in-its-own-repository).

### Step 1: create the addon

```sh
pnpm create:addon insights --prefix ins
```

This creates `addons/insights` from the `full` template (a list and a detail page, a settings page
saved to the addon's own backend, a home widget, tests, the Dockerfile and a marketplace
definition) and runs `pnpm install`, so the lockfile picks up the new workspace
package. Options: `--template minimal` (one page and its tests), `--label <text>` (display name,
default `Insights`), `--port <n>` (default: derived from the name, like `oakestraAddon()` does; the
next free one when another addon has it) and `--no-install`. The command refuses
to touch an existing `addons/<name>`, and a prefix that another addon already uses.

### Step 2: what must match

The addon name connects several places. The generator fills them in for you:

| Where                         | Value                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------- |
| `vite.config.ts`              | `oakestraAddon({ name: 'insights', prefix: 'ins' })`                         |
| `package.json`                | `@oakestra/addon-insights` (the npm package name, the only one that differs) |
| `Dockerfile`                  | the package name and `addons/insights/...` paths                             |
| `marketplace-definition.json` | `"name": "insights"`                                                         |
| The container                 | `addonui-<name in /ui-addons>`, here `addonui-insights`                      |
| `index.html`                  | the override hint with the dev port                                          |

Your source files never contain the name, because the dashboard decides it at install time. The
same image can run as `insights`, or as `local--insights` when someone registers it by hand.
Components ask for what they need:

- `useAddonPath()` builds links to your own pages.
- `useAddonQueryKey()` builds query keys that no other addon uses.
- `useAddonContext().addonId` is the name itself, for the rare case that you need it.

The **prefix** (`ins`) is the other value that must agree: `prefix` in `oakestraAddon(...)`,
`prefix(ins)` in `src/addon.css` and the `ins:` in front of every Tailwind class under `src/`
(`ins:text-sm`). The shell's styles and yours then never collide. The build fails when the two
prefixes differ or a class lacks the prefix. `src/addon.css` imports
`@oakestra/ui/addon-theme.css`, Tailwind's theme without its colour palette, so colours come from
the dashboard's tokens (`ins:bg-muted`, `ins:text-destructive`). See
[styling](packaging.md#styling).

`oakestraAddon()` sets up Module Federation and the dev server the way the shell expects, see
[build configuration](packaging.md#build-configuration).

### Step 3: define the addon

`src/index.tsx` is the module the shell loads (the `entry` of `oakestraAddon()`, this file by
default). Its **default export** must be the result of `defineAddon()`. Replace the
template content with this:

```tsx
// src/index.tsx
import './addon.css';

import { defineAddon } from '@oakestra/dashboard-sdk';
import { ChartLineIcon } from 'lucide-react';
import { lazy } from 'react';

import { ActiveClustersWidget } from './contributions/ActiveClustersWidget';
import { ApplicationInsightsTab } from './contributions/ApplicationInsightsTab';

const ClustersPage = lazy(() => import('./pages/ClustersPage'));
const ClusterPage = lazy(() => import('./pages/ClusterPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

export default defineAddon({
  // Shown as the first breadcrumb of the addon's pages, e.g. "Home > Insights > Cluster".
  label: 'Insights',
  routes: [
    { index: true, Component: ClustersPage },
    { path: 'clusters/:clusterId', crumb: 'Cluster', Component: ClusterPage },
    // Administrators only, see step 6.
    { path: 'settings', crumb: 'Settings', roles: ['Admin'], Component: SettingsPage },
  ],
  contributions: {
    'nav.items': [
      {
        id: 'main',
        label: 'Insights',
        path: '',
        icon: ChartLineIcon,
        // Nested under "Insights" in the sidebar. `roles` only hides the link, see step 6.
        children: [
          { id: 'clusters', label: 'Clusters', path: '' },
          { id: 'settings', label: 'Settings', path: 'settings', roles: ['Admin'] },
        ],
      },
    ],
    'home.widgets': [
      { id: 'active-clusters', title: 'Active clusters', component: ActiveClustersWidget },
    ],
    'application.detail.tabs': [
      { id: 'services', label: 'Insights', component: ApplicationInsightsTab },
    ],
  },
});
```

Keep `import './addon.css';` as the first line. It loads your Tailwind styles together with the
module (see [packaging](packaging.md#styling)).

**Load every page with `lazy()`** and make the page the default export of its file. The dashboard
runs `src/index.tsx` on every page it shows, also for people who never open your addon, so only
what the sidebar, widgets, tabs and breadcrumbs need belongs there. The dashboard shows a placeholder
while a page loads. Don't import anything else from a page's file in `index.tsx`, a crumb component
for example: the page would then load with it. The build warns when an addon loads too much at
startup, see [packaging](packaging.md#build-configuration).

The next steps create the imported files. Delete the template's `src/pages`, `src/widgets`,
`src/queries.ts` and `src/index.test.tsx` when you no longer need them, step 9 adds a test for the
new pages. Every page you write here follows
[How a page is built](design.md): a `Page` as the root, and `QueryState` around whatever needs
data. The [component catalogue](components.md) lists everything else you can use.

### Step 4: fetch data

Components get the API client with `useOakestraApi()`. It calls the system-manager API with the
logged-in user's token. Use TanStack Query (`@tanstack/react-query`) to fetch: the shell and all
addons share one `QueryClient`.

Some data is needed by the shell and by many addons, such as the list of clusters. For those the
SDK has ready-made queries, here `clustersQuery(api)`. Use them instead of writing the same
query: your page then shares the shell's cache entry and its 30-second refresh, so it opens with
data that is already there.

For data of your own, **prefix every query key with your addon's name**, because the `QueryClient`
is shared. `useAddonQueryKey()` returns a function that does it: `addonKey('clusters', 'active')` is
`['addon', '<name>', 'clusters', 'active']`, so your keys never collide with the shell or with other
addons. Step 7 uses it. The types of the data (`Cluster`, `Service`, `Application`, ...) come from the
SDK too.

Pass `signal` to the API call, as step 7 does. TanStack Query then cancels requests that are no
longer needed. If your addon has a backend of its own, `useAddonClient()` is the client for it, see
[Calling your addon's backend](reference.md#calling-your-addons-backend).

### Step 5: add a page and show a toast

Routes are relative to the addon's base path `/addons/insights`. The index route
(`{ index: true }`) is `/addons/insights`, `clusters/:clusterId` is
`/addons/insights/clusters/<id>`. Build links with `useAddonPath()`, never hard-code
`/addons/insights`: `addonPath('clusters', id)` returns `/addons/insights/clusters/<id>` with the id
URI-encoded, `addonPath()` the base path.

The breadcrumbs above the page show the addon's `label` followed by the `crumb` of the matched
route: `Home > Insights` here, `Home > Insights > Cluster` on the detail page.

`useNotify()` shows a toast. This page lists the clusters in a `DataList` and shows a toast after
a manual refresh. `Page` draws the header and keeps the spacing, and `QueryState` shows the
loading placeholder, the error with a retry button and, once the data is there, calls your
function with it:

```tsx
// src/pages/ClustersPage.tsx
import {
  clustersQuery,
  useAddonPath,
  useNotify,
  useOakestraApi,
  type Cluster,
} from '@oakestra/dashboard-sdk';
import {
  Button,
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  Page,
  QueryState,
  StatusBadge,
  stretchedLinkClassName,
} from '@oakestra/ui';
import { DataList } from '@oakestra/ui/data-table';
import { useQuery } from '@tanstack/react-query';
import { RefreshCwIcon, ServerIcon } from 'lucide-react';
import { Link } from 'react-router';

// At module scope: DataList rebuilds its rows when this function changes.
const searchValue = (cluster: Cluster) => `${cluster.cluster_name} ${cluster._id}`;

export default function ClustersPage() {
  const api = useOakestraApi();
  const notify = useNotify();
  const addonPath = useAddonPath();
  const clusters = useQuery(clustersQuery(api));

  const refresh = async () => {
    const result = await clusters.refetch();
    if (result.isSuccess) notify.success('Cluster list refreshed');
  };

  return (
    <Page
      title="Insights"
      description="Clusters known to this Oakestra root orchestrator."
      actions={
        <Button variant="outline" onClick={() => void refresh()}>
          <RefreshCwIcon aria-hidden /> Refresh
        </Button>
      }
    >
      <QueryState query={clusters} errorTitle="Could not load the clusters" skeleton="list">
        {(list) => (
          <DataList
            label="Clusters"
            noun="cluster"
            data={list}
            getRowId={(cluster) => cluster._id}
            searchValue={searchValue}
            searchPlaceholder="Search clusters"
            emptyState={
              <EmptyState
                icon={<ServerIcon />}
                title="No clusters yet"
                description="Clusters show up here once they register with the root orchestrator."
              />
            }
            renderItem={(cluster) => (
              <Item>
                <ItemContent>
                  <ItemTitle>
                    <Link
                      to={addonPath('clusters', cluster._id)}
                      className={stretchedLinkClassName}
                    >
                      {cluster.cluster_name}
                    </Link>
                  </ItemTitle>
                  <ItemDescription>
                    {cluster.active_nodes ?? 0} active nodes
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <StatusBadge tone={cluster.active ? 'success' : 'neutral'}>
                    {cluster.active ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </ItemActions>
              </Item>
            )}
          />
        )}
      </QueryState>
    </Page>
  );
}
```

`DataList` comes from the subpath `@oakestra/ui/data-table`, not from the package root. Large
components live in subpaths so that pages which do not use them do not download them (see the
[reference](reference.md#oakestraui)). A row that opens a page gives its main link
`stretchedLinkClassName`, so the whole row is clickable.

API errors have a readable `message`, and `QueryState` already shows it. For errors of unknown
origin that you show yourself, `describeError(error)` from the SDK returns a sentence in every
case.

### Step 6: add a nested page and restrict by role

The detail page reads the route parameter with `useParams()` from `react-router`. It picks its
cluster out of the same cached list with `select`. A `null` result, meaning the list loaded but
the id is not in it, becomes a "not found" message with a way back through `notFound`. It shows a
link to the shell's own cluster page, but only to users who are allowed to open that page.
`usePlatformPath('infrastructure')` builds the link, and is `undefined` in a deployment without that
feature:

```tsx
// src/pages/ClusterPage.tsx
import {
  clustersQuery,
  useAddonPath,
  useOakestraApi,
  usePermissions,
  usePlatformPath,
} from '@oakestra/dashboard-sdk';
import { Button, Fact, FactList, Page, QueryState, SectionCard, StatusBadge } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';

export default function ClusterPage() {
  const { clusterId } = useParams();
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const permissions = usePermissions();
  const infrastructurePath = usePlatformPath('infrastructure');
  // The same query as the list page, so this usually renders from the cache. `select` finds the
  // cluster, and `null` (the list loaded, this id is not in it) makes QueryState show "not found".
  const query = useQuery({
    ...clustersQuery(api),
    select: (clusters) => clusters.find((item) => item._id === clusterId) ?? null,
  });
  const cluster = query.data;

  return (
    <Page
      title={cluster?.cluster_name}
      fallbackTitle="Cluster"
      loading={query.isPending}
      meta={
        cluster ? (
          <StatusBadge tone={cluster.active ? 'success' : 'neutral'}>
            {cluster.active ? 'Active' : 'Inactive'}
          </StatusBadge>
        ) : null
      }
      actions={
        <Button asChild variant="outline">
          <Link to={addonPath()}>Back</Link>
        </Button>
      }
    >
      <QueryState
        query={query}
        errorTitle="Could not load the cluster"
        notFound={{
          title: 'Cluster not found',
          description: `There is no cluster "${clusterId ?? ''}".`,
          back: { href: addonPath(), label: 'Back to clusters' },
        }}
      >
        {(found) => (
          <SectionCard title="Details">
            <FactList>
              <Fact label="Active nodes">{found.active_nodes ?? 0}</Fact>
              <Fact label="Location">{found.cluster_location}</Fact>
            </FactList>
            {/* The shell's cluster page is only open to these roles. */}
            {infrastructurePath && permissions.hasAnyRole(['Admin', 'Infrastructure_Provider']) ? (
              <Link
                className="ins:mt-4 ins:inline-block ins:text-sm ins:underline"
                to={infrastructurePath('clusters', found._id)}
              >
                Open in Infrastructure
              </Link>
            ) : null}
          </SectionCard>
        )}
      </QueryState>
    </Page>
  );
}
```

There are four ways to restrict by role:

| Tool                                  | Effect                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| `roles: [...]` on a contribution      | The shell hides the nav item, sub-item, widget or tab from users without a role in the list |
| `roles: [...]` on a route             | The shell shows its "Access denied" page instead of the route and its children              |
| `visible: (context, user) => boolean` | Extra check for widgets, tabs and detail actions. On a nav item it gets only the user       |
| `usePermissions()` inside a component | Your own checks, for example inside a page                                                  |

`roles` on a nav item only hides the link. Any logged-in user who types the URL still
reaches the page, unless the route has `roles` too. The backend enforces permissions either way: the API
answers with the user's own permissions.

The "Settings" sub-item from step 3 has `roles: ['Admin']`, so other users do not see the link,
and its route has the same `roles`, so they cannot open the page either. The page itself needs no
check. This one has nothing to set yet, so it only shows a message:

```tsx
// src/pages/SettingsPage.tsx
import { EmptyState, Page } from '@oakestra/ui';

export default function SettingsPage() {
  return (
    <Page title="Insights settings">
      <EmptyState
        title="Nothing to set yet"
        description="Settings of the insights addon will appear here."
      />
    </Page>
  );
}
```

A real settings page uses `SettingsForm`, saves to your addon's backend and is declared with
`settings` in `defineAddon()`, so the addon manager and the command palette lead to it.
[Forms and settings](forms.md) builds one from the first line to the last.

### Step 7: add a home widget

A widget is a component. The shell puts it in a card and renders your `title` as the card
title. Keep widgets small; link to your page for details. A widget with nothing to say returns
`null`, and the shell hides its card. With `size: 'stat'` it becomes a tile in
the summary row at the top of the overview instead, and with `size: 'wide'` a full-width section;
both draw their own frame (see [widget sizes](reference.md#widget-sizes-on-the-overview)).

```tsx
// src/contributions/ActiveClustersWidget.tsx
import { useAddonPath, useAddonQueryKey, useOakestraApi } from '@oakestra/dashboard-sdk';
import { plural } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

// A widget with nothing to say returns null, and the shell hides its card.
export function ActiveClustersWidget() {
  const api = useOakestraApi();
  const addonPath = useAddonPath();
  const addonKey = useAddonQueryKey();
  const active = useQuery({
    queryKey: addonKey('clusters', 'active'),
    queryFn: ({ signal }) => api.clusters.listActive({ signal }),
  });

  if (!active.data) return null;
  return (
    <p className="ins:text-sm">
      {plural(active.data.length, 'cluster')} reported in recently.{' '}
      <Link className="ins:underline" to={addonPath()}>
        Details
      </Link>
    </p>
  );
}
```

`useAddonPath()` and `useAddonQueryKey()` work in widgets and tabs too: the shell tells every addon
component which addon it belongs to.

### Step 8: add an application tab

Tabs and some widgets get **context props** from the slot. An application tab receives
`{ applicationId }` (type `ApplicationContext`). The services of an application are another
ready-made query, so the tab shares them with the application page. Inside a tab, `QueryState` with
`scope="section"` shows a placeholder sized for a card instead of a whole page:

```tsx
// src/contributions/ApplicationInsightsTab.tsx
import {
  servicesByApplicationQuery,
  useOakestraApi,
  type ApplicationContext,
} from '@oakestra/dashboard-sdk';
import { EmptyState, QueryState, plural } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';

export function ApplicationInsightsTab({ applicationId }: ApplicationContext) {
  const api = useOakestraApi();
  const services = useQuery(servicesByApplicationQuery(api, applicationId));

  return (
    <QueryState query={services} scope="section" errorTitle="Could not load the services">
      {(list) =>
        list.length === 0 ? (
          <EmptyState title="No services yet" />
        ) : (
          <ul className="ins:list-inside ins:list-disc ins:text-sm">
            {list.map((service) => (
              <li key={service._id}>
                {service.microservice_name}: {plural(service.instance_list.length, 'instance')}
              </li>
            ))}
          </ul>
        )
      }
    </QueryState>
  );
}
```

TypeScript checks the props: a component that expects `{ clusterId }` is rejected for an
application tab.

### Step 9: test it

Two helpers cover a whole addon. `checkAddon` finds what the dashboard would reject or ignore in the
definition, such as a misspelled field or a link to a page that does not exist. `renderAddon` opens a
page the way the dashboard does:

```tsx
// src/index.test.tsx
import type { Cluster } from '@oakestra/dashboard-sdk';
import { checkAddon, renderAddon } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import addon from './index';

const clusters = [{ _id: 'c-1', cluster_name: 'berlin' }] as Cluster[];

it('has a valid definition', () => checkAddon(addon));

it('shows a cluster', async () => {
  renderAddon(addon, {
    route: 'clusters/c-1',
    api: { clusters: { list: () => Promise.resolve(clusters) } },
  });
  expect(await screen.findByRole('heading', { name: 'berlin' })).toBeVisible();
});

it('keeps the settings to admins', () => {
  renderAddon(addon, { route: 'settings', user: { username: 'alice', roles: [] } });
  expect(screen.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});
```

Run it with `pnpm --filter @oakestra/addon-insights test`. [Testing](testing.md) has the rest.

### Step 10: run it locally with the dev override

You do not need Docker or an addons manager to develop. A development build of the shell can load
an addon straight from its Vite dev server. This is the **dev override**.

1. Start your addon's dev server:

   ```sh
   pnpm --filter @oakestra/addon-insights dev
   ```

   It serves `http://localhost:5880/mf-manifest.json`. The port comes from the addon name (a
   stable number between 5200 and 5999, so every addon gets its own); the dev server prints it, and
   `strictPort` makes it fail instead of picking another one when it is taken.

2. Start the shell in a second terminal. Pick one:

   - `pnpm dev:mock` needs no backend at all. A mock API runs in the browser. Log in as `Admin`
     (password `Admin`), or as `alice`, `bob`, `carol` or `dave` (password = username) to check
     role-dependent UI.
   - `pnpm dev` talks to a real system-manager at `http://localhost:10000/api` (from
     `apps/shell/public/config.json`).

3. Open the shell with the override parameter:

   ```text
   http://localhost:5173/?addon-override=insights=http://localhost:5880/mf-manifest.json
   ```

The override is stored in `localStorage` (key `oakestra.addon-overrides`), so it survives reloads.
Remove it with an empty URL: `?addon-override=insights=`. An addon that only exists as an override
gets version `0.0.0-dev`. An SDK range that does not match only logs a warning for an override.

If your addon has a backend, name its address in `vite.config.ts` with
`oakestraAddon({ ..., backend: 'http://localhost:8000' })`. With the override, requests of
`useAddonClient()` go through your dev server to the backend, with `/api` removed.

Edit your code and reload the browser page to see changes. The override only works in development
builds of the shell (`pnpm dev`, `pnpm dev:mock`). Production images ignore it.

To check type errors and lint:

```sh
pnpm --filter @oakestra/addon-insights typecheck
pnpm lint
```

### Step 11: build the container

From the repository root:

```sh
docker build -f addons/insights/Dockerfile -t addon-insights-ui .
```

The image is nginx serving the built files on port 80. To be loaded by the dashboard, it must run
as a container named `addonui-insights` on a Docker network the dashboard container can reach,
and the addons manager must list it in `/ui-addons`. [Packaging](packaging.md) explains the full
contract, the marketplace definition and how to test the production build locally.

## Rules of thumb

- Import only `@oakestra/dashboard-sdk`, `@oakestra/ui` (root or the subpaths `/form`, `/chart`,
  `/chart-primitives`, `/data-table`, `/combobox`, `/chat`, `/command`, `/map`, `/location-map`,
  `/flow`), and `@oakestra/api`. Lint enforces this: in this repository `pnpm lint`, in an addon of
  its own the preset from `@oakestra/eslint-config`, see [linting](packaging.md#linting).
- Load pages with `lazy(() => import('./pages/JobsPage'))`, never with a direct import.
- Start every page with `Page` and put its data in `QueryState`; use the parts listed in the
  [component catalogue](components.md) before building your own.
- Have one `checkAddon` test, and test pages against a fake backend, see [Testing](testing.md).
- Never bundle your own React, React Router, TanStack Query or SDK. The build config already
  takes them from the shell.
- Prefix every query key with `useAddonQueryKey()`.
- Build links with `useAddonPath()`, and links to the dashboard's own pages with
  `usePlatformPath()`. Never hard-code `/addons/<name>` or `/applications`.
- Do not write your addon's name in source files, it can be installed under another one.
- Put `roles` on the route, not only on its nav item, for pages limited to some roles.
- Do not import full Tailwind or `@oakestra/ui/styles.css` in your addon. Use the `addon.css` from
  the example with your own prefix, and prefix every class (`ex:flex`), see
  [styling](packaging.md#styling).
- Addon code is public: anyone who can reach the dashboard can download it from
  `/addon-assets/<name>/`, even before logging in. Never put secrets in it.
