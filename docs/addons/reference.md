# SDK reference

This page describes `@oakestra/dashboard-sdk` as an addon author uses it. The
source is in `packages/dashboard-sdk/src`. For a guided introduction, start with the
[tutorial](README.md#tutorial-build-your-first-addon-ui).

Class names in the examples carry the example addon's Tailwind prefix (`ex:text-sm`). Use your
addon's own prefix, see [styling](packaging.md#styling).

Contents:

- [The addon definition](#the-addon-definition)
- [Extension points](#extension-points), including the [command palette](#command-palette-commandactions-commandsources)
- [Hooks and helpers](#hooks-and-helpers)
- [The API client](#the-api-client)
- [Users and roles](#users-and-roles)
- [Data fetching rules](#data-fetching-rules)
- [`@oakestra/ui`](#oakestraui)
- [What an addon may import](#what-an-addon-may-import)
- [Other exports](#other-exports)

## The addon definition

### `defineAddon(definition)`

```ts
function defineAddon(definition: AddonDefinition): AddonDefinition;
```

Declares the addon. It returns its argument unchanged; it exists for type checking and editor
completion, and a misspelled field is a type error. The object must be the **default export** of the module your build exposes as
`./addon` (in the example: `src/index.tsx`).

### `AddonDefinition`

| Field           | Type                    | Description                                                                                                                                             |
| --------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`         | `string`                | Optional. Human-readable name of the addon's UI, shown as the first breadcrumb of its pages and in the addon manager. Defaults to its name.             |
| `routes`        | `readonly AddonRoute[]` | Optional. Pages below `/addons/<name>/`.                                                                                                                |
| `contributions` | `Contributions`         | Optional. Items per extension point, see [Extension points](#extension-points).                                                                         |
| `settings`      | `AddonSettings`         | Optional. Where the addon keeps its settings: `path`, `label`, `description`, `roles`. See [Forms and settings](forms.md#declaring-the-settings-route). |

A definition has no id. The addon's name is decided when it is installed, see
[the name of an addon](packaging.md#the-name-of-an-addon). Below, `<name>` stands for it.

### `AddonRoute`

| Field       | Type                                       | Description                                                                                                                                                         |
| ----------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`      | `string`                                   | Relative to the addon base path. Must not start with `/`. Omit it for an index route.                                                                               |
| `index`     | `boolean`                                  | `true` for the index route (the page at `/addons/<name>`).                                                                                                          |
| `Component` | `ComponentType`                            | The page component. Without one, the route renders its children.                                                                                                    |
| `children`  | `readonly AddonRoute[]`                    | Nested routes. The parent component renders them with `<Outlet />` from `react-router`.                                                                             |
| `roles`     | `readonly Role[]`                          | Optional. Only users with at least one of these roles may open the route and its children; others get the shell's "Access denied" page. Empty or missing: everyone. |
| `crumb`     | `string \| ComponentType<AddonCrumbProps>` | Optional. Breadcrumb of the route, linking to its matched path: a label, or a component that renders one (see below). Routes without one add no breadcrumb.         |

How addon routes behave:

- The shell renders them with React Router's `useRoutes()` below `/addons/<name>/*`. They are not
  part of the shell's data router, so **there are no loaders, actions or `lazy` fields**. Fetch
  data with TanStack Query inside the component.
- Paths use React Router syntax: `clusters/:clusterId`, `*`, and so on. Read parameters with
  `useParams()` from `react-router`.
- A URL below your base path that matches none of your routes shows a "Page not found" message
  from the shell.
- `React.lazy()` components work as `Component`: the shell wraps addon pages in a `Suspense`
  boundary (it shows a skeleton while loading).
- The breadcrumb trail is `Home`, then the addon's `label` (its name while the addon is loading,
  failed or has no label), then the `crumb` of every matched route that has one, outermost first.
  On `/addons/flops/jobs/7` with the routes below, that is `Home > FLOps > Jobs > Job`.
- A `crumb` component shows a label that depends on the URL, such as the name of the cluster a
  page is about. It gets `{ params }` (the matched route params) and renders in the header, not
  inside your page, so it fetches on its own, typically with the same query the page uses (one
  cache entry, no extra request). The SDK hooks work in it. While it suspends or after it throws,
  the crumb shows the last path segment.

  ```tsx
  function ClusterCrumb({ params }: AddonCrumbProps) {
    const { data } = useQuery({
      ...clustersQuery(useOakestraApi()),
      select: (clusters) => clusters.find((c) => c._id === params.clusterId)?.cluster_name,
    });
    return data ?? params.clusterId;
  }
  // { path: 'clusters/:clusterId', crumb: ClusterCrumb, Component: ClusterPage }
  ```

- `roles` on a route is checked by the shell against the current user. It also guards every child
  route, and a child can restrict further. A denied page shows the same "Access denied" page as
  core pages; the sidebar and breadcrumbs stay. For a denied child, it appears in the parent's
  `<Outlet />`. See [Users and roles](#users-and-roles).
- A page's width is the page's own choice. `Page` from `@oakestra/ui` spans the whole panel next
  to the sidebar by default; `width="readable"` (long prose) and `width="form"` (one form) narrow
  it, left-aligned. Content that does not render a `Page` spans the panel too.

Nested routes and a lazy page:

```tsx
import { defineAddon } from '@oakestra/dashboard-sdk';
import { PageHeader } from '@oakestra/ui';
import { lazy } from 'react';
import { Outlet, useParams } from 'react-router';

function JobsLayout() {
  return (
    <div className="ex:space-y-4">
      <PageHeader title="Jobs" />
      <Outlet />
    </div>
  );
}

function JobList() {
  return <p>All jobs</p>;
}

function JobDetail() {
  const { jobId } = useParams();
  return <p>Job {jobId}</p>;
}

// Loaded on first visit. The shell wraps addon pages in a Suspense boundary.
const ReportsPage = lazy(() => import('./ReportsPage'));

export default defineAddon({
  label: 'FLOps',
  routes: [
    { index: true, Component: JobList },
    {
      path: 'jobs',
      crumb: 'Jobs',
      Component: JobsLayout,
      children: [
        { index: true, Component: JobList },
        { path: ':jobId', crumb: 'Job', Component: JobDetail },
      ],
    },
    // Administrators only, including a URL typed by hand.
    { path: 'reports', crumb: 'Reports', roles: ['Admin'], Component: ReportsPage },
  ],
});
```

### Validation

The shell validates every loaded definition with Zod before it registers anything. If validation
fails, the addon gets the state `failed` and nothing of it is shown. It is rejected when:

- the module has no default export object,
- `label` is set but empty,
- a route `path` starts with `/`, or `Component` is not a React component (a function or a
  `memo`/`lazy`/`forwardRef` object; a JSX element is not caught here and fails when it renders),
- a route's `roles` is not a list of strings, its `crumb` is neither a non-empty string nor a
  React component,
- a contribution misses a required field (`id`, `label`/`title`, `component`, `path`), or a field
  has the wrong type (for example `order` that is not a finite number),
- two contributions **to the same extension point** have the same `id`,
- the `path` of a nav item, a sub-item, a command, a detail action or `settings` is absolute (`/x`),
  a URL (`https:...`) or leaves the base path with `..`,
- a command or detail action sets both or neither of `path` and `run`.

**Unknown fields and extension points** do not fail the addon. They are dropped, and so are an unknown
nav `group` and widget `size`, with one console warning that lists them
(`[addons] <name>: ignoring unknown fields or values [...]`). This happens when an addon uses
something that a newer SDK added but the running shell does not know, or when a field is misspelled.
`checkAddon(addon)` reports all of this in a test, see
[Testing](testing.md#test-the-whole-addon).

## Extension points

`contributions` maps an extension point id to a list of items:

```ts
type Contributions = {
  readonly [P in ExtensionPointId]?: readonly ExtensionPoints[P][];
};
```

| Point id                     | Item type                          | Context props                  | Rendered at                                                                                                               |
| ---------------------------- | ---------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `nav.items`                  | `NavItem`                          | none (not a component)         | Sidebar                                                                                                                   |
| `home.widgets`               | `Widget`                           | `{}`                           | Overview page `/`: summary row, sections or widget grid, by [`size`](#widget-sizes-on-the-overview)                       |
| `application.detail.tabs`    | `Tab<ApplicationContext>`          | `{ applicationId }`            | `/applications/:appId`, tab list after "Services"                                                                         |
| `service.detail.tabs`        | `Tab<ServiceContext>`              | `{ applicationId, serviceId }` | `/applications/:appId/services/:serviceId`, tab list after "JSON"                                                         |
| `cluster.widgets`            | `Widget<ClusterContext>`           | `{ clusterId }`                | `/infrastructure/clusters/:clusterId`, bottom of the page (only `Admin` and `Infrastructure_Provider` can open this page) |
| `command.actions`            | `CommandAction`                    | none (not a component)         | The "Find or run anything" palette (Ctrl or Cmd K), see [below](#command-palette-commandactions-commandsources)           |
| `command.sources`            | `CommandSource`                    | none (not a component)         | The same palette, as a group of live search results                                                                       |
| `application.detail.actions` | `DetailAction<ApplicationContext>` | none (not a component)         | `/applications/:appId`, "More actions" menu in the header, see [below](#detail-page-menus-detailactions)                  |
| `service.detail.actions`     | `DetailAction<ServiceContext>`     | none (not a component)         | `/applications/:appId/services/:serviceId`, "More actions" menu in the header                                             |
| `cluster.detail.actions`     | `DetailAction<ClusterContext>`     | none (not a component)         | `/infrastructure/clusters/:clusterId`, "More actions" menu in the header                                                  |

The ids are also exported at runtime as `EXTENSION_POINT_IDS`.

### Fields shared by all items (`ContributionBase`)

| Field   | Type              | Description                                                                                      |
| ------- | ----------------- | ------------------------------------------------------------------------------------------------ |
| `id`    | `string`          | Required. Unique within your addon **for this point**. The same id may be used at another point. |
| `order` | `number`          | Optional. Lower comes first. Items without `order` come after all items with one.                |
| `roles` | `readonly Role[]` | Optional. Only users with at least one of these roles see the item. Empty or missing: everyone.  |

Ordering: items are sorted by `order`. On a tie (or without one), items built into the dashboard
come first, then addons by their `label`, or their name if they have none. An addon's own items
keep the order it declares them in. Built-in tabs such as "Services" or "Overview" are fixed parts
of their page and always come first.

### `NavItem` (`nav.items`)

| Field      | Type                                             | Description                                                                                                |
| ---------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `label`    | `string`                                         | Required. Link text.                                                                                       |
| `path`     | `string`                                         | Required. **Relative** to the addon base path. `''` is the index route, `'jobs'` is `/addons/<name>/jobs`. |
| `icon`     | `ComponentType<IconProps>`                       | Optional. Receives `className`. Lucide icons (`lucide-react`) fit.                                         |
| `group`    | `'main' \| 'management' \| 'addons' \| 'footer'` | Optional. Ignored for addons loaded at runtime, see [Placement](#placement-in-the-sidebar).                |
| `badge`    | `ComponentType`                                  | Optional. A count or marker at the end of the link. See [Badges](#badges).                                 |
| `visible`  | `(user: CurrentUser \| null) => boolean`         | Optional. Extra check after `roles`. See [`visible`](#visible).                                            |
| `children` | `readonly NavSubItem[]`                          | Optional. Links shown nested under this item. See [Sub-items](#sub-items).                                 |

The sidebar groups have these headings: `main` is "Platform", `management` is "Management",
`addons` is "Addons". `footer` has no heading: it is pinned to the bottom of the sidebar and
stays visible while the groups above scroll. It is meant for items people need from anywhere but
not for their daily work, such as help or settings. Most addons should not use it. Built-in
orders, for placing a built-in module's item (addons loaded at runtime are placed for you, see
[Placement](#placement-in-the-sidebar)):

| Group        | Built-in items (order)                                           |
| ------------ | ---------------------------------------------------------------- |
| `main`       | Overview (0), Applications (10)                                  |
| `management` | Users (10), Infrastructure (20), Organizations (20), Addons (20) |
| `addons`     | none                                                             |
| `footer`     | Help (900), Settings (1000)                                      |

If the icon throws while rendering, the shell hides only the icon.

#### Placement in the sidebar

An addon loaded at runtime (from the addons manager, a preset or a dev override) cannot know which
other addons a deployment runs, so it does not get to place itself among them:

- Its top-level items always go to the "Addons" group. `group` is ignored, so an addon cannot
  push itself between the built-in items.
- The group is one A to Z list. The items of one addon stay together, as a block sorted by the
  label of its first item (case-insensitive). Within the block, items keep their `order` and then
  the order they are declared in; `order` has no effect across addons.
- While an addon is still downloading, a placeholder row holds its place (sorted by the addon's
  name), so the list does not jump when its items arrive. An addon that fails to load gets no row.
- The deployment decides the rest with a [preset](presets.md#nav-overrides): a `group` there moves an
  item out of "Addons" (it then sorts by `order` like the built-in items of that group), and an
  `order` there pins the item before the alphabetical rest of its group.

Modules built into the dashboard (core modules and linked packages) keep the `group` and `order`
they declare; one that chooses `addons` joins the same A to Z list. The "Addons" heading folds the
group away; the dashboard remembers that per user, and opens it again while the user is on one of
its pages.

#### Sub-items

An addon with several pages can nest links under its nav item instead of adding several
top-level items. Flat items from different addons all end up in the same "Addons" group, where
two addons' "Settings" items cannot be told apart.

`NavSubItem` has the `ContributionBase` fields (`id`, `order`, `roles`) plus:

| Field     | Type                                     | Description                                                       |
| --------- | ---------------------------------------- | ----------------------------------------------------------------- |
| `label`   | `string`                                 | Required. Link text.                                              |
| `path`    | `string`                                 | Required. **Relative** to the addon base path, like `path` above. |
| `badge`   | `ComponentType`                          | Optional. Like `badge` above. See [Badges](#badges).              |
| `visible` | `(user: CurrentUser \| null) => boolean` | Optional. Like `visible` above.                                   |

```tsx
'nav.items': [
  {
    id: 'main',
    label: 'Monitoring',
    path: '',
    icon: ServerIcon,
    children: [
      { id: 'overview', label: 'Overview', path: '' },
      { id: 'alerts', label: 'Alerts', path: 'alerts' },
      { id: 'rules', label: 'Rules', path: 'rules', roles: ['Admin'] },
    ],
  },
],
```

How the sidebar treats them:

- There is one level of nesting. A sub-item has no `icon`, `group` or `children`; a `children`
  key on a sub-item is ignored.
- `id` must be unique among the sub-items of one item. `roles` and `order` work as on top-level
  items. If `roles` hide every sub-item, the parent is shown as a plain link.
- The parent stays a link to its own `path`. A chevron next to it expands and collapses the
  sub-items. The entry expands on its own when the user opens one of its pages.
- Only one link is highlighted: the one whose path is the longest match for the current URL.
  On a tie a sub-item wins over its parent, so an "Overview" sub-item with the parent's path is
  highlighted on the index page. Pages without a sub-item of their own (such as
  `details/:id`) highlight the closest one above them.
- In the collapsed (icon-only) sidebar the sub-items are hidden and the parent is highlighted on
  their pages.

#### Badges

`badge` on an item or a sub-item is a component the sidebar renders at the end of the link, for a
number such as how many things wait for the user. It takes no props and is rendered like a widget:
inside the addon's context, so `useAddonPath()`, `useAddonClient()` and TanStack Query work. Keep it
small (a number, a dot) and return `null` when there is nothing to show; the badge box is then
hidden.

```tsx
const openAlertsSchema = z.object({ count: z.number() });

function OpenAlertsBadge() {
  const client = useAddonClient();
  const addonKey = useAddonQueryKey();
  const alerts = useQuery({
    queryKey: addonKey('alerts', 'open'),
    queryFn: ({ signal }) => client.get('/alerts/open', { signal, schema: openAlertsSchema }),
    // It is mounted on every page, so poll gently and stay quiet when the backend is down.
    refetchInterval: 30_000,
    meta: { silent: true },
  });
  const count = alerts.data?.count ?? 0;
  return count > 0 ? <span aria-label={`${count} open alerts`}>{count}</span> : null;
}
```

- The badge of a sub-item is only mounted while its parent is expanded. Badges are hidden in the
  collapsed (icon-only) sidebar.
- A badge that throws is hidden, not replaced with an error message; the error is logged to the
  console and the rest of the sidebar keeps working.
- Shells that predate the field drop it, so an addon can set it and still run on them.

#### Addon settings

The shell's **Settings** page (`/settings`, pinned to the bottom of the sidebar) holds platform-wide
settings of the dashboard itself only. There is no extension point for it and it does not link to
addons. If your addon has settings, give it its own page and link it as a sub-item:

```tsx
routes: [
  { index: true, Component: OverviewPage },
  { path: 'settings', crumb: 'Settings', roles: ['Admin'], Component: SettingsPage },
],
contributions: {
  'nav.items': [
    {
      id: 'main',
      label: 'Monitoring',
      path: '',
      icon: ServerIcon,
      children: [
        { id: 'overview', label: 'Overview', path: '' },
        { id: 'settings', label: 'Settings', path: 'settings', roles: ['Admin'] },
      ],
    },
  ],
},
```

`roles` on the sub-item only hides the link; `roles` on the route is what keeps everyone else off
the page, including a URL typed by hand (see [Users and roles](#users-and-roles)). The example
addon's settings page is set up this way.

Earlier development builds had a `settings.panels` point for cards on the shell's Settings page.
It no longer exists. An addon that still declares it loads; the shell logs a warning and shows no
panel.

### `Widget<C>` (`home.widgets`, `cluster.widgets`)

| Field       | Type                                                 | Description                                                                                   |
| ----------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `title`     | `string`                                             | Required. The card title, and the name in error messages.                                     |
| `component` | `ComponentType<C>`                                   | Required. Rendered inside the card (or on its own, see `size`).                               |
| `size`      | `'stat' \| 'card' \| 'wide'`                         | Optional, `home.widgets` only. Where the overview puts the widget, default `card`. See below. |
| `visible`   | `(context: C, user: CurrentUser \| null) => boolean` | Optional. See [`visible`](#visible).                                                          |

#### Widget sizes on the overview

The overview page lays `home.widgets` out in three places, top to bottom, each sorted by `order`
on its own:

| `size`           | Where                                                 | Frame                                                                                                                                 |
| ---------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `stat`           | Summary row at the top, one joined strip              | None: render one plain `StatCard` from `@oakestra/ui`. The shell puts all `stat` widgets in a `StatGroup`; do not add your own frame. |
| `wide`           | Full-width sections below the summary row             | None: render your own section, usually a `SectionCard` (title, description, actions).                                                 |
| `card` (default) | Grid at the bottom (2 columns from `md`, 3 from `xl`) | A card with `title` as its heading.                                                                                                   |

A `stat` or `wide` widget that renders nothing (`return null`) takes no space. `cluster.widgets`
ignores `size` and renders every widget as a card. A shell older than the field, or one that gets
a value it does not know, renders a `card` (an unknown value is logged, not rejected), so draw a
`stat` tile that still reads inside a card.

The built-in tiles and sections come from the linked feature packages the same way, so a
deployment that leaves a package out loses its tiles. Their ids (`<addon>:<widget>`, as in the
`data-widget-id` attribute of each widget's wrapper) and orders leave room for your own:

| Widget                             | `size` | `order` | Visible to                                                             |
| ---------------------------------- | ------ | ------- | ---------------------------------------------------------------------- |
| `applications:applications`        | `stat` | 100     | everyone                                                               |
| `applications:services`            | `stat` | 200     | everyone                                                               |
| `applications:instances`           | `stat` | 300     | everyone                                                               |
| `infrastructure:clusters`          | `stat` | 400     | everyone (links to the page for `Admin` and `Infrastructure_Provider`) |
| `applications:needs-attention`     | `wide` | 100     | everyone with services (hidden for someone without any)                |
| `applications:recent-applications` | `wide` | 200     | everyone (first steps for someone without applications)                |

A quota tile between instances and clusters is `{ id: 'quota', title: 'Quota', size: 'stat',
order: 350, component: QuotaTile }`. Presets cannot hide or move single widgets; leave the
package out, or replace it with your own addon under its name (see [presets](presets.md)).

### `Tab<C>` (`application.detail.tabs`, `service.detail.tabs`)

| Field       | Type                                                 | Description                         |
| ----------- | ---------------------------------------------------- | ----------------------------------- |
| `label`     | `string`                                             | Required. Text of the tab trigger.  |
| `component` | `ComponentType<C>`                                   | Required. Content of the tab panel. |
| `visible`   | `(context: C, user: CurrentUser \| null) => boolean` | Optional.                           |

### Context types

| Type                 | Fields                                       |
| -------------------- | -------------------------------------------- |
| `ApplicationContext` | `applicationId: string`                      |
| `ServiceContext`     | `applicationId: string`, `serviceId: string` |
| `ClusterContext`     | `clusterId: string`                          |
| `EmptyContext`       | no fields (`home.widgets`)                   |

The shell spreads the context into your component's props: `<YourComponent {...context} />`.
TypeScript checks that the component accepts the context of its point. `SlotContext<P>` gives
the context type of a point, for example `SlotContext<'cluster.widgets'>`.

### Hosting a slot with `<Slot>`

An addon page can host an extension point itself, so the shell and other addons can contribute
to it:

```tsx
import { Slot } from '@oakestra/dashboard-sdk';

<Slot
  point="application.detail.tabs"
  context={{ applicationId }}
  empty={<p>No extensions installed.</p>}
  render={(item, content, source) => <Card title={item.label}>{content}</Card>}
/>;
```

- `point` is any extension point that renders components: not `nav.items`, `command.actions`,
  `command.sources` or the `*.detail.actions`, which are data (`DataPointId`, read with
  [`useContributions`](#reading-data-points-usecontributions)); `RenderablePointId` is the type
  of the rest. `context` is required unless the point's context is empty, and is spread into each
  contributed component.
- `render` wraps each contribution; `content` is already inside an error boundary. `source` is
  `SlotSource`: `{ kind: 'core' | 'addon'; id: string; label: string }` plus, for addons loaded at
  runtime, `remote: true`, `displayName` (the addon's `label`, or its id) and `version`. Built-in
  packages are of kind `addon` too but are not `remote` and have no version, so use `remote` to
  decide whether to show where a contribution comes from (the shell does so with a `SourceTag`
  on tabs).
- `empty` renders when nothing is contributed or nothing is visible to the user. It also renders
  outside a host, e.g. in a plain unit test.
- `wrap(children)` wraps all rendered contributions together and only runs when there is at
  least one, for chrome that must not appear for an empty slot.
- `roles`, `visible` and `order` apply exactly as for the shell's own slots.

For a tab point, use `SlotTabs` instead: it does the tab list, the URL and the fallbacks.

### Tabs that addons can add to: `SlotTabs`

A page with tabs of its own that also hosts a tab point (`application.detail.tabs`,
`service.detail.tabs`; `TabPointId` is the type) renders all of them with one component:

```tsx
import { SlotTabs, type SlotTabsComponents } from '@oakestra/dashboard-sdk';
import { SourceTag, Tabs, TabsContent, TabsList, TabsTrigger } from '@oakestra/ui';

// Module scope: the same object on every render.
const TAB_COMPONENTS: SlotTabsComponents = { Tabs, TabsList, TabsTrigger, TabsContent, SourceTag };

<SlotTabs
  point="application.detail.tabs"
  context={tabContext} // memoized: useMemo(() => ({ applicationId }), [applicationId])
  components={TAB_COMPONENTS}
  tabs={[
    { id: 'services', label: 'Services', content: <Services /> },
    { id: 'topology', label: 'Topology', content: <Topology /> },
  ]}
/>;
```

- The page's `tabs` (`{ id, label, content }`, `label` may be markup such as a count badge) come
  first, the contributed ones after them in their `order`. A contributed tab of an addon loaded
  at runtime gets a `SourceTag` with its name and version; built-in packages get none.
- Each contributed panel sits in its own error boundary, like every `<Slot>` item.
- The tab list only shows when there is more than one tab in all; a single tab renders its
  content alone.
- The active tab lives in the `tab` search param (`param` changes the name). The first tab is
  the default and keeps the URL clean; switching replaces the history entry. A contributed tab's
  value is `<addon id>:<tab id>`, so links to it survive a reload.
- A URL naming a tab that does not exist shows the first tab. While addons are still loading
  (discovery has not answered, or an addon is still downloading) the URL is left as it is, so a
  link to an addon's tab opens it as soon as the addon arrives. Once loading is done, a tab that
  never came, or whose addon has been removed, is taken out of the URL.
- `tabParams` names search params that only mean something on one tab (the topology's selected
  `node`); choosing another tab removes them. `panelClassName` is set on every panel.
- The SDK has no components of its own, so the page passes them in `components`: always the
  `@oakestra/ui` ones above, which keeps the tabs looking like every other page and lets unit tests
  render real tabs.
- To switch tabs from inside a panel ("Show instances"), call the setter of
  `useTabParam([...your tab ids])`: both read the same search param.
- Outside a shell (`renderInHost`, a plain unit test) only the page's own tabs are shown.

### Detail page menus (`*.detail.actions`)

`application.detail.actions`, `service.detail.actions` and `cluster.detail.actions` add entries to
the "More actions" menu in the header of an application's, a service's and a cluster's page. They
are listed after the page's own entries, behind a separator; the cluster page, which has no
entries of its own, only shows the menu when something is contributed. Like commands, they are
data, not components.

| Field            | Type                                                     | Description                                                                                 |
| ---------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `label`          | `string`                                                 | Required. Text of the entry.                                                                |
| `icon`           | `ComponentType<IconProps>`                               | Optional. Shown in front of the label.                                                      |
| `destructive`    | `boolean`                                                | Optional. Styles the entry as destructive. Nothing asks for confirmation on your behalf.    |
| `path`           | `string`                                                 | Exactly one of `path` and `run`. Relative to your base path, like an action's `path` above. |
| `run`            | `(ctx: DetailActionContext<C>) => void \| Promise<void>` | Called with the entity (see below). A throw or rejection shows up as an error toast.        |
| `visible`        | `(context: C, user: CurrentUser \| null) => boolean`     | Optional. Whether the action makes sense for this entity and user at all.                   |
| `disabledReason` | `(context: C) => string \| undefined`                    | Optional. A text shows the entry disabled with that text below it.                          |

`DetailActionContext<C>` is the command context (`api`, `notify`, `user`, `queryClient`,
`navigate`, `addon`, `isFeatureEnabled`) plus the ids of the page's entity, the same fields as
the point's tab or widget context (`applicationId`, `serviceId`, `clusterId`). A `path` is the
same for every entity; to open a page about this one, navigate from `run`:

```ts
'application.detail.actions': [
  {
    id: 'costs',
    label: 'Show costs',
    icon: ReceiptIcon,
    run: (ctx) => ctx.navigate(ctx.addon!.path('costs', ctx.applicationId)),
  },
  { id: 'reset', label: 'Reset quota', destructive: true, roles: ['Admin'], run: resetQuota },
],
```

The same validation as for commands applies when the addon loads: `path` XOR `run`, a relative
path that does not climb out with `..`, a component as `icon`.

Both functions run while the page renders, so they answer from the ids they get and do not fetch. A
`visible` that throws hides the entry, a `disabledReason` that throws leaves it enabled.

An addon page with a menu of its own can offer the same points' entries with
`useContributedActions(point, target)`: it returns `ContributedAction`s (`key`, `label`, `icon`,
`destructive`, `disabledReason`, `source`, `href` for path entries, and `select()`, which opens the
page or calls `run` with `target` and the context, toasting a failure). Pass both `disabled` and
`disabledReason` to the menu item, and render a `SourceTag` when `source.remote` is set:

```tsx
const actions = useContributedActions('application.detail.actions', { applicationId });

actions.map((action) => (
  <RowMenuItem
    key={action.key}
    disabled={action.disabledReason !== undefined}
    disabledReason={action.disabledReason}
    onSelect={action.select}
  >
    {action.label}
  </RowMenuItem>
));
```

### Reading data points (`useContributions`)

`useContributions(point)` returns the entries contributed to a data point (`DataPointId`) that
the current user may see, in display order: `ContributionEntry` objects with the `item`, its
`source` (`SlotSource`), a unique `key` and the contributor's `addon` context (absent for core
modules). Outside a shell it returns an empty list. Renderable points are not accepted: render
them with `<Slot>` or `SlotTabs`, which isolate each contribution.

### Command palette (`command.actions`, `command.sources`)

The header's "Find or run anything" bar (Ctrl or Cmd K from anywhere) lists pages, actions and
search results. Two points feed it. Neither is a component: the shell reads them, so `<Slot>`
does not render them.

An **action** is something that can always be done, matched against what the user types by the
shell (`label`, `description` and `keywords`). It has `label`, optional `description`, `icon`
and `keywords`, and exactly one of `path` and `run`:

```ts
'command.actions': [
  // Opens /addons/jobs/history?tab=failed
  { id: 'failed-jobs', label: 'Show failed jobs', keywords: ['errors'], path: 'history?tab=failed' },
  // Runs after the palette has closed; a throw or rejection shows up as an error toast
  {
    id: 'sync',
    label: 'Sync now',
    roles: ['Admin'],
    run: async (ctx) => {
      await ctx.api.fetch('/jobs/sync', { method: 'POST' });
      ctx.notify.success('Sync started');
      ctx.navigate(ctx.addon?.path('history') ?? '/');
    },
  },
],
```

A **source** searches something only you know about, such as your own data. `search` receives
the trimmed query, the context and an `AbortSignal`, and returns results, which the shell shows
in a group of their own named after the source `label`:

```ts
'command.sources': [
  {
    id: 'jobs',
    label: 'Jobs',
    minQueryLength: 2,
    search: async (query, ctx, signal) => {
      const { addon, api } = ctx;
      if (!addon) return [];
      const jobs = await readCached(ctx, jobsQuery(api));
      const tokens = searchTokens(query);
      return jobs
        .filter((job) => matchesTokens(tokens, job.name))
        .map((job) => ({
          id: job.id,
          label: job.name,
          description: job.schedule,
          path: addon.path('details', job.id),
          // Only for what needs attention; leave it out for everything that is fine.
          tone: job.failed ? ('destructive' as const) : undefined,
        }));
    },
  },
],
```

Rules:

- **`path` or `run`, never both.** An action or result with both, or neither, is invalid. A
  action like that makes the addon `failed` at load time (see
  [validation](#validation)); a bad result is dropped when it arrives.
- **Action paths are relative to the addon's base path** like nav item paths: `''` is the index
  route, a query string is allowed (`?tab=logs`), and an absolute path or one that climbs out
  with `..` is rejected when the addon loads, so an action cannot point at another addon's page.
- **Result paths are absolute**, because they are checked when they arrive: build them with
  `ctx.addon.path(...)` (each argument is one encoded segment). A result that is malformed or
  leads to another origin is dropped with a console warning (`[commands] <source>: ignoring
invalid result`), the others stay.
- **`ctx.navigate(path)` takes absolute paths of the dashboard only.** There is no current route to
  resolve a relative one against, so it throws. A backslash anywhere in the path has to be encoded.
- **`ctx` is not a hook environment.** `run` and `search` are plain functions called from the
  palette, outside your React tree, so there are no hooks. What they would return is on `ctx`:
  `api`, `notify`, `user`, `queryClient`, `navigate`, `addon` and `isFeatureEnabled(id)` (use it
  instead of `useFeatureEnabled`).
- **Read through the cache.** A search runs after each pause in typing, so fetch with
  `readCached(ctx, options)` and the SDK's [platform queries](#data-fetching-rules) or your own
  `addonQueryKey(ctx.addon.addonId, ...)` keys instead of calling the API per keystroke. It answers from the cache, refreshes
  in the background and never toasts. `searchTokens` and `matchesTokens` match a query word by word.
- **Limits.** `search` is not called for queries shorter than `minQueryLength` (default 2, never
  below 1) and has five seconds; `signal` aborts when the query changes or the time is up, so
  pass it to `fetch`. At most 20 results per source are shown, in the order returned, and ids
  must be unique among them.
- **A failing source is isolated.** If `search` rejects, times out or does not return an array,
  the palette says "<label> could not be searched" and every other group keeps working.
- **`roles` and `order`** apply as everywhere. Actions of runtime-loaded addons appear under "From
  addons", those of packages built into the dashboard under "Actions", and "Go to" lists the
  sidebar's pages. Source groups come last, in registration order. The top row stays selected until
  the user moves the selection. What a runtime-loaded addon contributes carries its name and version as a source tag.
- **A preset that leaves your package out removes its commands and searches** along with its
  pages.

Test `run` and `search` without rendering using `createCommandContext`, see [Testing](#testing).

### `visible`

`visible(context, user)` runs every time the slot renders, after the `roles` check. Return
`false` to hide the item. If it throws, the shell hides the item and logs the error. It is not
a React component, so do not call hooks in it. Widgets, tabs and detail actions have it; a nav item
has no context, so its `visible(user)` gets only the user.

### Error isolation

Every rendered contribution and every addon page has its own error boundary. If your component
throws, only its place shows a calm inline state: "<title> from <addon> failed to render.", a
note that the rest of the page keeps working, a **Try again** button that renders the component again
and a collapsed "Error details" with the error message. If the failure is that the addon's code
could not be downloaded, the button reloads the whole page instead. See
[troubleshooting](troubleshooting.md#a-contribution-crashes).

Example with several points:

```tsx
import {
  defineAddon,
  hasAnyRole,
  type ClusterContext,
  type ServiceContext,
} from '@oakestra/dashboard-sdk';
import { ServerIcon } from 'lucide-react';

function ClusterLoad({ clusterId }: ClusterContext) {
  return <p className="ex:text-sm">Load of cluster {clusterId}</p>;
}

function ServiceLogs({ applicationId, serviceId }: ServiceContext) {
  return (
    <p className="ex:text-sm">
      Logs of service {serviceId} in application {applicationId}
    </p>
  );
}

export default defineAddon({
  contributions: {
    'nav.items': [
      {
        id: 'main',
        label: 'Monitoring',
        path: '',
        icon: ServerIcon,
        roles: ['Admin', 'Infrastructure_Provider'],
      },
    ],
    'cluster.widgets': [{ id: 'load', title: 'Load', component: ClusterLoad }],
    'service.detail.tabs': [
      {
        id: 'logs',
        label: 'Logs',
        component: ServiceLogs,
        // Runs on every render of the slot with the slot context and the current user.
        visible: (_context, user) => hasAnyRole(user, ['Admin', 'Application_Provider']),
      },
    ],
  },
});
```

## Hooks and helpers

All hooks read React context that the shell provides. They only work inside the shell.

| Hook / helper                          | Returns                              | Where it works                      | Description                                                                                                             |
| -------------------------------------- | ------------------------------------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `useOakestraApi()`                     | `OakestraApi`                        | anywhere in the shell               | API client with the user's token. See [The API client](#the-api-client).                                                |
| `useCurrentUser()`                     | `CurrentUser \| null`                | anywhere in the shell               | The logged-in user, `null` when logged out.                                                                             |
| `usePermissions()`                     | `Permissions`                        | anywhere in the shell               | `{ roles, hasRole(role), hasAnyRole(roles) }` for the current user.                                                     |
| `useNotify()`                          | `Notify`                             | anywhere in the shell               | Toasts: `success`, `info`, `warning`, `error`, see [Toasts](#toasts).                                                   |
| `useAddonContext()`                    | `AddonContextValue`                  | addon pages and addon contributions | `{ addonId, version, basePath }` of the addon the component belongs to. `addonId` is the name it is installed under.    |
| `useAddonPath()`                       | `(...segments, options?) => string`  | addon pages and addon contributions | Builds links to the addon's own pages, see below.                                                                       |
| `useAddonBasePath()`                   | `string`                             | addon pages and addon contributions | `basePath` from `useAddonContext()`, for example `/addons/insights`.                                                    |
| `useAddonQueryKey()`                   | `(...parts) => QueryKey`             | addon pages and addon contributions | Builds query keys that start with the addon's name, see [Data fetching rules](#data-fetching-rules).                    |
| `useAddonClient()`                     | `AddonClient`                        | addon pages and addon contributions | JSON client for the addon's own backend, see [Calling your addon's backend](#calling-your-addons-backend).              |
| `useAddonEvents(path, options)`        | `{ status, error }`                  | addon pages and addon contributions | Follows a server-sent event stream of that backend, see [Event streams](#event-streams).                                |
| `useAddonMutation(options)`            | `UseMutationResult`                  | addon pages and addon contributions | `useMutation` with toasts and invalidation built in, see [Data fetching rules](#data-fetching-rules).                   |
| `useAddonApi()`                        | `AddonApi`                           | addon pages and addon contributions | The bare `fetch` below `useAddonClient()`, for answers that are not JSON.                                               |
| `usePlatformPath(id)`                  | `((...args) => string) \| undefined` | anywhere in the shell               | Builds links to the pages of a built-in feature, see below.                                                             |
| `useFeatureEnabled(id)`                | `boolean`                            | anywhere in the shell               | Whether the deployment enables the feature `id` (a built-in module id or addon name), see below.                        |
| `useHostLinks()`                       | `HostLinks`                          | anywhere in the shell               | Links to services next to the dashboard the deployment configures: `{ grafanaUrl? }`. See below.                        |
| `usePreference(name, fallback)`        | `[value, setValue, reset]`           | anywhere in the shell               | A personal setting kept in this browser, see [Data](design.md#data).                                                    |
| `useListParams(options)`               | `ListParams`                         | inside the router                   | Search, filters, sort and page of a collection page in the URL, see below.                                              |
| `useSearchParam(key, fallback)`        | `[value, setValue]`                  | inside the router                   | One search param as state.                                                                                              |
| `useTabParam(ids)`                     | `[tab, setTab]`                      | inside the router                   | The active tab in `?tab=`.                                                                                              |
| `useContributions(point)`              | `ContributionEntry[]`                | anywhere in the shell               | The entries of a data point, see [Reading data points](#reading-data-points-usecontributions).                          |
| `useContributedActions(point, target)` | `ContributedAction[]`                | anywhere in the shell               | The entries of a `*.detail.actions` point, ready for a menu, see [Detail page menus](#detail-page-menus-detailactions). |
| `buildAddonPath(basePath, ...segs)`    | `string`                             | anywhere (plain function)           | What `useAddonPath()` calls, for code without hooks. In a command, `ctx.addon.path(...)` is this with your base path.   |
| `addonQueryKey(addonId, ...parts)`     | `['addon', addonId, ...parts]`       | anywhere (plain function)           | What `useAddonQueryKey()` calls, for code without hooks. In a command, pass `ctx.addon.addonId`.                        |
| `hasAnyRole(user, roles)`              | `boolean`                            | anywhere (plain function)           | `true` if `roles` is empty or missing, or the user has one of them. `false` for `null` user and a non-empty list.       |
| `describeError(error)`                 | `string`                             | anywhere (plain function)           | A sentence for a toast or an inline error, see [The API client](#the-api-client).                                       |

Errors:

- Every hook throws `useHostContext() was called outside
the Oakestra dashboard shell...` when it finds no shell. Inside the shell this means your build
  did not share the SDK. See [troubleshooting](troubleshooting.md#usehostcontext-was-called-outside-the-oakestra-dashboard-shell).
- `useAddonContext()` throws `useAddonContext() can only be used inside UI contributed by an
addon.` outside addon pages and contributions. Nav item icons are rendered outside this
  context, so do not call it in an icon.

`usePlatformPath(id)` links into another feature of the dashboard (`applications`, `infrastructure`,
`users`, `organizations`, `help`, ...). It returns a function like the one of `useAddonPath()`, or `undefined`
in a deployment without that feature. It also follows a feature that
the deployment serves under another path:

```tsx
const applicationPath = usePlatformPath('applications');
return applicationPath ? <Link to={applicationPath(app._id)}>{name}</Link> : name;
```

Only the base path is certain: an addon that replaces a feature may have other pages below it.

`useFeatureEnabled(id)` only says whether the feature is on, from the deployment's [preset](presets.md):
`true` for a built-in or linked module the preset enables (all of them without a preset) and for its
own addons. Use it for anything that is not a link. Addons installed through the addons manager are
not covered by either.

`useHostLinks()` returns the external links of the deployment's runtime config, today
`grafanaUrl` (the shell's `GRAFANA_URL`). Every field is optional, so render the link only when it
is set:

```tsx
const { grafanaUrl } = useHostLinks();
grafanaUrl ? (
  <a href={grafanaUrl} target="_blank" rel="noreferrer">
    Open Grafana
  </a>
) : null;
```

`useAddonPath()` returns `addonPath(...segments: (string | number)[]): string`. Every argument is
one path segment and is URI-encoded, so ids with `/`, `?` or spaces stay one segment and
`useParams()` returns them unchanged. Empty segments are skipped, and `addonPath()` is the base
path itself:

```tsx
const addonPath = useAddonPath();
addonPath(); // '/addons/insights'
addonPath('clusters', cluster._id); // '/addons/insights/clusters/<id>'
addonPath('jobs', 'a/b'); // '/addons/insights/jobs/a%2Fb'
```

Pass segments separately (`addonPath('a', 'b')`): `addonPath('a/b')` is a single segment
`a%2Fb`.

A query string or fragment goes in an options object after the segments (`AddonPathOptions`),
never into a segment, where its `?` would be encoded. `search` is a record (entries that are
`undefined` or `null` are left out), a `URLSearchParams` or a string; `hash` is used as it is,
with or without its `#`. `buildAddonPath` and `ctx.addon.path` take the same argument:

```tsx
addonPath('jobs', { search: { state: 'failed', owner: filter ?? undefined } });
// '/addons/insights/jobs?state=failed'
addonPath(app.id, { search: { tab: 'topology', node: nodeId }, hash: 'graph' });
// '/addons/insights/<id>?tab=topology&node=<node>#graph'
```

`useListParams(options)` keeps the state of a collection page in the URL, each part in its own
search param: the search text (`q`), named filters (a param per name), the sort option (`sort`)
and the page (`page`, 1-based, and `size`). A part at its default is removed from the URL, every
change replaces the history entry, and changing the search, a filter or the sort goes back to the
first page. The result spreads into `DataList` and `FilterChips` as it is:

```tsx
const list = useListParams({ filters: ['status'], defaultSort: 'name' });
const rows = useMemo(
  () => jobs.filter((job) => list.filters.status.value === null || job.status === list.filters.status.value),
  [jobs, list.filters.status.value],
);

<FilterChips label="Status" options={STATUS_OPTIONS} {...list.filters.status} />
<DataList {...list.dataList} label="Jobs" noun="job" data={rows} sortOptions={SORT_OPTIONS} ... />
```

- `filters: ['status']` gives `list.filters.status`: `{ value, onValueChange }`, `null` for
  "All", which removes the param.
- `defaultSort` is the `value` of your first sort option (default `''`, which `DataList` also reads as
  the first option, but then choosing it puts its value in the URL).
- `defaultPageSize` is the first of the list's page sizes: 25 for a list (the default), 12 for
  a `layout="grid"`.
- `params` renames the params (`{ search: 'find', page: 'p' }`) for a page with two lists.
- `list.search` and `list.setSearch` are there for a search box outside a `DataList`.
- `list.filtered` is true while a filter or the search is set, and `list.clearFilters()` clears them all.
  `dataList` carries both, so an empty list says "No results" and offers "Clear filters".

`useListParams`, `useSearchParam`, `useTabParam` and `SlotTabs` write to the URL together, so several
setters in one event handler all apply.

`Notify` methods take `(message: string, options?: { description?: string; id?: string })`. A
toast with the same `id` replaces the previous one instead of adding a new one.

`usePermissions()` returns an object with methods. Call them on the object
(`permissions.hasRole('Admin')`). Destructuring them (`const { hasRole } = usePermissions()`)
works at runtime, but the repository's lint rule `@typescript-eslint/unbound-method` reports it.

Example:

```tsx
import {
  SDK_VERSION,
  useAddonContext,
  useCurrentUser,
  usePermissions,
} from '@oakestra/dashboard-sdk';

export function AboutPage() {
  const { addonId, version, basePath } = useAddonContext();
  const user = useCurrentUser();
  const permissions = usePermissions();

  return (
    <dl className="ex:grid ex:grid-cols-2 ex:gap-1 ex:text-sm">
      <dt>Addon</dt>
      <dd>
        {addonId} {version} at {basePath}
      </dd>
      <dt>SDK of the dashboard</dt>
      <dd>{SDK_VERSION}</dd>
      <dt>User</dt>
      <dd>
        {user?.username} ({permissions.roles.join(', ')}), admin:{' '}
        {String(permissions.hasRole('Admin'))}
      </dd>
      <dt>Organization</dt>
      <dd>{user?.organizationName ?? user?.organization ?? 'none'}</dd>
    </dl>
  );
}
```

The SDK is shared, so `SDK_VERSION` is the version of the running dashboard, not the one you built
with.

## The API client

`useOakestraApi()` returns an `OakestraApi`:

```ts
interface OakestraApi extends OakestraEndpoints {
  readonly baseUrl: string; // system-manager API base URL, no trailing slash
  fetch(path: string, init?: RequestInit): Promise<Response>;
}
```

The endpoint groups come from `@oakestra/api` (`packages/api/src/endpoints`). Every method:

- sends the logged-in user's access token and refreshes it when needed,
- validates the response with Zod models and returns typed data,
- throws an `ApiError` on any failure. `error.message` is a readable sentence; `error.status` is
  the HTTP status (`0` when no response arrived).

Read methods accept `{ signal }` as their last argument. Pass the `signal` from TanStack Query.

| Group               | Methods                                                                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api.applications`  | `list()` (all users, Admin only), `listForUser(userId)` (the user's `_id`, not the name), `get(id)`, `create(sla)`, `update(id, update)`, `delete(id)`                                    |
| `api.services`      | `list()` (Admin only), `listForApplication(applicationId)`, `get(id)`, `create(sla)`, `update(id, sla)` (the backend answers 501 today), `delete(id)`                                     |
| `api.instances`     | `deploy(serviceId)`, `undeploy(serviceId, instanceNumber)`                                                                                                                                |
| `api.clusters`      | `list()`, `listActive()` (clusters that reported in recently)                                                                                                                             |
| `api.users`         | `list()`, `listByOrganization(organizationId)`, `get(username)`, `create(user)`, `update(username, update)`, `delete(username)`, `changePassword(username, change)`, `getRoles(username)` |
| `api.organizations` | `list()`, `create(organization)`, `update(id, organization)`, `delete(id)`                                                                                                                |
| `api.auth`          | `login`, `refresh`, `requestPasswordReset`, `resetPassword`. The shell handles login; addons should not need these.                                                                       |

The backend checks permissions. A call the user may not make fails with `ApiError` (status 401 or
403), so handle errors in the UI.

`describeError(error: unknown): string` from the SDK turns whatever a query or mutation threw into
a sentence to show: the readable message of an `ApiError`, the `message` of any other `Error`, or
`Something went wrong.`. The shell's own pages use the same function.

```tsx
const clusters = useQuery({ ... });
if (clusters.isError) return <p role="alert">{describeError(clusters.error)}</p>;
```

The data types come from the SDK: `Application`, `Service`, `Instance`, `Cluster`, `Organization`,
`User` and `SlaV2`.

```ts
import type { Cluster } from '@oakestra/dashboard-sdk';
```

Schemas and status helpers (`slaV2Schema`, `serviceState`, `instanceState`, ...) are in
`@oakestra/api`. To use them, add it to your `package.json` next to the SDK. It is shared, so they add
nothing to your bundle.

### `api.fetch(path, init)`

For endpoints the groups do not cover. `path` is resolved against `baseUrl` (a leading `/` is
optional). It adds the token and does the same refresh and retry as the typed methods, but it
returns the raw `Response`: it does not throw on HTTP errors and does not validate the body.

```ts
import type { OakestraApi } from '@oakestra/dashboard-sdk';

// For endpoints the typed groups do not cover.
export async function fetchUserRoles(api: OakestraApi, username: string): Promise<unknown> {
  const response = await api.fetch(`/permission/${encodeURIComponent(username)}`);
  if (!response.ok) throw new Error(`GET /permission failed with HTTP ${response.status}`);
  return response.json();
}
```

The API client only talks to the Oakestra system-manager. Your addon's own backend is reached with
`useAddonClient()`, below.

### Calling your addon's backend

`useAddonClient()` is a JSON client for the backend of your addon. It sends the user's token, checks
the answer against a schema and turns every failure into an `ApiError`:

```tsx
import { useAddonClient, useAddonQueryKey } from '@oakestra/dashboard-sdk';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

const runSchema = z.object({ id: z.string(), state: z.string() });

function useRun(id: string) {
  const client = useAddonClient();
  const addonKey = useAddonQueryKey();
  return useQuery({
    queryKey: addonKey('runs', id),
    queryFn: ({ signal }) => client.get(['runs', id], { signal, schema: runSchema }),
  });
}
```

| Method                                  | What it does                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------- |
| `get`, `post`, `put`, `patch`, `delete` | `(path, { query, body, signal, headers, schema })`, resolves to the parsed answer. |
| `request(method, path, options)`        | The same with the method as an argument.                                           |
| `send(method, path, options)`           | The same, but resolves to `{ status, headers, body }`.                             |
| `events(path, options)`                 | The events of one server-sent event stream, see [Event streams](#event-streams).   |
| `stream(path, options)`                 | The raw `Response`, for other streamed bodies.                                     |

- **Paths.** Write an id into an array: `['runs', id, 'log']` is `/runs/<id>/log` with every segment
  encoded, and an empty id, `.` or `..` is refused. A string (`'/runs'`) is used as it is, so it is for
  fixed paths. The backend receives the path exactly as it was sent: `a%2Fb` stays one segment.
- **`query`** takes an object; `undefined`, `null` and `''` are left out, an array repeats the key.
- **`schema`** is any Standard Schema, such as a `zod` schema. The result has its output type.
- **Errors.** `error.message` is readable, `error.status` the HTTP status (`0` when no response
  arrived), `error.code` and `error.fieldErrors` come from the backend's answer, see
  [Error bodies](#error-bodies). An answer that does not match the schema is an error too.
- **A 401 of your backend** is an ordinary error. It is not refreshed or retried, and it does not end
  the user's session.

`useAddonApi()` is the bare `{ baseUrl, fetch }` underneath, for a body that is not JSON (a file, an
image). Its `fetch(path, init?)` adds the token, returns the raw `Response` and does not throw on an
HTTP error status.

Both only reach `/addon-assets/<name>/api/...`. A path that leaves it is rejected before a request goes
out, and the dashboard's nginx answers 400 for `..` segments.

#### Event streams

`useAddonEvents()` follows a server-sent event stream for as long as the component is mounted:

```tsx
import { useAddonEvents } from '@oakestra/dashboard-sdk';
import { Page, StatusBadge, humanizeState } from '@oakestra/ui';
import { useState } from 'react';
import { useParams } from 'react-router';
import { z } from 'zod';

const eventSchema = z.object({ state: z.string() });

export function RunPage() {
  const { runId = '' } = useParams();
  const [state, setState] = useState<string>();
  const { status, error } = useAddonEvents(['runs', runId, 'events'], {
    schema: eventSchema,
    onEvent: ({ data }) => setState(data.state),
    enabled: runId !== '',
  });

  return (
    <Page title="Run" meta={status === 'live' ? <StatusBadge tone="info">Live</StatusBadge> : null}>
      <p>{humanizeState(state)}</p>
      {status === 'closed' && error ? <p role="alert">{error.message}</p> : null}
    </Page>
  );
}
```

- `status` is `connecting`, `live`, `reconnecting` or `closed`, `error` says why it is not live.
- A lost connection is opened again after 1 second, then with growing waits up to 30 seconds, or
  after the time in the server's `retry:`. It resumes after the last event (`Last-Event-ID`).
- It closes for good on a 4xx answer (except 408 and 429), a 204, data that does not match `schema`,
  and an `onEvent` that throws.
- Another `path` or `query` starts a new stream, `enabled: false` closes it.
- `lastEventId` is the event to start after. It is read when a stream opens and does not reconnect
  an open one.
- `data` is the parsed JSON, or the text when it is not JSON. For a stream of plain text pass
  `parse: 'text'`, otherwise a chunk like `1.0` or `true` arrives as a number or a boolean.

To show what happened before and then follow it, load the history first and start the stream after its
last event. Here the events go into the cached history, so the page has one list, and a visitor who
comes back continues where it ended:

```tsx
import { useAddonClient, useAddonEvents, useAddonQueryKey } from '@oakestra/dashboard-sdk';
import { LogViewer, QueryState } from '@oakestra/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { z } from 'zod';

const lineSchema = z.object({ text: z.string() });
const historySchema = z.object({ lines: z.array(lineSchema), last_event_id: z.string() });

export function RunLog({ runId }: { runId: string }) {
  const client = useAddonClient();
  const addonKey = useAddonQueryKey();
  const queryClient = useQueryClient();
  const historyKey = addonKey('run-log', runId);

  const history = useQuery({
    queryKey: historyKey,
    queryFn: ({ signal }) => client.get(['runs', runId, 'log'], { schema: historySchema, signal }),
    // The stream keeps it up to date.
    staleTime: Infinity,
  });

  // A busy run sends many events at once, and one refetch every half second is enough.
  const refresh = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(refresh.current);
      refresh.current = undefined;
    },
    [runId],
  );

  useAddonEvents(['runs', runId, 'events'], {
    schema: lineSchema,
    enabled: history.isSuccess,
    lastEventId: history.data?.last_event_id,
    onEvent: ({ data, id }) => {
      queryClient.setQueryData<z.infer<typeof historySchema>>(
        historyKey,
        (log) => log && { lines: [...log.lines, data], last_event_id: id },
      );
      refresh.current ??= setTimeout(() => {
        refresh.current = undefined;
        void queryClient.invalidateQueries({ queryKey: addonKey('runs') });
      }, 500);
    },
  });

  return (
    <QueryState query={history} errorTitle="Could not load the log">
      {({ lines }) => (
        <LogViewer label="Run log" text={lines.map((line) => line.text).join('\n')} />
      )}
    </QueryState>
  );
}
```

The key of the history is not below the one that is refreshed, or each refresh would load the history
again.

For a stream that answers one request, such as a chat reply, iterate `client.events()` instead. It
opens one connection and never reconnects:

```ts
const reply = client.events('/chat', { method: 'POST', body: { question }, signal, parse: 'text' });
for await (const { data } of reply) {
  if (data !== '[DONE]') append(data);
}
```

Have the backend send a comment or ping every 15 to 30 seconds. A connection that stays silent is
closed, by your container's nginx after 5 minutes (`proxy_read_timeout` in the `create-addon` template)
and by the dashboard's after 6, and a proxy in front of the dashboard may be less patient.

WebSocket connections to `/addon-assets/<name>/api/...` are forwarded too, with the same limits.
The SDK has no helper for them, and a browser cannot send the user's token with one, so the backend
has to authenticate it another way.

#### What the backend has to do

- **Trust model.** Addon code runs on the dashboard's origin, so the path check guards against
  mistakes and is not a sandbox. Your backend receives the user's full Oakestra token, not one
  scoped to your addon. Never log or store it, and do not forward it anywhere except to the
  system-manager.
- **Validate the token.** The shell and your nginx do not. Your backend has no signing key, so it
  asks the system-manager: `GET <API_URL>/user/<sub>` with the same `Authorization: Bearer <token>`
  header (`sub` is the username claim; that endpoint only answers for the caller). 200 confirms the
  user, 401 means the token is invalid or expired.
- **Time.** The same limits apply to an ordinary request: without an answer after 5 minutes it fails
  with a 504 ("The pools backend took too long to answer."). For work that can take longer, stream the
  answer, or answer 202 with an id at once and let the page poll for the result.
- **Sizes.** The dashboard's nginx accepts request bodies up to 32 MiB on this path and answers 413
  above that. Your container sets the effective limit below it (`client_max_body_size`, 1 MiB in the
  `create-addon` template).
- **Headers.** The dashboard's nginx serves the answers with `Content-Security-Policy:
default-src 'none'; sandbox`, `Content-Disposition: attachment` and `nosniff`, because they come
  from the dashboard's origin. The client ignores these; they only stop a response opened in a tab
  from running as a page. An `attachment; filename="report.csv"` of your backend is kept.

#### Error bodies

Answer a failed request with a 4xx or 5xx status and this JSON:

```json
{
  "message": "The pool could not be saved.",
  "code": "invalid_pool",
  "fieldErrors": {
    "name": "Already taken.",
    "nodes.0.address": ["Not an IP address."]
  }
}
```

- `message` is a sentence for the user. It becomes `error.message`, which toasts and error states show.
- `code` is for your own code, to tell failures apart. It becomes `error.code`.
- `fieldErrors` maps a field to a message or a list of messages. Write nested fields with dots and list
  entries with their index. A form of `@oakestra/ui/form` shows each message on its field, see
  [Server errors](forms.md#server-errors).

`message` is enough when no field is to blame. The client reads some other formats too, for backends
that have one already:

- the same fields inside `error`, with the field errors in `error.details`,
- a list of `{ path, message }` instead of the map, in `fieldErrors`, `errors` or `details`, directly or
  under a key (`{ "details": { "problems": [...] } }`). `field` or `loc` work for `path` and `msg` for
  `message`. An entry without a path is an error of the whole request, under `''`,
- the validation errors of FastAPI (`detail`) and flask-smorest (`errors`).

#### The nginx of your container

The nginx config of your UI container passes `/api/` on to the backend. These are the parts the
`create-addon` template ships for it (`docker/default.conf.template`); they are inactive until
`API_UPSTREAM` is set:

```nginx
# The path below /api as the browser sent it, so that an encoded slash in an id survives.
map $request_uri $api_path {
  default "";
  "~^/api(?<api_raw_path>/.*)$" $api_raw_path;
}
map $http_upgrade $connection_upgrade {
  default upgrade;
  '' close;
}

server {
  # ...
  location /api/ {
    resolver ${NGINX_LOCAL_RESOLVERS} valid=10s;
    set $api_upstream "${API_UPSTREAM}";   # e.g. http://my-addon-api:8000, may end in a path, not in a slash
    if ($api_upstream = "") { return 404; }
    if ($api_path = "") { return 400; }
    client_max_body_size 1m;               # raise for larger uploads, the dashboard allows 32m
    proxy_pass $api_upstream$api_path;     # without /api
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # Server-sent events: nginx must not hold them back, here and in the dashboard.
    proxy_buffering off;
    add_header X-Accel-Buffering no always;
    proxy_read_timeout 300s;

    add_header Cache-Control "no-store" always;
  }
}
```

Render the file with the nginx image's templates: copy it to
`/etc/nginx/templates/default.conf.template` and set `NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1` and
`API_UPSTREAM` (define it as empty in the image for a UI-only addon). If your
backend serves below a path, put it at the end: `http://my-addon-api:8000/admin` turns `/api/pools`
into `/admin/pools`, and `http://my-addon-api:8000/api` keeps the prefix.

During development, `oakestraAddon({ backend })` does the same, see
[the backend during development](packaging.md#the-backend-during-development). In tests, `backend`
of `renderInHost` and `renderAddon` answers the requests, see
[the fake backend](testing.md#the-fake-backend).

## Users and roles

```ts
interface CurrentUser {
  readonly username: string; // the token's `sub` claim
  readonly roles: readonly Role[];
  readonly organization: string | null; // organization id (the token's `organization` claim)
  readonly organizationName?: string; // name entered at login; 'root' when none was given
}
```

`organization` is an id. Users who log in without an organization get the id of the built-in
`root` organization. `CurrentUser` has no user `_id`; call `api.users.get(username)` if you need
it (for example for `api.applications.listForUser`).

Roles (`KnownRole`): `Admin`, `Organization_Admin`, `Application_Provider`,
`Infrastructure_Provider`. The `Role` type also accepts any other string, for roles the backend
may add later.

| Mechanism                          | Scope                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------- |
| `roles` on a contribution          | Hides nav items and sub-items, widgets, tabs                           |
| `roles` on a route                 | Shows "Access denied" instead of the page                              |
| `visible(context, user)`           | Hides widgets, tabs and detail actions; nav items with `visible(user)` |
| `usePermissions()`, `hasAnyRole()` | Your own checks in components                                          |

Hiding a nav item does not protect its page: the URL still works. Put the same `roles` on the
route, and the shell shows its "Access denied" page (the one core pages use) to everyone else.
A route's `roles` also cover its children:

```tsx
routes: [
  { index: true, Component: OverviewPage },
  // Both `admin/users` and `admin/audit` are for administrators only.
  {
    path: 'admin',
    roles: ['Admin'],
    children: [
      { path: 'users', Component: UsersPage },
      { path: 'audit', Component: AuditPage },
    ],
  },
],
```

For finer checks inside a page (a button only admins see), use `usePermissions()`.

These checks only shape the UI. The backend enforces permissions.

## Data fetching rules

The shell and all addons share **one** TanStack Query `QueryClient`, so:

- **Namespace your keys** with `useAddonQueryKey()`. A plain key like `['clusters']` could collide
  with the shell or another addon and show the wrong data. A query that a command reads as well is a
  function of the addon's name, because hooks do not work there:

  ```ts
  export const jobsQuery = (addonId: string, client: AddonClient) =>
    queryOptions({ queryKey: addonQueryKey(addonId, 'jobs'), queryFn: () => client.get('/jobs') });
  ```

- **Defaults** come from the shell: queries are fresh for 10 seconds (`staleTime: 10_000`), and a
  failed query is retried once, except for HTTP 4xx errors. Mutations are not retried.
- **Mutation errors toast automatically.** Every failed mutation shows an error toast. Set
  `meta: { errorMessage: '...' }` for the toast title, or `meta: { silent: true }` if your
  component shows the error itself (for example a form).
- **Query errors toast only on refetch.** If a query has no data yet, nothing toasts: render the
  error inline (`isError`, with a retry button). If a background refetch fails while data is on
  screen, the shell toasts. `meta: { silent: true }` (or `meta.errorMessage` for the title)
  works for queries too. A query is silent only if every mounted component that uses it says so, so a
  silent badge does not mute the page next to it. On a page with a silent, polled query, use
  `<QueryState staleNotice>` to say that the data is old.
- Session errors (the login expired) never toast; the shell sends the user to the login page.
- Requests go out even when the browser reports that it is offline, because the dashboard may run in
  a local network without internet.

The `meta` fields are typed, so a misspelled one is a type error.

To follow something that changes by itself, poll with `refetchInterval`. Given a function, it can ask
often while something is under way and rarely otherwise:

```tsx
import { isApiError, useAddonClient, useAddonQueryKey } from '@oakestra/dashboard-sdk';
import { useQuery } from '@tanstack/react-query';

const FAST_MS = 3_000;
const SLOW_MS = 15_000;

export function usePool(poolId: string) {
  const client = useAddonClient();
  const addonKey = useAddonQueryKey();
  return useQuery({
    queryKey: addonKey('pools', poolId),
    queryFn: ({ signal }) => client.get(['pools', poolId], { schema: poolSchema, signal }),
    refetchInterval: ({ state }) => {
      // Deleted. It will not come back, so stop asking.
      if (isApiError(state.error) && state.error.status === 404) return false;
      return state.data?.state === 'starting' ? FAST_MS : SLOW_MS;
    },
  });
}
```

Polling pauses while the browser tab is in the background, and other errors do not stop it.

`useAddonMutation()` has these rules built in:

```tsx
import { useAddonMutation, useAddonQueryKey } from '@oakestra/dashboard-sdk';

const addonKey = useAddonQueryKey();
const remove = useAddonMutation({
  mutationFn: (id: string, client) => client.delete(['pools', id]),
  errorMessage: 'Could not delete the pool', // false when the component shows the error itself
  success: 'Pool deleted',
  invalidate: [addonKey('pools')],
});
```

- `mutationFn` gets the variables and the client of `useAddonClient()`.
- `invalidate` lists the key prefixes that changed. The mutation stays pending until they are fetched
  again.
- `success` is a text or a function of the result. The function may also return
  `{ message, description, action }`, see [Toasts](#toasts).
- `sensitive: true` is for a password, a token or a one-time secret in the variables or the result.
  Both leave the shared cache as soon as the mutation has settled, and `data`, `error` and `variables`
  are cleared too, so take the result from `onSuccess` or `mutateAsync`. It does not
  protect the secret from other addons on the page.

For the system-manager's API, or with special needs, use TanStack Query's own `useMutation`:

```tsx
import {
  platformQueryKeys,
  useNotify,
  useOakestraApi,
  type ServiceContext,
} from '@oakestra/dashboard-sdk';
import { Button } from '@oakestra/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';

export function ScaleUpTab({ serviceId }: ServiceContext) {
  const api = useOakestraApi();
  const notify = useNotify();
  const queryClient = useQueryClient();

  const deploy = useMutation({
    mutationFn: () => api.instances.deploy(serviceId),
    // Title of the error toast the shell shows when this fails.
    meta: { errorMessage: 'Could not request an instance' },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: platformQueryKeys.services() });
      notify.success('Instance requested', { description: 'The scheduler places it shortly.' });
    },
  });

  return (
    <Button pending={deploy.isPending} onClick={() => deploy.mutate()}>
      Add an instance
    </Button>
  );
}
```

Invalidate your own keys. The shell's query keys are not part of the SDK contract, with one
exception: the **platform queries** the SDK exports, which the shell uses itself. Use them instead
of fetching the same data under your own key, so the page shares the shell's cache entry and poll:

| Export                                               | Data                                                                                                                                                                                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clustersQuery(api)`                                 | `GET /clusters/`, every cluster, polled every `CLUSTER_REFETCH_MS` (30s). Add `select` for one.                                                                                                             |
| `profileQuery(api, username)`                        | `GET /user/{name}` of the current user (`useCurrentUser().username`), the only source of `_id`.                                                                                                             |
| `applicationsQuery(api, userId)`                     | The applications of one user (`userId` is the `_id` from `profileQuery`).                                                                                                                                   |
| `applicationQuery(api, id)`, `serviceQuery(api, id)` | One application, one service with its instances. For the owner only, Admins included; anyone else gets a 404.                                                                                               |
| `servicesByApplicationQuery(api, applicationId)`     | The services of one application.                                                                                                                                                                            |
| `allApplicationsQuery(api)`                          | `GET /applications/`, every application. Admin only; pages of other users' applications stay out of reach.                                                                                                  |
| `allServicesQuery(api)`                              | `GET /services/`, every service. Admin only.                                                                                                                                                                |
| `usersQuery(api)`, `organizationsQuery(api)`         | Every user, every organization with its members. Admin only.                                                                                                                                                |
| `platformQueryKeys`                                  | Their keys (`all`, `clusters()`, `user(username)`, `applications()`, `services()`, ...), for `invalidateQueries`. A change to an application or its services invalidates `applications()` and `services()`. |

```tsx
const clusters = useQuery(clustersQuery(useOakestraApi()));
```

Two helpers for the cache:

- `seedFromLists(queryClient, listKey, match)`: spread it into the options of a detail query, and a page
  reached from a list shows the entry of the list at once while it fetches.
- `invalidateAfterDelete(queryClient, { id, deleted, refresh })`: after deleting something, takes it
  out of the cached lists and refreshes them, without fetching the deleted thing again while its page
  is still open.

### Toasts

`useNotify()` returns `success`, `info`, `warning` and `error`, each `(message, options?)`:

- `description` is a second line.
- `id` names the toast. The next one with the same id takes its place.
- `action: { label, onClick }` adds a button, and the toast stays for 10 seconds instead of 4. Use it
  for the obvious next step, and keep that step reachable on the page, because the toast goes away.

`success` of `useAddonMutation()` takes the same parts, so a toast about a new record can link to it:

```tsx
const navigate = useNavigate();
const addonPath = useAddonPath();
const start = useAddonMutation({
  mutationFn: (workflow: string, client) =>
    client.post(['workflows', workflow, 'runs'], { schema: runSchema }),
  errorMessage: 'Could not start the run',
  success: (run) => ({
    message: 'Run started',
    description: 'The first results take about a minute.',
    action: { label: 'Open run', onClick: () => void navigate(addonPath('runs', run.id)) },
  }),
});
```

## `@oakestra/ui`

`@oakestra/ui` is the dashboard's component library: shadcn/ui components on Radix, styled with
Tailwind CSS v4. It is a shared singleton, so your addon uses the shell's copy and its components
look and behave the same. The full list is in `packages/ui/src/index.ts`. Storybook shows all of
them: `pnpm storybook` (port 6006).

The [component catalogue](components.md) lists every export by purpose.

**Root entry** (`@oakestra/ui`), always loaded:

| Kind               | Components                                                                                                                                                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Composites         | `Page`, `QueryState`, `LogViewer`, `OptionSelect`, `SectionCard`, `StatCard`, `StatGroup`, `StatusBadge`, `StatusDot`, `EmptyState`, `ConfirmDialog`, `InspectorPanel` (+ `InspectorSection`), `FactList` (+ `Fact`)                         |
| Layout and content | `Card` (+ `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`), `Tabs`, `Accordion`, `Collapsible`, `Separator`, `ScrollArea`, `Table`, `Skeleton`, `Badge`, `Avatar`, `Alert`, `Progress`, `Breadcrumb` |
| Forms              | `Button`, `Input`, `Textarea`, `Label`, `Field` (+ `FieldLabel`, `FieldError`, ...), `Checkbox`, `RadioGroup`, `Select`, `Switch`, `Toggle`, `ToggleGroup`                                                                                   |
| Overlays           | `Dialog`, `AlertDialog`, `Sheet`, `Popover`, `Tooltip`, `DropdownMenu`                                                                                                                                                                       |
| Helpers            | `cn` (class name merge), `copyText`, `useIsMobile`, the format helpers                                                                                                                                                                       |

`StatusBadge` and `StatCard` take a `tone`: `success` (healthy), `warning` (degraded), `info` (in
progress), `destructive` (failed), `neutral` (inactive or unknown). Pick the tone by meaning, not
by color.

Keep healthy states neutral and use color for abnormal ones. `StatusBadge` shows each tone with its
own shape (disc, triangle, square, ring, dash), and only `warning` and `destructive` get a fill.
`StatCard` colors its value only for those two, so pass `tone` for an abnormal number (a non-zero
failure count) and leave it off otherwise. Do not wrap icons in tinted boxes, and write labels in
sentence case ("Failed services", not "FAILED SERVICES"). Use `StatGroup` only on your own pages
with several related `StatCard`s; a `stat` widget renders a single `StatCard`.

`InspectorPanel` shows the details of a selected item, such as the `inspector` of a `FlowGraph`:
`kind`, `title`, a `status` slot and a close button (`onClose`) in the header, a body that scrolls
on its own and an optional `footer` for the main action. Group the body with `InspectorSection`
and list label and value pairs with `FactList` and `Fact` (a `Fact` without a value is left out).

**Subpath entries**, each a separate shared chunk that is only downloaded by pages that import it:

| Import                          | Contents                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@oakestra/ui/chart`            | `TimeSeriesChart`, `ChartCard`, `seriesColor`, `assignSeriesColors`, `useSeriesColors`, `useChartColors` (Recharts loads only when a chart renders)                                                                                                                                                   |
| `@oakestra/ui/chart-primitives` | For charts of your own design: `ChartContainer`, `ChartTooltip`, `ChartTooltipContent`, `ChartLegend`, `ChartLegendContent`, `ChartStyle`, `type ChartConfig`, and the Recharts parts `LineChart`, `AreaChart`, `BarChart`, `Line`, `Area`, `Bar`, `XAxis`, `YAxis`, `CartesianGrid`, `ReferenceLine` |
| `@oakestra/ui/form`             | `useSchemaForm`, `SettingsForm`, `FormDialog` and the bound fields, see [Forms and settings](forms.md)                                                                                                                                                                                                |
| `@oakestra/ui/combobox`         | `Combobox`, a drop-down with a search                                                                                                                                                                                                                                                                 |
| `@oakestra/ui/chat`             | `MessageList`, `Composer`, see [Chats](design.md#chats)                                                                                                                                                                                                                                               |
| `@oakestra/ui/data-table`       | `DataList`, `DataTable`, `createDataTableColumnHelper`, types `CollectionMore`, `DataTableColumnDef`, `DataTableColumnMeta`, `DataTableProps` (TanStack Table v9)                                                                                                                                     |
| `@oakestra/ui/command`          | `Command`, `CommandDialog`, `CommandInput`, `CommandList`, `CommandItem`, ... (cmdk)                                                                                                                                                                                                                  |
| `@oakestra/ui/map`              | `Map`, `MapMarker`, `MarkerTooltip`, `MapControls`, `MapGeoJSON`, `useMap`, ... (MapLibre GL)                                                                                                                                                                                                         |
| `@oakestra/ui/location-map`     | `LocationMap`, `toMapLocation` (markers and radius circles; MapLibre loads only when a map renders)                                                                                                                                                                                                   |
| `@oakestra/ui/flow`             | `FlowGraph`, `LazyFlowGraph`, types `FlowNode`, `FlowEdge`, `FlowGraphProps` (nodes and edges laid out automatically; React Flow loads only when a graph renders)                                                                                                                                     |

For values over time use `TimeSeriesChart`, see [Charts](design.md#charts). Build any other chart from
`@oakestra/ui/chart-primitives`, never from `recharts` directly:

```tsx
import {
  CartesianGrid,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  Line,
  LineChart,
  XAxis,
  type ChartConfig,
} from '@oakestra/ui/chart-primitives';

const config = { jobs: { label: 'Jobs', color: 'var(--chart-1)' } } satisfies ChartConfig;

export function JobsChart({ data }: { data: { day: string; jobs: number }[] }) {
  return (
    <ChartContainer config={config} className="ex:h-48 ex:w-full">
      <LineChart data={data}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Line dataKey="jobs" stroke="var(--color-jobs)" dot={false} />
      </LineChart>
    </ChartContainer>
  );
}
```

`DataTable` notes: `label` is required (accessible name), `data` may be `undefined` while
loading, `loading` shows skeleton rows, `onRowClick` makes rows clickable, column
`meta: { numeric: true }` right-aligns numbers. Sorting, search and paging are built in.

Never import a deep path such as `@oakestra/ui/src/components/button`. It would bypass the
shared singleton and give your addon a second copy of the component and its React context.

## Testing

This section lists the helpers; [Testing](testing.md) shows how to use them.

`@oakestra/dashboard-sdk/testing` renders an addon or a component with everything the shell provides,
so what uses the SDK hooks can be tested without the shell. It is for test files only: lint
rejects it in addon runtime code, and it is not a shared dependency. It needs
`@testing-library/react` (an optional peer dependency of the SDK) and `@testing-library/dom`
(its peer), `vitest` or any other runner,
and a DOM environment such as jsdom.

| Helper                                             | What it does                                                                             |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `checkAddon(definition)`                           | Throws one error with every problem of the definition.                                   |
| `renderAddon(definition, options)`                 | Opens a page of the whole addon, with its routes, roles and breadcrumbs.                 |
| `renderInHost(ui, options)`                        | Renders one component.                                                                   |
| `createFakeBackend(routes)`                        | Answers for the addon's own backend. `json`, `deferred` and `eventStream` build answers. |
| `createCommandContext(options)`                    | The context of a command, to call `run` and `search` directly.                           |
| `createMemoryPreferenceStore()`, `preferenceKey()` | A store for the `preferences` option, and the key a value is kept under.                 |

```tsx
import { renderInHost } from '@oakestra/dashboard-sdk/testing';
import { screen } from '@testing-library/react';

it('shows the cluster names', async () => {
  const { notify } = renderInHost(<ClusterList />, {
    user: { username: 'alice', roles: ['Application_Provider'] }, // null renders logged out
    api: { clusters: { list: async () => [{ cluster_name: 'edge-1' }] as Cluster[] } },
    addon: { addonId: 'example' }, // defaults to test-addon; basePath becomes /addons/example
    route: '/addons/example/details/1', // optional, defaults to the base path
    path: '/addons/example/details/:itemId', // optional route pattern, makes useParams() work
  });
  expect(await screen.findByText('edge-1')).toBeTruthy();
  expect(notify.calls).toEqual([]);
});
```

`renderInHost` wraps the element in a fresh `QueryClient` (retries off, and the shell's toast
policy reporting to `notify`), a memory data router (so `useMatches`, `useBlocker` and friends work
like in the shell), `HostContext` and `AddonContext`, and returns the Testing Library result plus
`user`, `api`, `notify`, `queryClient`, `host`, `addon`, `crashes` and `leaveGuard`.

The components of `@oakestra/ui` need no provider of your own: links (`PageLink`, `TabNavLink`) go
through the test's router and a `Tooltip` works as it is. An addon without `@oakestra/ui` can use the
same helpers.

Because the toast policy is the shell's, `notify.calls` shows what a user would see: a failed
mutation toasts once with its `errorMessage` (none with `errorMessage: false` or `meta.silent`), a
failed query only when a refetch fails while data is shown. A component that also calls
`notify.error` in `onError` shows two calls, as it would show two toasts in the shell.

- `path` is the route pattern the element is rendered under. Without it the element matches `*`
  and `useParams()` is empty. `route` and `path` are read once; navigate with links or `useNavigate`
  afterwards.
- `api` is a partial `OakestraApi`: give only the endpoints the component calls. Calling anything
  else throws `api.<group>.<method>() was called, but this test did not mock it`.
- `contributions` fills the slots the component hosts with `<Slot>`. It is written and validated like
  `AddonDefinition.contributions`, with relative paths; roles, `visible` and `order` are applied.
  Without it every `<Slot>` renders its `empty`. `SlotTabs`, `useContributions` and
  `useContributedActions` read the same list.
- `onCrash` says what happens when a contribution throws while rendering: `'throw'` (the default)
  passes the error on to the test, `'isolate'` shows an alert like the dashboard and adds
  `{ label, error }` to `crashes`.
- `notify` records its calls (`notify.calls`, `{ level, message, options? }`; `notify.clear()`),
  independent of the test runner. `options.action.onClick()` presses the button of a toast.
- `leaveGuard.active` is `true` while the page has unsaved changes, when the dashboard would ask before
  leaving. The test host does not ask.
- `contributionSource` is `{ remote, displayName, version }`, what the `source` argument of a
  `<Slot render>` receives for the addon under test. Use it to test how a page marks a
  runtime-loaded addon; by default none of them are set, like a package built into the dashboard.
- `features` lists the features `useFeatureEnabled()` and `usePlatformPath()` report as enabled.
  Without it every feature counts as enabled. The path of a feature is `/<id>`.
- `links` is what `useHostLinks()` returns, e.g. `{ grafanaUrl: 'https://grafana.example' }`.
  Without it there are no links.
- `backend` answers `useAddonClient()` and `useAddonApi()`: a `createFakeBackend(...)`, or a plain
  `(request: Request) => Promise<Response>`. Without it every request rejects with a hint naming
  the route to declare.

### A fake backend

`createFakeBackend(routes, options?)` is an in-memory stand-in for your addon's own backend. Routes
are a method and a path below the addon's API root (`/addon-assets/<addon>/api`), with `:name`
params:

```tsx
import { createFakeBackend, deferred, json, renderInHost } from '@oakestra/dashboard-sdk/testing';

const backend = createFakeBackend({
  'GET /pools': ({ query }) => json(pools.filter((pool) => pool.status === query.get('status'))),
  'POST /pools': ({ body }) => json({ id: 'p-2', ...(body as object) }, { status: 201 }),
  'DELETE /pools/:id': ({ params }) =>
    params.id === 'p-1' ? undefined : json({}, { status: 404 }),
});
renderInHost(<PoolsPage />, { addon: { addonId: 'pools' }, backend });
// ...
expect(backend.calls).toContainEqual({ method: 'DELETE', path: '/pools/p-1' });
```

- A handler gets `{ method, path, params, query, body, headers, request }`; `body` is the parsed
  JSON (or the text). It returns a `Response` (`json(data, init?)` builds one), any other value
  (sent as JSON, 200) or nothing (204), and may be async.
- `backend.calls` lists every request as `{ method, path, body? }`, the path with its query
  string. `backend.use({ 'GET /pools': () => json({ message: 'down' }, { status: 503 }) })`
  overrides routes for the rest of the test; `backend.reset()` drops overrides and calls.
- A request without a route answers 404 with `{ message: 'No fake route for GET /pool. Declared
routes: ...' }` and logs the same warning, so a misspelled path shows in the page's error.
  `{ onUnmatched: 'silent' }` turns the warning off.
- `deferred<T>()` is a promise with `resolve` and `reject`. Return `answer.promise` from a handler
  to assert the pending state, then `answer.resolve(json(...))`. Aborted requests reject.

`createCommandContext(options)` builds the `CommandContext` a command gets, so `run` and `search`
can be called directly, without rendering. It takes `user`, `api`, `addon`, `features` and
`queryClient`, and records `notify` calls and every path passed to `navigate` (`ctx.navigations`).
Like the shell, its `navigate` throws for a relative path:

```ts
import { createCommandContext } from '@oakestra/dashboard-sdk/testing';

const ctx = createCommandContext({
  addon: { addonId: 'jobs' },
  api: { clusters: { list: async () => clusters } },
});
const results = await jobsSource.search('edge', ctx, new AbortController().signal);
expect(results[0]?.path).toBe('/addons/jobs/details/job-1');
```

For your own render function there are smaller pieces: `createTestHost(options)` returns the
context values (`host`, `addon`, `user`, `api`, `notify`, `route`, `path`, `sources`, `onCrash`,
`crashes`, `leaveGuard`), `TestHostProvider` renders them
(`<TestHostProvider testHost={...} queryClient={...}>`), and `createMockApi(partial)`,
`createNotifyRecorder()` and `createTestQueryClient(notify?)` build the parts (with `notify` the
client applies the shell's toast policy).

No `vitest.config.ts` is needed: `oakestraAddon()` gives Vitest jsdom, `css: false` and the SDK's
setup file (`@oakestra/dashboard-sdk/testing/setup`: jest-dom matchers, cleanup, jsdom gaps), see
[build configuration](packaging.md#build-configuration). The example addon's `src/index.test.tsx` and
`src/widgets/widgets.test.tsx` and the `create-addon` template's tests are working samples.

## What an addon may import

Addons are built and deployed separately from the shell, so they can only use what exists at
runtime. The addon preset of `@oakestra/eslint-config` (`addon()` from
`@oakestra/eslint-config/addon`, see [Linting](packaging.md#linting)) enforces this; the
repository lints its own `addons/*` with it:

| Import                                                                                                                                                   | Allowed?                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Your own files (inside `addons/<your-addon>/`)                                                                                                           | Yes                                                                             |
| `@oakestra/dashboard-sdk`                                                                                                                                | Yes, except the [host-only names](#host-only-names)                             |
| `@oakestra/dashboard-sdk/vite`                                                                                                                           | `vite.config.ts` and `vitest.config.ts` only                                    |
| `@oakestra/dashboard-sdk/testing`                                                                                                                        | Test files only (`*.test.ts(x)`)                                                |
| `@oakestra/dashboard-sdk/host`, `/federation`, `/style-check`                                                                                            | No (shell internals; `oakestraAddon()` sets up federation; the lint rules' own) |
| `@oakestra/ui` and its entries `/form`, `/chart`, `/chart-primitives`, `/data-table`, `/combobox`, `/chat`, `/command`, `/map`, `/location-map`, `/flow` | Yes, except the [host-only names](#host-only-names)                             |
| `@oakestra/ui/addon-theme.css`, `@oakestra/ui/theme.css` (and other `@oakestra/ui/*.css`)                                                                | Yes                                                                             |
| `@oakestra/api`                                                                                                                                          | Yes, except the client factories (`createOakestraApi`, `createJsonClient`, ...) |
| Any other `@oakestra/*` package, any `@oakestra/*/src/...` path                                                                                          | No                                                                              |
| Files of the shell or of another addon                                                                                                                   | No                                                                              |
| Third-party npm packages                                                                                                                                 | Not restricted by lint. See below.                                              |

Third-party packages:

- `react`, `react-dom`, `react-router` and `@tanstack/react-query` are shared singletons. Your
  addon uses the shell's copies (React 19, React Router 8, TanStack Query 5). Import
  `react-router`, never `react-router/dom`.
- Anything else (for example `lucide-react` or a date library) is bundled into your addon. That
  is fine for stateless libraries. A library that needs a React provider from the shell does not
  work, because the shell's providers belong to its own copy.

### Host-only names

Some exports of the two root entries exist for the dashboard itself. The lint preset reports them, in
tests too, and names what to use instead:

| Names                                                                                               | Use instead                                                                  |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| SDK: `useHostContext`, `HostContext`, `HostContextValue`, `AddonContext`, `SlotRendererContext`     | The hook for what you need. In tests `renderInHost` or `renderAddon`.        |
| SDK: `ContributionHostContext`, `ContributionHost`, `ContributionSnapshot`, `ContributionViewProps` | `<Slot>`, `SlotTabs`, `useContributions`                                     |
| SDK: `createMemoryPreferenceStore`, `preferenceKey`, `PreferenceStore`                              | `usePreference()`. Tests import them from `@oakestra/dashboard-sdk/testing`. |
| ui: `Sidebar` and its parts, `useSidebar`                                                           | `nav.items`, and `TabNav` or `Tabs` inside a page                            |
| ui: `toast`, `Toaster`                                                                              | `useNotify()`                                                                |
| ui: `PageChromeProvider`, `PageChrome`                                                              | `<Page title>`, `UnsavedChangesGuard`                                        |
| ui: `setMapWorkerUrl`, `setMapStyles`, `DEFAULT_MAP_STYLES`                                         | Nothing, the deployment configures the maps                                  |

## Other exports

The SDK also exports these. Most addons do not need them.

| Export                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Description                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `SDK_VERSION`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Version of the SDK of the running dashboard.                                                         |
| `EXTENSION_POINT_IDS`                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Array of all extension point ids.                                                                    |
| `Slot`, `SlotProps`, `SlotSource`                                                                                                                                                                                                                                                                                                                                                                                                                                             | Host an extension point (see above).                                                                 |
| `SlotTabs`, `SlotTabsProps`, `SlotTabsItem`, `SlotTabsComponents`                                                                                                                                                                                                                                                                                                                                                                                                             | Tabs that addons can add to, see [above](#tabs-that-addons-can-add-to-slottabs).                     |
| `ContributionEntry`, `ContributedAction`                                                                                                                                                                                                                                                                                                                                                                                                                                      | Results of `useContributions` and `useContributedActions`.                                           |
| `ROLE_OPTIONS`, `roleLabel`, `RoleOption`                                                                                                                                                                                                                                                                                                                                                                                                                                     | The known roles with their labels and descriptions, for a role picker.                               |
| `readCached`, `searchTokens`, `matchesTokens`                                                                                                                                                                                                                                                                                                                                                                                                                                 | Helpers for a command source, see [Command palette](#command-palette-commandactions-commandsources). |
| `ApiError`, `isApiError`, `isSessionError`                                                                                                                                                                                                                                                                                                                                                                                                                                    | The error of every client, and checks for it. `isSessionError` is true when the login has expired.   |
| `Application`, `Cluster`, `Instance`, `Organization`, `Service`, `SlaV2`, `User`                                                                                                                                                                                                                                                                                                                                                                                              | Types of the system-manager's data.                                                                  |
| `AddonClient`, `AddonApi`, `JsonPath`, `JsonQuery`, `JsonRequestOptions`, `JsonSchemaOptions`, `JsonResponse`, `StreamOptions`, `EventsOptions`, `ServerEvent`, `AddonEvents`, `AddonEventsOptions`                                                                                                                                                                                                                                                                           | Types of the clients for the addon's backend.                                                        |
| `AddonMutationOptions`, `OakestraMutationMeta`, `OakestraQueryMeta`                                                                                                                                                                                                                                                                                                                                                                                                           | Types of `useAddonMutation` and of `meta`.                                                           |
| `ListParams`, `ListParamsOptions`, `ListDataProps`, `ListFilterParam`, `ListPagination`, `AddonPathArgs`, `AddonPathOptions`                                                                                                                                                                                                                                                                                                                                                  | Types of `useListParams` and `useAddonPath`.                                                         |
| `AddonDefinition`, `AddonRoute`, `AddonSettings`, `AddonCrumbProps`, `AddonContextValue`, `HostLinks`                                                                                                                                                                                                                                                                                                                                                                         | Types of the definition and of the hooks' results.                                                   |
| `ExtensionPoints`, `ExtensionPointId`, `RenderablePointId`, `DataPointId`, `TabPointId`, `SlotContext`, `Contributions`, `ContributionBase`, `NavItem`, `NavSubItem`, `NavGroup`, `Widget`, `WidgetSize`, `Tab`, `IconProps`, `EmptyContext`, `CommandAction`, `CommandSource`, `CommandContext`, `CommandAddon`, `CommandResult`, `CommandResultTone`, `CommandTarget`, `CommandDisplay`, `DetailAction`, `DetailActionContext`, `DetailActionPointId`, `DetailActionTarget` | Types for extension points.                                                                          |
| `Permissions`, `Notify`, `NotifyOptions`, `CurrentUser`, `Role`, `KnownRole`, `OakestraApi`                                                                                                                                                                                                                                                                                                                                                                                   | Types used by the hooks.                                                                             |
| `@oakestra/dashboard-sdk/vite`: `oakestraAddon`, `OakestraAddonOptions`, `AddonBackendProxy`, `defaultAddonPort`                                                                                                                                                                                                                                                                                                                                                              | The Vite plugin for addons, see [packaging](packaging.md#build-configuration).                       |
| `@oakestra/dashboard-sdk/federation`: `sharedDeps`, `withoutFallback`                                                                                                                                                                                                                                                                                                                                                                                                         | The shared config that `oakestraAddon()` uses, see [packaging](packaging.md#shared-dependencies).    |
