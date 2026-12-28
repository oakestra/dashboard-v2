# Oakestra Dashboard v2

React shell that loads addon UIs at runtime through Module Federation.

## Layout

- `apps/shell`: the host. `src/core/*` is the platform (config, auth, API client, query client,
  theme, extension registry, addon runtime), `src/features/<name>` are built-in feature modules,
  `src/app` wires them together, `src/test` holds the test helpers.
- `packages/dashboard-sdk`: the public, semver'd contract addons build against. The root also
  exports `Slot`, so an addon can host extension points (the shell injects its renderer through
  `SlotRendererContext`; outside a shell it renders `empty`). Entries: the root,
  `./federation` (Node only, loaded from vite configs), `./vite` (Node only: `oakestraAddon()`,
  the Vite plugin addons build with; `vite` and `@module-federation/vite` are optional peers),
  `./testing` (test only: `checkAddon`, `renderAddon`, `renderInHost`, `createTestHost`,
  `TestHostProvider`, `createMockApi`, `createNotifyRecorder`, `createCommandContext`, and the
  in-memory addon backend `createFakeBackend`/`json`/`deferred`/`eventStream`; not in `sharedDeps`,
  `@testing-library/react` is an optional peer; it must import the contexts from `./context` so
  dist keeps one `createContext`), `./testing/setup` (Vitest `setupFiles`: jest-dom, cleanup, a 10 s
  `asyncUtilTimeout`, the jsdom gaps), `./host` (everything the shell and `./testing` must do alike:
  definition validation, contribution resolving, visibility and order, addon routes and crumbs,
  `parseAppPath`, `ErrorBoundary`, `createQueryCaches` with the toast policy,
  `QUERY_CLIENT_DEFAULTS`; lint keeps addons out, and it imports nothing that holds React context
  because the shell loads it next to the shared root, see `host-imports.test.ts`) and `./style-check` (Node only: `CLASS_RULES`, `findClassIssues`, the
  class scanner of `css-prefix.ts` that the build checks and the lint rules both run).
- `packages/ui`: shadcn components, the page scaffold (`Page`, `QueryState`, ...), composites
  (`DataList`, `EmptyState`, `PageHeader`, `ConfirmDialog`, ...), the form layer
  (`@oakestra/ui/form`) and the Tailwind v4 theme, shared as a singleton. The addon-facing
  catalogue is `docs/addons/components.md`; `components-docs.test.ts` fails when an export is
  missing there.
- `packages/eslint-config` (`@oakestra/eslint-config`, plain JavaScript, no build, no API report):
  the monorepo's flat config at `.` (`createConfig`, `importBoundaries`; private to the repo,
  `publishConfig.exports` leaves it out) and the one published entry `./addon`, `addon({ prefix,
tsconfigRootDir })`, the preset an addon repository lints with (`typescript-eslint` type-checked,
  hooks, jsx-a11y, the import rules of `restrictions.js`, and the `oakestra` plugin from
  `plugin.js`). `rules/` holds the convention rules (`no-inline-color`, `no-raw-fetch`,
  `no-direct-storage`, `no-raw-heading`; warnings) and `class-rules.js`, one rule per class check
  of `oakestraAddon()` under the same name (`unused-class` stays a build check), run through the
  SDK's `./style-check`, so `oakestra-style-ignore <rule>` silences editor and build alike.
  `createConfig` reads each `addons/<name>/vite.config.ts` for its literal `prefix:` (a missing one
  throws) and applies `addon()` to that directory, so a new addon is linted without listing it;
  pass the root's own `projectService` object to every `addon()` call, because typescript-eslint
  keeps a second set of programs per distinct parser option and lint memory roughly doubles
  otherwise. `restrictions.js` is shared with the boundary rules for `addons/*` and `modules/*`.
- `packages/api`: typed system-manager client: committed spec snapshot (`specs/`), generated
  `paths` (`src/generated/`, never edit), Zod models and endpoint groups (`createOakestraApi`).
- `packages/mocks` (private): MSW handlers plus an in-memory backend seeded from sanitized real
  responses. Used by unit tests, `pnpm dev:mock` and `tools/mock-system-manager`.
- `addons/example`: reference addon and e2e fixture. No `vitest.config.ts`: `oakestraAddon()`
  supplies the Vitest defaults (see "Module Federation rules").
- `addons/demo-carbon` (`carbon`) and `addons/demo-flops` (`flops`): showcase addons with made-up
  data, built only into the online demo (see "Online demo").
- `modules/<name>` (`@oakestra/module-<name>`, private): features as addon packages written
  against the SDK only, linked into the shell (`linkedAddons` in `src/app/modules.ts`). `help` is
  the reference. See "Module packages". `modules/applications` also has a "By cluster" view
  (`?view=clusters`, `src/board/`): a board of cluster cards, each listing the current user's services
  by application, below a full-width Unplaced band; clusters without a service of the viewer are one line
  below the board; lenses, text filter and "Needs attention only" live in search params.
  `modules/infrastructure` also draws a Topology section (`src/topology.ts`, a `FlowGraph` tree of three
  rows: the root orchestrator, every cluster, and below each cluster the workers seen in the
  viewer's instance data; the system-manager has no worker list, so the rest of a cluster's workers
  is one placeholder leaf, and "2 workers, 1 active" means that more were seen than report). Its
  cluster page lists what runs there (`ClusterInstances.tsx`); `use-service-access.ts` decides which
  instances link.
- `tools/mock-addons-manager`: one server mocking the addons-manager, the marketplace-manager and
  `GET /api/v1/ui-addons` (see "Mock addons manager"), with a `/__test` control API.
- `tools/mock-system-manager`: the `@oakestra/mocks` backend served over HTTP for the e2e stack.
- `tools/package-checks`: `pnpm api:check` / `pnpm api:update` (API Extractor reports, one per
  public entry, in `packages/*/api-report/`; only for the three typed packages, the lint preset has
  none), `pnpm pack:check` (packs the four published packages and builds a copy of `addons/example`
  and a freshly scaffolded addon outside the workspace against the tarballs, and lints the
  scaffolded one with `--max-warnings 0`), `pnpm pack:local [--dir]` (the same packing into
  `.local-packages/`, git-ignored, older tarballs are replaced; tarballs, not `link:`, so the addon does not bundle a
  second React). An addon made with `create:addon --dir` installs them with its own
  `pnpm deps:local`, which `pack:check` uses too; for others it prints the `pnpm-workspace.yaml`
  overrides. Also here: `src/publish.ts`, the npm publish step of
  `release-packages.yml`. `src/packages.ts` lists the published packages (`publishedPackageDirs`,
  in publish order) and which of them have types.
- `tools/create-addon`: `pnpm create:addon <name> [--template full|minimal] [--prefix] [--label]
[--port] [--dir]` generates a new addon (`addons/<name>`, or a standalone one outside the repo
  with `--dir`). `full` (default) is a list, a detail page, a settings page saved to the addon's
  backend, a home widget and tests against a fake backend; `minimal` is one page and its tests. The
  port defaults to the one `oakestraAddon()` derives from the name (5200 to 5999), the next free
  one when another addon has it, and `vite.config.ts` names it only when it was passed or moved. The
  template is real files in `template/{common,full,minimal,workspace,standalone}` (`common` plus
  the chosen template plus `workspace` or `standalone`; `full` has its own `vite.config.ts` with
  `backend`, which overrides the one of `common`, so change both) with `__NAME__`-style placeholders,
  excluded from ESLint, Prettier and tsc. Pages are default exports loaded with `lazy()`, and crumb
  components live outside the page files. A standalone addon also gets an `eslint.config.js`
  (`template/standalone`) calling `addon()` from the lint preset, `.npmrc` (registry only, `npmrc` in
  the template), `pnpm-workspace.yaml`, `dashboard.pnpmfile.mjs` with `deps:local` and
  `deps:published`, a Dockerfile that takes `NODE_AUTH_TOKEN` as a build secret, and a CI workflow; a workspace one is linted by the
  repository's config. Changes to the example's build setup, the SDK Vite plugin or the lint preset
  must be mirrored there; `pnpm pack:check` builds and lints an addon generated from it.
- `e2e`: Playwright suite against `compose.dev.yml`.
- `docs`: documentation for people, linked from `README.md`: the demo walkthrough (`demo.md`) and
  the addon developer guide (`addons/`). Keep `docs/addons/` in sync with changes to the SDK,
  extension points, addon loading or packaging, and `docs/demo.md` with the compose stack and the
  example addon. Screenshots live in `docs/images/`.

## Verify a change

`pnpm lint && pnpm typecheck && pnpm test && pnpm build` must pass. For anything touching addon
loading, nginx, Docker or the SDK, also run the e2e suite:

```sh
docker compose -f compose.dev.yml up --build -d
pnpm e2e
```

For changes to `src/demo`, the base path helpers, the mocks or the showcase addons, also run
`pnpm build:demo` (CI does).

When the public types of `@oakestra/dashboard-sdk`, `@oakestra/ui` or `@oakestra/api` change, run
`pnpm api:update` and commit the reports: they make every public API change visible in review. A
change to `@oakestra/eslint-config/addon` has no report: `packages/eslint-config` has its own tests,
and `pnpm pack:check` lints a scaffolded addon with the packed preset. `pnpm pack:local` is for
trying unreleased package changes in a separate addon repository.

CI (`.github/workflows/ci.yml`) runs the same four commands, `pnpm api:check`, `pnpm pack:check`
and the Storybook build, then the e2e suite against the compose stack. `release-image.yml` pushes
the shell image to `ghcr.io/oakestra/dashboard-v2`: `main` and `sha-<short>` on every push to
`main`; `v1.2.3`, `v1.2`, `v1` and `latest` for a `v1.2.3` tag; only the tag name for a
prerelease tag (`v1.3.0-rc.1`). It also creates the GitHub Release for the tag (marked pre-release
for a `-` version) unless one exists.

`release-packages.yml` publishes `@oakestra/dashboard-sdk`, `@oakestra/ui`, `@oakestra/api` and
`@oakestra/eslint-config` to GitHub Packages (`npm.pkg.github.com`). Someone else holds the `@oakestra` scope on npmjs.com; once
we own it, the repo variable `PUBLISH_TO_NPMJS=true` publishes there too, with trusted publishing
and provenance. `.github/scripts/npm-auth.sh` logs in to both. Releases go through Changesets,
without a bot PR: a release is a normal PR that runs `pnpm version-packages` (`changeset version`
plus `tools/package-checks/src/sync-versions.ts`, which copies the new versions into
`SDK_VERSION`, `UI_VERSION_FALLBACK` and their API report lines), and merging it publishes under
`latest` and tags `<name>@<version>`. The four packages are a Changesets `fixed` group and
always share one version. In pre mode (`pnpm changeset pre enter beta`) versions are
`0.3.0-beta.N`, and `publish.ts` uses the prerelease name (`beta`) as the dist-tag. Every push to
`main` that changes a package and doesn't release publishes a snapshot, `<next patch>-canary.<run>`
under `canary`, so addon CI can use merged changes before a release; workflow_dispatch with
`snapshot` does the same for any branch. `publish.ts` won't publish a non-`latest` version of a package that has nothing on the
registry yet, because the registry would make it `latest`. Package versions don't follow the
image's `v*` tags, addons are checked against them. `publish.ts` refuses a package without `license` or
`repository`. The repo and the four packages are Apache-2.0 (`LICENSE`, copied into each package
because npm only packs the one next to `package.json`). Tokens for GitHub Packages belong in the user
config: pnpm 12 does not expand `${VAR}` in credentials of a repository's `.npmrc`.

`0.1.0` is published; add a changeset (`pnpm changeset`) for any change to the four packages. The three typed
packages build to `dist/` with tsdown (`pnpm build`, and `prepack`); inside the repo `exports` stay
on `src/`, and `publishConfig.exports` points them at `dist/` when packing. The lint preset ships
its source files (`files` in its `package.json`) and its `publishConfig.exports` is only `./addon`.

Running the shell locally:

- `pnpm dev` talks to the system-manager in `apps/shell/public/config.json`
  (`http://localhost:10000/api`; a local root orchestrator, log in as `Admin`/`Admin`).
- `pnpm dev:mock` needs no backend: MSW answers the API in the browser. Fixture users are `Admin`,
  `alice` (Application_Provider), `bob` (Infrastructure_Provider), `carol` (Organization_Admin,
  Application_Provider) and `dave`; the password is the username. Log in as different users to
  check role-dependent UI.
- `pnpm gen:api` refreshes `packages/api/specs/` and the generated types from a running
  system-manager (default `http://localhost:10000/docs/openapi.json`, or pass a URL);
  `pnpm gen:api --offline` regenerates from the committed snapshot.

The dev override (load an addon from a local Vite server) is checked by hand: run
`pnpm --filter @oakestra/addon-example dev` and `pnpm dev`, then open
`http://localhost:5173/?addon-override=example=http://localhost:5174/mf-manifest.json`.
The override covers the addon's backend too: the dev server keeps its URL in a cookie
(`overriddenAddonBackends()` in `apps/shell/dev-proxy.ts`) and sends `/addon-assets/<name>/api/` to
the addon's dev server, whose `backend` option proxies it. An override ignores the listed SDK range,
and a mismatch in its manifest only warns.
`pnpm dev` proxies `/ui-addons` and `/addons-api` to `ADDONS_MANAGER_URL` (default
`http://localhost:11101`, where the compose stack or `pnpm --filter @oakestra/mock-addons-manager
start` serves it) and `/marketplace-api` to `MARKETPLACE_URL` (default `http://localhost:11102`;
with the mock set it to the same `http://localhost:11101`). `pnpm dev:mock` also mocks both addon
backends in the browser (installs settle after 3s; `/ui-addons` stays empty).

## Contribution model

- Core features and addons contribute through the same registry
  (`apps/shell/src/core/extensions/registry.ts`). A new core feature is a `CoreModule` in
  `src/features/<name>/index.ts`, listed in `src/app/modules.ts` (see "Feature modules"). Nav,
  slots and role filtering never special-case core vs addon.
- Extension points are the `ExtensionPoints` interface in the SDK. Adding one: add the key there,
  to `EXTENSION_POINT_IDS`, and to `pointSchemas` in the SDK's `addon-definition.ts`; render it with
  `<Slot point="..." />`. Points that are data, not components (`nav.items`, `command.actions`,
  `command.sources` and the three `*.detail.actions`; the rest is `RenderablePointId`) are read with
  `useContributions` instead and are not accepted by `<Slot>`. `*.detail.actions` entries
  (`DetailAction`, a `CommandAction` plus the page's entity in the context) go into the page's
  "More actions" menu through `useContributedActions(point, target)`, which binds the target and
  returns ready `select` callbacks; the page passes `disabled` and `disabledReason` on to
  `RowMenuItem`. `visible` exists on every item but commands (nav items get only the user). A renderable point whose items have a `label` is a tab point
  (`TabPointId`); pages host it with `SlotTabs`, not `Slot`. `useContributions` and the tab and
  action hooks read the registry through `ContributionHostContext`, which the shell fills in
  `core/extensions/contribution-host.tsx` (one snapshot per state of the registry and the addon
  registry, `loading` while discovery or a download is pending, each contribution in its own
  `ContributionBoundary`) and the test host fills from its `contributions` option. New points are an
  SDK minor bump; renames or incompatible context changes are a major bump.
- The shell's Settings page (`features/settings`) is for platform-wide settings and has no
  extension point and no links to addons. It has none yet, so it shows an empty state; per-account
  preferences (the theme) go in the account menu. An addon puts its settings on its own page (a
  route built with `SettingsForm`, see `docs/addons/forms.md`) and declares it with `settings` on
  `defineAddon` (`path` relative to the base path, optional `label`, `description`, `roles`; the
  route's own `roles` is what keeps a typed URL out). `core/addons/addon-settings.ts` turns the
  declarations of loaded addons (linked packages included) into links for two places:
  "Open settings" in the addon manager's detail sheet and a command palette entry
  "<label> settings". Core sections are added to
  `GeneralSettingsPage` directly.
- Addon routes are rendered by `AddonRouteHost` at `/addons/:addonId/*` with `useRoutes`, never
  patched into the data router. Addon routes therefore have no loaders; addons fetch with
  TanStack Query and namespace keys with `addonQueryKey`, and build links with `useAddonPath()`
  (each argument is one encoded segment, an optional last `{ search, hash }` argument adds the
  query and fragment, `undefined` and `null` search values are left out), never by concatenating
  `basePath`. A route has no width flag (`fullWidth` is gone): the page decides with
  `<Page width="...">`.
- `roles` on an addon route is enforced by a `RoleGate` (`core/addons/addon-routes.tsx`); a
  parent's roles guard its children. A denied route renders the app's `ForbiddenPage`, passed to
  `AddonRouteHost` as its `forbidden` prop because `core` cannot import `app`. `FORBIDDEN_MESSAGE`
  in `core/auth/guards.ts` is the 403 text shared with `requireRole`.
- Addon breadcrumbs: the `addons/:addonId/*` route has the id `ADDON_PAGE_ROUTE_ID`, and
  `Breadcrumbs` expands it with `useAddonCrumbs` (the definition's `label`, or the id while it is
  loading, failed or unlabeled, then the `crumb` of each matched addon route, from `matchRoutes` on
  the same cached route objects the host renders). Do not give that route a `handle.crumb` or
  publish crumbs from the host.
- Every loaded addon definition is validated with Zod before registration (`parseAddonDefinition`,
  SDK `./host`, also run by the test host). Anything the shell would later crash on must be rejected
  there, turning the addon into a `failed` entry. Unknown fields, points, nav groups and widget
  sizes are dropped with one warning listing their paths, because they may come from a newer SDK.
- An addon definition has no id. The addon's name is the one it is listed under (`/ui-addons`, preset,
  override, `linkedAddons`), so one build can run as `flops` and `local--flops`. Never compare it
  with the name in the build; components read it with `useAddonContext()`.
- Loading (`core/addons/loader.ts`): `manifest.ts` reads `mf-manifest.json` and its `oakestra` block
  (`contract`, `name`, `sdk`) before any addon code runs; a build without the block loads with a
  warning. The `sdk` of a list entry is only a hint that saves the download. The loader remembers per
  name which entry file the page imported, because a browser runs a module URL once: a new entry
  file (hashed name) loads without a reload, also after a disable. A failed entry has a `reason`:
  `unreachable` and `timeout` (20 s) are retried with waits doubling up to 5 min, `invalid` and
  `crashed` only once the manifest names another entry file. `reloadRequired` picks "Reload page" over
  "Try again" (`useRetryAddon()`). Look entries up with `getEntry`, names come from the URL.

## Feature modules

`src/features/profile` is the reference; copy its shape.

```
features/<name>/
  index.ts          CoreModule (routes, contributions) + whatever other features may import
  api/queries.ts    <name>Keys factory + queryOptions factories
  api/mutations.ts  useXyz() mutation hooks
  components/       pieces used by the pages
  pages/            route components, one per route; tests next to them (*.test.tsx)
```

- **Pages:** every route component is a `<Page title=... width=...>` from `@oakestra/ui` and the
  content below the header is wrapped in `QueryState` (see "Shared components"), so the header
  stays while data loads or fails. Never hand-build the heading, the loading skeleton or the error
  alert. Core pages and addon pages use the same parts; `docs/addons/design.md` is the how.

- **Register:** export `const <name>Module: CoreModule = { id, label, routes, contributions }` and
  add it to `src/app/modules.ts`. `routes` are children of `/` inside the app layout (behind
  `requireAuth`); use `lazy: () => import('./pages/X').then((m) => ({ Component: m.X }))`.
  `publicRoutes` are for pages without a session (only the `auth` module needs them).
- **Route nesting:** react-router needs exactly one route object per path, so a path prefix has a
  single owner (one module, or one linked package's mount). Never declare a second object for a
  path another module owns: which one matches then depends on module order. Pages that belong
  below another feature's path are part of that feature (services and SLA forms live in the
  applications package, nested below `:appId`). `app/routes.test.tsx` builds the router from the
  real `coreModules` and `linkedAddons` and checks every URL.
- **Route options:** `handle: { crumb: 'Label' } satisfies RouteHandle` (or a function of the
  match) feeds the breadcrumbs; `loader: requireRole('Admin', ...)` restricts a page (403 page
  inside the layout). Hide the nav item with `roles` on the contribution as well.
- **Nav:** `contributions: { 'nav.items': [{ id, label, path: '/x', icon, group, order, roles }] }`
  with `group` `main`, `management`, `addons` or `footer` (pinned to the bottom, Help and
  Settings). `children: [{ id, label, path, order, roles }]`
  nests sub-items (one level only, see `app/layouts/nav-model.ts`); the one link with the longest
  matching path is highlighted, so a parent and its sub-item are never active together.
- **Shared status helpers** live in `@oakestra/api` (`status.ts`, `models/cluster.ts`), so packages and
  the SDK do not each keep a copy. Everything about a service derives from `serviceState(service)`
  and everything about an instance from `instanceState(instance, clusters)` (with `stale`, from the
  `clustersById` lookup), never from the raw `status`: undeploying the last instance writes the old
  service status back. Counts come from `summarizeInstances`, placement from
  `placedInstances`/`unplacedInstances` and `placementFailureStatus`, tones from `describeStatus`,
  `serviceAttention` and `compareTones`, clusters from `clusterReportState`, `clusterStateLabel` and
  `clusterCpuPercent`; both topologies share `shortWorkerId` and `formatClusterLocation`.
  `modules/applications/src/services/status.ts` re-exports them and adds only React.
- **Shared access rules**, also in `@oakestra/api`: `canOpenApplication(application, user)` decides
  every link to an application, service or instance page (the backend answers its owner only, Admins
  included), `lastAdminBlock`/`adminCount` whether a role change or deletion would leave an
  organization without an Admin.
- **Data:** components get the API with `useOakestraApi()` from the SDK, exactly like addons, and
  never build URLs. Responses are already parsed by `@oakestra/api` models; failures are
  `ApiError`s with a readable `message` (use `describeError()` from `core/api/errors`, a
  re-export of the one in `@oakestra/api`, which the SDK also exports for addons).
- **Query keys:** one factory per feature, rooted at the feature id, and `queryOptions` factories
  that pages, prefetches and tests share. Another feature's keys are imported through its
  `index.ts` only, with one exception: a dependency-free `features/<name>/keys.ts` holding the key
  factory (re-exported from `index.ts`), for features that invalidate each other's caches, so
  those imports do not form a cycle through the `index.ts` files (`addon-manager/keys.ts`).
  Clusters and the current user's
  account have one shared query each, `clustersQuery(api)` and `profileQuery(api, username)` from
  the SDK (keys `platformQueryKeys`, shared with addon packages); `profile` re-exports its
  query, and nobody fetches clusters or `/user/{name}` under another key.
  Users and organizations (packages `modules/users`, `modules/organizations`) list each other's
  data and cannot import each other, so their queries are SDK platform queries (`usersQuery`,
  `organizationsQuery`),
  and mutations on either side invalidate `platformQueryKeys.users()` and
  `platformQueryKeys.organizations()`. `PUT /organization/{id}` replaces name and members together,
  so those mutations re-read the organization and apply one `MemberChange`
  (`modules/organizations/src/members.ts`). Role names and descriptions (`ROLE_OPTIONS`, `roleLabel`)
  are SDK exports; each package builds its role picker from `CheckboxGroup` in `@oakestra/ui`.
  Applications and services (package `modules/applications`) are platform queries too, so other
  packages and addons can share their cache entries: `applicationsQuery(api, userId)` and
  `servicesByApplicationQuery(api, applicationId)`, and `applicationQuery`/`serviceQuery` for one. Their whole key tree, the package's detail
  keys included, is `platformQueryKeys.applications()` / `.services()`, so invalidating one prefix
  refreshes lists and details together. A detail query that a list may already hold spreads
  `seedFromLists(queryClient, listPrefix, match)` (SDK root) into its options, so coming from a
  list does not wait for a round trip.

  ```ts
  export const installedKeys = {
    all: ['addon-manager'] as const,
    list: () => [...installedKeys.all, 'installed'] as const,
    detail: (id: string) => [...installedKeys.all, 'installed', id] as const,
  };
  export const installedAddonQuery = (manager: AddonsManagerEndpoints, id: string) =>
    queryOptions({
      queryKey: installedKeys.detail(id),
      queryFn: ({ signal }) => manager.get(id, { signal }),
    });
  ```

- **Confirm dialogs:** `ConfirmDialog` (and `FormDialog`) keep their content while they fade out, so
  derive the title from the nullable target that closes them. `ConfirmDialog` closes in `onSettled` (also on failure, the mutation toasts
  the error); forms close in `onSuccess` so the input survives a failure. A dialog that should
  stay open on failure to show the reason passes `error` and closes in `onSuccess`; `pendingLabel`
  names the button while `pending`.
- **Mutations:** a hook per action in `api/mutations.ts`. Set `meta.errorMessage` (toast title;
  the global MutationCache toasts every failure) or `meta: { silent: true }` when the component
  shows the error itself (forms). `meta` is typed (`OakestraQueryMeta`/`OakestraMutationMeta`,
  registered by the SDK through `declare module`), so a misspelled key fails typecheck. Never
  also `notify.error` in `onError`: the cache already toasted it, and the test host's client
  shows the double toast in `notify.calls`. Addons and packages that do not write the hook by hand
  use the SDK's `useAddonMutation({ mutationFn, errorMessage, success, invalidate, sensitive })`,
  which passes the addon client as the second argument of `mutationFn`, sets the meta
  (`errorMessage: false` is `silent`), awaits the invalidations and toasts `success` (a text, or
  `{ message, description, action }`); `sensitive: true`
  for anything that sends or returns a password or token. In `onSuccess`, `await queryClient.invalidateQueries(...)` with
  the narrowest key that covers what changed, and `notify.success(...)`. After a delete, use
  `invalidateAfterDelete` (SDK): the deleted entity's queries
  are marked stale without a refetch (its page is still mounted and would 404 on the way out;
  `removeQueries` does not help, mounted observers refetch at once), the rest refreshes.
- **Errors in pages:** render loading and error states inline with `QueryState` (it takes one
  query or `queries`, shows the skeleton, `QueryErrorAlert` with retry, `ForbiddenState` for a 403
  and, with `notFound`, `NotFoundState` for a 404 and for a successful `null`, which is how a detail
  picked out of a cached list with `select` reports "missing"). A failed refetch keeps the content,
  except for a 404 with `notFound` or a 403; a page holding a form passes `keepOnError`. The
  QueryCache only toasts when a refetch fails while data is shown, and not when every mounted
  observer has `meta.silent`. A silent polled query must say on the page that its data is old:
  `staleNotice` on `QueryState`, or a line or badge of its own. A 401 that ends the session
  (`isSessionError`, SDK) never toasts or renders: the logout explains it.
- **Forms:** the standard is `@oakestra/ui/form` (`useSchemaForm` + `SettingsForm`, `FormDialog` or
  `Form`, bound fields), with one save model: edit a draft, a `SaveBar` counts unsaved changes
  (Discard, Save changes), saving validates and sends everything in one request, leaving with edits
  asks. Exceptions are only an immediate switch on one record, a personal preference
  (`usePreference`) and an action button; never mix two save models on one page. `onSubmit` returns
  the save's promise; `ApiError.fieldErrors` of a rejected save land on the fields (`mapServerField`
  renames paths), those no control shows are listed in the form alert, like any other failure. A save
  that needs a question first asks through `confirm`, never from `onSubmit`: when that returns, the
  form counts as saved. Reuse `@oakestra/api` schemas where they exist
  (`slaV2Schema`). The leave guard is the shell's single `useBlocker` (`ShellPageChrome`); never add
  another. The service (SLA) form is on it too. A create page replaces its history entry after saving,
  Cancel goes to the page the form belongs to, with `replace` (never `navigate(-1)`: after a login on
  the way the entry behind the form is the form itself). Only the auth pages still use plain React Hook Form with `zodResolver`. Layout parts, wording and secrets are in `docs/addons/forms.md` and
  `docs/addons/wording.md`; read them before writing a form.
- **Slots:** render extension points with `<Slot point="..." context={...} />` from
  `core/extensions/Slot` (optional `render` wrapper and `empty` state; the shell-only `filter`
  renders a subset, which is how the overview splits `home.widgets` by `size`). Each contribution
  is isolated in its own error boundary. Tab points are hosted with the SDK's `SlotTabs` instead.
- **Tests:** `renderApp()` from `src/test/render` renders the real router, layout and guards
  against the MSW backend:

  ```tsx
  const { user } = renderApp({ modules: [xModule], route: '/x', user: { username: 'alice' } });
  ```

  `user: null` renders logged out, `roles: [...]` overrides the token's roles. Assert on backend
  state through `mockStore.data`; override an endpoint with `mockServer.use()` plus `http` and
  `HttpResponse` from `@oakestra/mocks` (see `ProfilePage.test.tsx`). Store, handlers,
  sessionStorage and open toasts (Sonner replays them to the next `Toaster`) reset after every test. `renderWithProviders(<Component />)` does the same without a module.

- **Mocks:** a new backend endpoint gets an endpoint function in `packages/api`, a handler in
  `packages/mocks/src/handlers.ts` that mirrors the real permission checks and error shapes, and a
  case in `packages/mocks/src/handlers.test.ts`.

## Shared components

Generic building blocks go in `@oakestra/ui`: feature packages may import only the SDK,
`@oakestra/ui` and `@oakestra/api` types, so shell-local helpers are not the default. `apps/shell/src/components` and `src/lib` are only for things that need shell internals;
features may import both (never the other way round); anything that knows about a single feature
stays in that feature.

`@oakestra/ui` (import from the package root, except the subpath exports below):

**Rule:** heavy optional components (anything that pulls in a large third-party library) go in a
subpath export, not the root index. Every page loads the root module, because it is an eager
Module Federation singleton. Names of props follow the "Prop names" section at the top of
`docs/addons/components.md`. A subpath needs a `src/<name>.ts` entry, an `exports` entry in
`packages/ui/package.json`, a `sharedDeps` entry in `packages/dashboard-sdk/src/federation.ts` and
a `!@oakestra/ui/<name>` exception in the addon import restrictions (`allowedPackages` in `packages/eslint-config/restrictions.js`),
plus the entry in `packages/ui/tsdown.config.ts` and `publishConfig.exports`; `pnpm api:update`
then creates its report.
Each is then a separate chunk, shared with addons. Module Federation fetches every shared module at
startup that the shell imports by name anywhere, even from a lazy chunk, so the subpath itself is not
lazy: whatever is large behind it must be a dynamic import by relative path (chart, map, flow).
`assert-prod-bundle.mjs` fails when Recharts, React Flow or MapLibre is in a startup chunk; it reads
the federation plugin's generated share map, so a plugin update may need `startupShares()` adapted.
Subpath chunks bundle their own copy of small stateless pieces (`cn`, `Button`, `Table`), which is
harmless; anything that reads a context (dialogs in `command.tsx`, `form.ts`, `combobox.tsx`) comes
from `@oakestra/ui` by package name.

What only the host may use (`Sidebar*`, `Toaster`, `PageChromeProvider`, the map setters) is grouped
last in `index.ts` and says `Host only` in its JSDoc. A new host-only root export of ui or the SDK
also goes into `hostOnlyPaths` (`packages/eslint-config/restrictions.js`).

- `@oakestra/ui/chart`: `TimeSeriesChart`, `ChartCard` and the colour helpers (see below); the drawing
  is a lazy chunk (`time-series-plot.tsx`).
- `@oakestra/ui/chart-primitives`: `ChartContainer`, `ChartTooltip(Content)`,
  `ChartLegend(Content)` and the Recharts 3 parts (`LineChart`, `XAxis`, ...). For addons only: the
  shell and the modules must not import it, or Recharts loads with the login page.
- `@oakestra/ui/combobox`: `Combobox`, one of many with a search, from `options` or
  `loadOptions(query, signal)`. Options are `ComboboxOption` (`Option` plus `group`, `keywords`). The
  value is only matched from the start of a word, because generated ids contain almost any two
  letters. `allowCustom` offers typed text; a returned string is the reason it is refused.
- `@oakestra/ui/chat`: `MessageList` and `Composer`. Messages and transport stay in the addon (example
  in `docs/addons/design.md`, "Chats"), and the shell does not import it. `MessageList` tells that the
  reader left by scroll direction, not by distance from the end, because a message can grow between a
  scroll and its event.
- `@oakestra/ui/data-table`: `DataList` and `DataTable`, `createDataTableColumnHelper`, types (see
  below).
- `@oakestra/ui/command`: the cmdk-based `Command*` components.
- `@oakestra/ui/form`: the React Hook Form layer, kept out of the root so addons without forms
  load no form library (`react-hook-form`, `@hookform/resolvers` and `zod` are optional peers of
  `@oakestra/ui`; an addon that uses it lists all three itself, see "Module Federation
  rules"). `useSchemaForm` (schema via Standard Schema, `values` or `defaultValues`, `onSubmit`
  returning the save's promise, `confirm` (`Form` renders its dialog), `onSaved`, `mapServerField`),
  `Form`, `SettingsForm` (sections,
  outline, failure alert, save bar; `readOnly`), `FormDialog`, `FormSaveBar`, `FormServerAlert`
  and the bound fields (`TextField`, `TextareaField`, `NumberField`, `SelectField`,
  `SwitchField`, `CheckboxField`, `ChoiceField`, `SegmentedField`, `SliderField` (a range, or with
  `steps` a fixed list of evenly spaced values, drawn by the root's `StepSlider`), `PresetField` (a
  number with two to four usual values as segments and "Custom" for any other; a preset may be
  `null`, and an empty Custom is `NaN` so the schema rejects it), `ComboboxField`, `SecretField`,
  `PasswordField`, `ListField`, `CheckboxGroupField`, `FileField` (`File | null`; a refused file keeps the
  previous one, the addon reads it in `onSubmit`), `JsonField` (the text as typed, checked in the
  schema with `parseJson`, which never quotes the input as `JSON.parse` does); `layout` `row` in settings, `stack` in dialogs; `resetTo`, `hideLabel`: the label is read out but not shown, for a field in a repeated row whose
  neighbours name it). The form is inert while it saves; afterwards the baseline is what was sent, or
  the refetched values if they arrived first. A
  `SecretField` with `stored` (`false` included) holds a `SecretChange` (`secretChangeSchema`) and
  registers its name with the form, so that a save puts it back to `keep`. Closed sections open through one DOM event
  (`components/form-section-reveal.ts`), shared by `Form`, the outline and `focusFirstInvalid`.
  `ListField` holds plain strings; a repeating group of objects is a
  `useFieldArray` with bound fields inside `Form` (`modules/applications/src/sla/components/rows.tsx`
  `RowList`/`Row`, `ServiceForm.tsx` is the reference, `formFieldOfSlaPath` in `model/convert.ts`
  is its `mapServerField`; it maps list errors to the entry and needs the form's `added_files` rows,
  because empty ones are not sent). Its
  contexts (section registry, leave guard, heading levels) live in the root, so `form.ts` imports
  `@oakestra/ui` by package name, never a relative path: a second copy would not see the providers
  the page rendered. Usage is `docs/addons/forms.md`.
- `@oakestra/ui/map`: mapcn (`Map`, `MapMarker`, `MarkerTooltip`, `MapGeoJSON`, `MapControls`,
  `useMap`, ...) on MapLibre GL with light/dark basemaps that follow the `.dark` class. Three
  local changes to upstream `components/map.tsx`, keep them when updating it: the worker URL comes
  from `setMapWorkerUrl()` instead of unpkg, the theme comes from the `.dark` class only (no OS
  fallback), and the styles come from `getMapStyles()` (`lib/map-styles.ts`) instead of a constant in
  the component. The public CARTO styles (Positron, Dark Matter) are the default, chosen for how
  they look even though every viewer's IP goes to a US host (VersaTiles was tried and dropped);
  `MAP_STYLE_URL`/`MAP_STYLE_DARK_URL` replace them through `mapStylesFromConfig`, and one set style
  serves both themes so a self-hosted deployment never falls back to the public server. The basemap
  is the only third-party request the dashboard makes: keep it that way, and keep style, tiles,
  sprites and glyphs of a default on one host. The shell's `bootstrap.tsx` imports `maplibre-gl/dist/maplibre-gl-worker.mjs?url`
  and registers it; never move that `?url` import into `packages/ui`, because Vite's dev
  pre-bundler (which handles the federated shared packages) cannot load `?url` and `pnpm dev`
  dies. The URL is kept on `globalThis` because the root export and the map subpath are separate
  shared modules with their own module state.

- `Kbd` (a key cap, for shortcut hints), `Slider` (shadcn on Radix; `thumbLabel`, one string or
  one per thumb, names the thumb, and `thumbValueText` formats what a screen reader announces,
  because Radix gives the thumb neither), `PointerGauge` (thin track with the normal band shaded
  and a pointer; `value: null` means not measured, above `normalMax` it turns `warning`) and
  `SourceTag` (dashed provenance tag with an addon name and version, a plain span so it can sit
  in tab triggers). `StatusBadge` and `StatusDot` take `stale` for a last-known state without a
  recent report: a dashed glyph and the hatch of `staleSurfaceClassName`, which table cells may
  reuse. Tone is kept, because the state still means something.
- `Meter` (usage against a limit, the caller sets `tone`), `Progress` (work getting done, `value={null}`
  is animated) and `PointerGauge` (a normal range) are three different things. `StepList` and `Step`
  only draw a first-run list; which step is open is the caller's job. `CopyableValue` shows an id or
  address with a copy button. `OneTimeSecretDialog` follows a create dialog that made a secret
  (`CreateUserDialog` in `modules/users`).
- shadcn primitives: accordion, alert-dialog, checkbox, collapsible,
  popover, progress, scroll-area, select, switch, tabs, textarea, toggle, toggle-group, tooltip,
  sheet, separator, skeleton, plus the older ones (button, card, dialog, field, ...).
- `DataList` (subpath `@oakestra/ui/data-table`): the collection every page uses, on the same row
  models as `DataTable`; `loading` shows skeleton rows. `more` replaces the pager for a backend that pages; search
  and sort then only see the loaded rows. `filtered` says that `data` was narrowed before it got here,
  otherwise an empty result shows `emptyState`; `useListParams` passes it. The SDK's `useListParams({ filters,
defaultSort })` keeps search, filters, sort and page in search params and returns `dataList`
  (spread into `DataList`) and one `{ value, onValueChange }` per filter (spread into
  `FilterChips`). `renderItem` returns an `Item` (`layout="list"`, one joined panel) or a
  `Card` (`layout="grid"`). `searchValue` and `sortOptions` feed the row model, so keep them at module
  scope; `globalFilter`, `sort` and `pagination` are uncontrolled unless value and handler are
  passed. `sortOptions` are `{ value, label, sortValue, desc? }`. A refetch keeps the page; a new search
  or sort goes back to the first. Rows adapt with container queries on a wrapper around the list, not
  with viewport breakpoints. An item that opens a page gets its main link `stretchedLinkClassName` (root export); the
  item needs `relative` (the `li` has it), other controls in it `relative z-10`.
- `Item` (`ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemActions`, `ItemHeader`,
  `ItemFooter`, `ItemGroup`, `ItemSeparator`): the shadcn item, a row of a list. Written by hand from
  the shadcn source, because the CLI cannot resolve this package's aliases.
- `DataTable` (subpath `@oakestra/ui/data-table`, kept for addons): TanStack Table v9 with sorting, global text filter, pagination, `onRowClick`,
  `emptyState`, `loading` skeleton rows and a `toolbar` slot. Build columns with
  `createDataTableColumnHelper<Row>()`. `globalFilter`, `sorting` and `pagination` are
  uncontrolled unless the value and its `on...Change` handler are passed, which is how to mirror
  them into URL search params. Numeric columns sort descending on the first click (TanStack
  default). Column `meta: { numeric: true }` right-aligns with tabular figures (`align`,
  `className`, `headerClassName` also exist).
- **Page scaffold** (root): `Page` is the root of every route component. It owns the header
  (`title`, `description`, `meta`, `actions`, `tabs`), the one vertical rhythm and the width:
  `full` (the default, the whole panel), `readable` (48rem, long prose only) and `form` (42rem, a
  single create or edit form), both left-aligned so the left edge never moves; `fill` makes the
  last child take the remaining viewport height, for which `#page-content` drops its automatic
  min-height (`data-page-fill`). A min-height class on that child wins (the `:where()` in `page.tsx`)
  and the panel then scrolls. jsdom has no layout: the e2e test on `/addons/example/full-height`
  covers it. `title={undefined}` with `loading` shows a
  placeholder, `fallbackTitle` names a title that is markup or missing. `Page` also names the
  browser tab (`useDocumentTitle`). The shell's `AppLayout` therefore sets no width: its
  `#page-content` column spans the panel, and a `Page` with `readable` or `form` narrows itself.
  Inside: `PageSection` (titled, unframed) and `Subsection` (one heading level lower, via
  `HeadingLevelProvider`), `SectionCard`/`WidgetFrame`/`ChartCard` (framed), layout primitives
  `Stack`, `Inline` and `CardGrid` (gap tokens, no raw `gap-*` per page). `QueryState` (below the
  header, not around the page) renders loading, error, 403 and not-found for `query` or `queries`
  and passes data to a render function; `skeleton` is `list|detail|form|cards`, `scope="section"`
  for a card, `notFound` also catches a successful `null`. `PageMessage` is the layout of every
  "cannot show this" screen, with `NotFoundState`, `ForbiddenState` and `CrashState` on top (the
  shell's 404, 403 and route error pages are these, `ErrorState.tsx` is gone); `standalone` makes
  its title the h1. `BodySkeleton`, `SectionSkeleton`, `PageSkeleton` are the placeholders.
  `TabNav` + `TabNavLink` are tabs that are routes (one header, one URL per tab, `aria-current`
  from the host's link); `Tabs` (`variant` `underline` or `segmented`) are views of one page.
  `PageChromeProvider` is how the host lends what `@oakestra/ui` cannot own (no router, no
  `document.title`): `setTitle(title, { loading })`, a router `Link` (`PageLink`, `TabNavLink`, `LinkListItem` use it),
  `UnsavedChangesGuard` and `focusFallback`, where focus goes when an overlay closes and its opener
  is gone. The shell's is `ShellPageChrome` (below); without a provider links are
  plain anchors and titles go nowhere (Storybook, tests).
- **Form layout parts** (root, no form library): `FormSection` (titled card of settings,
  `collapsible` with a `summary`, nested ones drop the frame and the outline entry; each needs a
  stable `id`), `SettingRow` (label and help left, control right), `FormGrid`/`FormGridItem`,
  `FormLayout` + `SectionOutline` (sections in one column; the outline shows from three sections
  and marks those with errors), `SaveBar`, `SubmitButton`, `FormAlert`, `useFieldStatus` (how a
  hand-built field reports validity to its section), and secrets: `SecretInput` (a workload's
  token, masked, not offered to password managers), `PasswordInput` (the user's own),
  `StoredSecretInput` (write-only, "replace" or "remove" instead of an empty field) and
  `OneTimeSecret` (shown once, with copy). Dialogs: `Dialog`/`Sheet` take `size` (`sm` to `xl`),
  `DialogBody` and `SheetBody` are the scrolling parts, `dismissible={false}` leaves only the buttons
  to close a dialog. `SaveBar` publishes its height as `--oak-bottom-bar` on the root element;
  whatever is fixed to the bottom edge offsets by it (the `Toaster` does). A sheet floats (a 0.5rem margin, the
  dialog's radius; `variant="flush"` only for the mobile sidebar) and is only for a quick look at
  a row without a page of its own, with the open item in a search param and no overlay opened from
  it except a `ConfirmDialog`; a record with sections, a log or live state is a route, a canvas
  selection an `InspectorPanel`
  (`docs/addons/design.md`, "Opening one item").
- **Class recipes** (`lib/recipes.ts`, root exports): `focusRingClassName` and
  `focusRingInsetClassName` (the one focus ring of everything that is not a bordered input; inset
  inside a parent that clips), `rowHoverClassName` (the one hover tint of clickable rows and
  tiles), `sectionTitleClassName` (16px semibold: section, card and panel titles),
  `overlayTitleClassName` (dialog, sheet) and `captionClassName` (a note under a section or
  figure) and `textLinkClassName` (a link on its own; one inside a sentence is always underlined). Components and pages use these instead of writing the classes again; `styles.css` scans
  the file.
- `MetaList` (inline facts with a middle dot between them, `size="xs"` under an item title; it
  opens fragments but not components, so pass separate elements; `PageHeader` draws `meta` with
  it), `TabCount` (the count next to a tab label, `tone="warning"` adds the attention mark),
  `DisabledReason` (wraps a disabled button so it still explains itself: tooltip plus
  `aria-describedby`; `RowMenuItem` takes `disabledReason` instead, a second line, because a
  disabled menu item shows no tooltip). `Button` has `pending` (spinner in place of the leading
  icon, `aria-busy`, disabled; ignored with `asChild`), and so have `SubmitButton`, `ConfirmDialog`
  and `QueryErrorAlert`. Its `type` defaults to `button`, so a hand-written form needs
  `type="submit"`.
- `EmptyState` (icon, title, description, `actions`, `framed` for the dashed border, `size="sm"`
  inside a card or chart), `PageHeader` (title, description, actions),
  `ConfirmDialog` (`destructive`, `pending`, `pendingLabel`, `error`; the caller closes it when
  the mutation settles), `LinkList`/`LinkListItem` (rows that are links: `leading`, `description`,
  `trailing`, `external`, `leadingWidth`; `flush` inside a `SectionCard flush`; use it instead of a hand-built
  `ul` of linked rows),
  `FilterChips` (one exclusive filter, `null` is "All"; pairs with `useListParams`),
  `OptionSelect` (a `Select` from an options array, `emptyOption`; every control built from a list
  takes the root's `Option` type), `RelativeTime` ("5 min ago",
  refreshes every 30 s, the absolute time is its `title`), `CodeBlock` and `InlineCode` (identifiers
  and snippets, no highlighting) and `RowMenu` (the kebab menu of a list item or, with `size="icon"`, a page header), `CollectionSearch`
  and `useSearchText` (a search box whose value lives in the URL; root exports, so a page without a
  `DataList` does not need the TanStack Table entry). `useNow(intervalMs | null)` renders on every tick,
  so use it in a small component; `useDebouncedValue(value, ms)` is the other hook here.
- `StatusBadge` (`tone`, `dot`, `icon`, `pulse`) and `StatusDot`: status labels with a glyph per
  tone (disc, triangle, ring, square, dash), so status never rests on color alone; only `warning`
  and `destructive` get a fill. Tones are meanings, not backend states: `success` healthy,
  `warning` degraded, `info` in progress, `destructive` failed, `neutral` inactive or unknown.
  Features map their states onto tones in one place each; never pick colors per page.
- `StatCard` (`label`, `value`, `icon`, `hint`, an optional `tone`, `loading`, `href`/`onClick`, or `asChild`
  with a router `Link`): metric tile that fills its grid cell. `StatGroup` joins tiles into one strip
  (two per row, one shared row from `lg`, so a missing tile leaves no hole).
- `SectionCard` (`title`, `description`, `actions`, `headingLevel`, `flush`, `footer`): a titled
  page section, actions top right. With plain `Card`, put actions in `CardAction` inside
  `CardHeader` (a grid; `flex-row` on it does nothing).
- `InspectorPanel` (`kind`, `title`, `name` when the title is markup, `status`, `onClose`,
  `footer`, `headingLevel`): the details panel of a selection, built to the `FlowGraph` `inspector`
  contract (only the body scrolls, the footer action stays pinned); region "Details of <name>",
  close button "Close details". `InspectorSection` (`title`) groups its body, one heading level
  below the panel's. `FactList` + `Fact` (`label`, value as children; no value, no row) is the
  label/value `dl`. Both topology inspectors use them.

Also in `@oakestra/ui` root (generic helpers that feature packages must be able to import):

- `CopyButton`, `copyText` (also works over plain HTTP, where `navigator.clipboard` does not exist),
  `JsonViewer` (pretty-printed, collapsible, copy, optional `downloadAs`), `LogViewer` (follows the
  end until the reader scrolls up; wrap, copy, download).
- `QueryErrorAlert` (`title`, `error`, `onRetry`, optional extra text as children): the inline
  error state of a failed query, with a "Try again" button. Use it instead of building the alert.
  It reads `error.message` itself (same text as `describeError`), because `@oakestra/ui` cannot
  import `@oakestra/api`.
- `format.ts` helpers (`formatBytes`, `formatMegabytes`, `BYTES_PER_MB`, `formatPercent`,
  `formatRelativeTime`, `formatAge`, `formatCount`, `formatDuration`, `initials`, `plural`,
  `formatDate(Time)`, `parseLegacyDate`/`formatLegacyDate`) and `downloadJson(filename,
data)` / `downloadText`. `createToneMap` builds the one place a feature maps backend states to
  `StatusTone`s (an unknown state gets the fallback) and `humanizeState` words a raw state.
  `useColorScheme` reads the active theme from the `.dark` class.
- `docs/addons/components.md` lists every export of the root and the subpaths by purpose, and
  `packages/ui/src/components-docs.test.ts` fails when a runtime export of an entry is not named
  there in backticks: add the line when you add a component.

`TimeSeriesChart` is a line or area chart of `{ timestamp, value }[]` in `data`, or of several `series`,
with `unit` (`percent`, `bytes`, `number` or a formatter), `domain` and an accessible `label`
(`showLabel`); a `null` value breaks the line, and `stacked` (with `series`) counts it as 0. It is a `figure`; only the drawing in it
is in the lazy chunk. `ChartCard` is a `WidgetFrame` around a chart with one height for loaded, loading and empty.
Series colours: `seriesColor(i)`, `assignSeriesColors(keys)` (stable by sorted key),
`useSeriesColors(keys, { other })` (for keys that change on screen) and
`useChartColors()` (resolved strings, for canvas) over `--chart-1` to `--chart-8`
(`CHART_COLOR_COUNT`).

`@oakestra/ui/location-map` has `LocationMap`: lazy map of `{ lat, lng, radiusKm?, label, tone?, href? }[]`.
Build entries with `toMapLocation(name, parseClusterLocation(cluster.cluster_location))`
(`parseClusterLocation` stays in `@oakestra/api`; `toMapLocation` takes the structural
`GeoLocation`). `LazyLocationMap` is the bare `React.lazy` component for callers with their own
Suspense. Marker `href`s render as plain anchors unless the host passes `renderLink` (the shell
passes a router `Link`, since `@oakestra/ui` has no router). Without WebGL2 it shows a notice
instead of the map. It is its own subpath, not part of `./map`, so a page that only imports it
does not load MapLibre until a map renders; its implementation imports `@oakestra/ui/map` by
package name (never `./map`), so the shared map module stays the only MapLibre copy.

`@oakestra/ui/flow` has `FlowGraph` (and `LazyFlowGraph`): a graph of `FlowNode`s (`kind`
`primary`, `item`, `group` around the nodes naming it as `group`, `compact`; `tone`, `stale`,
`pulse`, `href`, `column`, `width: 'narrow'` for an `item` with a short label, and `meters`, gauge rows
under the title of every kind but `compact`) and `FlowEdge`s (`tone`, `dashed`, `animated`, `label`), laid out with
dagre (`flow-layout.ts`, pure) and drawn with React Flow, both only in the lazy chunk; no React Flow
primitive is exported. The layout reruns only when the ids, kinds, groups, columns or direction
change, so status updates recolor in place; nodes keep their input order within a column.
`column` is handed to dagre as fixed ranks (a custom ranker), so an edge that skips columns gets
dummy nodes there, and `layoutGraph` returns an orthogonal route per edge that turns only in the
gaps between columns and runs along dagre's lanes, never through a node. Edges from one node share
a trunk per gap; labels sit near the target, or on the edge's own lane when several edges merge
into one target. Edges within a column or against the columns get no route and fall back to a
step line. The frame's height follows the graph (`fitViewport` in `flow-viewport.ts`): the zoom that fits
the frame's width, never below 0.8 so text stays readable (the rest is a pan away, starting at the
first column), bounded by `minHeight`/`maxHeight` (160/600). Callers set width and frame look in
`className`, never a height. A ResizeObserver refits when the frame changes width; status
updates never move the camera.
`onNodeClick` fires on click and Enter (select), `onBackgroundClick` on a pane click and on Escape
without an open card (clear). `selectedId` draws the ring, traces the selection while nothing is
hovered and pans a selection outside the visible part into view. `renderHoverCard(node)` (null for
none) is a Radix popover on the node's screen rect (`flow-hover-card.tsx`): 350 ms hover delay,
100 ms grace, at once on keyboard focus, closed by Escape, blur and pan. Hovering a node fades
everything not connected to it. `inspector` (the selection's detail card) floats over the frame's
right edge from 768px frame width, and the graph is fitted into the free part beside it (never
below the readable zoom; then the selection pans into view), so the panel does not hide the
selection's neighbours; narrower, it renders below the graph. A selection fades unconnected nodes
less than a hover does, because it stays for as long as the panel is open. A graph with a panel passes `null` (not `undefined`)
while nothing is selected: the frame is then already at least 440px tall, so the first selection
does not move the page. The floating panel gets the frame's height and is not scrolled from
outside: its root is `flex min-h-0 flex-col overflow-hidden`, the body scrolls and the main action
sits in a pinned footer. Both topologies (the application tab and
Infrastructure) keep the selection in `?node=` and navigate only from that panel. Selectable graphs
leave `href` out (label link and select click
compete); `renderLink` works as for `LocationMap`. A wheel scrolls the page
(zoom on the controls, hidden below 480px, and pinch). `animated` edges carry a travelling dot,
never React Flow's marching dashes, which would look like `dashed`; reduced motion stops it, the
pulse and animated fits. The `.react-flow__*` theming sits next to the mapcn block in
`styles.css`.

`@oakestra/dashboard-sdk` root also exports `seedFromLists`, `invalidateAfterDelete`, `useSearchParam(key, fallback)` (one
search param as state, replacing the history entry), `useTabParam(ids)` (the active tab in `?tab=`,
the first id is the default and keeps the URL clean, an unknown id falls back to it),
`useListParams({ filters, defaultSort, defaultPageSize, params })` (search, filters, sort and page
in `q`, `sort`, `page`, `size`; a value at its default leaves the URL, every write replaces the
history entry and a new search, filter or sort returns to page 1; it shares one URL writer with
`useSearchParam`, `useTabParam` and `SlotTabs`, so several setters in one event all apply; `filtered` and `clearFilters()` cover search and filters) and, for `command.sources`,
`readCached`, `searchTokens` and `matchesTokens`.

`usePreference(name, fallback, { isValid })` (SDK) is the home of personal view state (a view mode,
a collapsed panel): `HostContextValue.preferences` is a `PreferenceStore` (`get`, `set`,
`subscribe`), the shell's is `core/preferences/store.ts` (localStorage, cross-tab through the
`storage` event), the test host's is in memory, and keys are `<user>:<scope>:<name>` with the addon
id as scope (`shell` outside an addon), so users and addons never collide. The value is JSON; an
unparsable or `isValid`-rejected stored value reads as `fallback`. Not for settings other people or
the backend depend on (those are saved through a form) and never for secrets.

`apps/shell/src/lib` keeps `zod-issues.ts` (`formatIssue`, Zod issues worded for people who write
JSON by hand) for the addon manager's register dialog; the applications package has its own copy
for SLA imports (`modules/applications/src/lib/zod-issues.ts`, used by `sla/model/document.ts`; the
service form itself reports through `useSchemaForm`, not these). `apps/shell/src/components` holds
`OakestraLogo`.

TanStack Table is on v9 (`useTable`, `tableFeatures`, row models registered once at module scope
in `data-table.tsx`); the v8 `useReactTable` API does not exist there.

## API, auth and errors

- The access token lives in memory, the refresh token in localStorage
  (`oakestra.auth.refresh-token`). `core/api/authorized-fetch.ts` attaches the bearer token,
  refreshes 30s before expiry (one refresh shared by concurrent requests; the lifetime is measured
  on the browser's clock from receipt), and on a 401 refreshes and retries once. A second 401, to the
  fresh token, does not end the session: `markSessionAlive` flags it, `ApiError` carries
  `sessionAlive`, and it is shown like a 403. Route guards only restore a session
  (`auth.ensureSession()`), they never refresh a running one. A rejected refresh token ends the
  session. Logout in one tab logs out all tabs.
- `app/SessionWatcher` owns every navigation the session causes, so `LoginPage` must not navigate:
  end of the session leads to `/login` with `redirectTo` (and "session expired"), a login in any tab
  to `redirectTo`, another user or organization to `/` with the cache dropped. `parseAppPath` (SDK
  `./host`) is the one check for "a page of this dashboard"; `withoutBasename()`
  (`core/base-path.ts`) is needed wherever `router.state.location` or a loader's `request.url` is
  turned back into a link.
- `HostContextValue.addonBackendFetch` (`core/api/addon-backend-fetch.ts`) is the only host function
  that sends the token to an addon backend: it attaches it only to same-origin
  `/addon-assets/<name>/api/...` and never refreshes or retries on a 401 (that answer belongs to
  the addon). `useAddonApi()` (SDK) is the addon-facing client; its `fetch` only accepts paths
  below `/addon-assets/<name>/api`.
- `createJsonClient({ baseUrl, fetch, service, serviceLabel })` (`@oakestra/api`) is the one
  transport for backends outside the system-manager spec: JSON in, the body parsed whatever the
  Content-Type, an optional Standard Schema (`schema`, zod 4 included) validating the output, `send`
  for status and headers, `events` for one server-sent event stream, `stream` for the raw `Response`.
  Paths are a string or a list of segments, each encoded (`['pools', id]`). Every failure is an `ApiError` with
  `service` (`oakestra`, `addons-manager`, `marketplace` or an addon id), `code` (from the body's
  `code`, `error_code` or `error`) and `fieldErrors` (path to messages, flattened from validation error bodies);
  an abort is rethrown as is. `createAddonsClient` (addons-manager and marketplace) and the SDK's
  `useAddonClient()` (the addon's own backend below `/addon-assets/<name>/api`, via
  `addonBackendFetch`, service = addon name) are built on it; `useAddonEvents()` adds reconnecting to
  `events` (`lastEventId` is only read when a stream opens). Only a 401 whose `service` is `oakestra` and that is not marked `sessionAlive` ends the
  session (`isSessionError`), so an addon backend's 401 is shown like any error.
- The query client's `networkMode` is `always` (`QUERY_CLIENT_DEFAULTS`): `navigator.onLine` says
  nothing about an orchestrator on an edge LAN, and a paused "Delete" must not run later.
- Route loaders get `auth`, `api` and `queryClient` through `context.get(appRouterContext)`
  (`core/router/app-context.ts`), since they run outside React.
- Addon management (marketplace + installed addons) is shell-internal and NOT part of the SDK's
  `OakestraApi`: the addons-manager and marketplace-manager have their own base URLs (config
  `addonsManagerUrl` `/addons-api`, `marketplaceUrl` `/marketplace-api`, both proxied by nginx).
  `@oakestra/api` has `createAddonsManagerApi(client)` and `createMarketplaceApi(client)` on top of
  `createAddonsClient({ baseUrl, fetch })`, which parses the body text as JSON whatever the
  Content-Type is. Components call `useAddonsAdminApi()` (`core/addons/addons-admin`) for
  `{ manager, marketplace }`; loaders use `context.get(appRouterContext).addonsAdmin`. Both use the
  authorized fetch. When an addon becomes or stops being `active`, `/ui-addons` must be refetched
  at once instead of at the next poll: for the addon manager `AddonStatusWatcher` does that from the
  installed list, so mutations there do not call it themselves;
  elsewhere call `useRefreshUiAddons()` (or `refreshUiAddons(queryClient)`). `manager.remove(id)` returns `{ kind: 'disabling', addon }` or
  `{ kind: 'removed' }` (see Backend quirks); poll while `isTransitionalAddonStatus(status)`.
  Environment values of services may be secrets: show keys only, never values.
- `@oakestra/api` models are loose (`z.looseObject`), so new backend fields pass through. The
  exception is `userSchema`, which strips unknown keys to keep password hashes out of the app. A
  malformed nested field is dropped with a warning (`lenientList`, `text` in `models/common.ts`)
  instead of hiding the whole service or addon; organization members stay strict, because they are
  sent back on save. A runtime field the backend adds to services goes into `SERVICE_RUNTIME_KEYS`,
  otherwise it ends up in duplicates and exports.

## Deployment presets

A runtime `preset.json` (`config.presetUrl`) picks the built-in modules, adds addons that ship with
the deployment and adjusts the sidebar; no preset means every module. User
docs: `docs/addons/presets.md`; examples: `apps/shell/presets/` (validated by
`src/app/example-presets.test.ts`).

- The schema is `presetSchema` in `core/config/preset.ts` (strict objects). `preset.schema.json`
  is generated from it and compared by `preset.test.ts`; regenerate with
  `pnpm --filter @oakestra/shell test -u`. Cross-checks that need the modules (unknown ids,
  addon named like a module, `home` without overview, mount overlap) live in `app/preset.ts`
  (`applyPreset`) because `core` cannot import features.
- Module ids (the `id` of each `CoreModule` and the `name` of each `linkedAddons` entry) are a public
  contract, like nav ids and the SDK: renaming one is a breaking change. They share a
  namespace with addon names. `auth` is always on. `modules` selects core modules and linked
  addons alike; a preset addon named like a core module is rejected, one named like a linked
  addon replaces it (inheriting its mount unless it sets one). `applyPreset` returns the selected
  `modules` and `linked` and the preset with inherited mounts, and checks every mount (linked and
  preset) against module routes and each other.
- Guard every link from one module's UI to another module's page with `useModuleEnabled(id)`
  (`core/modules.ts`), so a disabled module leaves no dead link. Packages build such links with the
  SDK's `usePlatformPath(id)`, which is `undefined` then and follows a replaced mount; it reads
  `HostContextValue.featurePath`, filled by `featurePaths` (`core/host/host-context.ts`), where a core
  module's first route counts as its main page, so keep that one first. Importing its code (queries, keys)
  is unaffected, everything stays bundled. `hidden` nav items are only hidden, the routes stay.
- Nav overrides are keyed `kind:sourceId:itemId` (`core:settings:settings`,
  `addon:applications:applications`, `addon:example:main`), top-level items only; unknown keys warn instead of failing since addons
  load late. A `label` on an addon's root item (path `''`) also becomes its first crumb
  (`navOverrideLabel` in `core/addons/addon-crumbs.ts`).
- A preset addon with `mount` is routed at `${mount}/*` with route id `addon-mount:<name>`
  (route ids must be unique), and `isAddonPageMatch` recognizes both it and
  `ADDON_PAGE_ROUTE_ID` so `Breadcrumbs` and `useAddonCrumbs` stay the single expander. Its
  `basePath`, and so `useAddonPath()` and nav links, is the mount. `/addons/<name>` redirects
  there. Preset addons win over `/ui-addons` entries of the same name (dev override wins over
  both) and load even when discovery is off or unavailable.

## Module packages

Features move out of the shell into `modules/<name>` one by one. Each is an addon written against the SDK only and linked into the shell, so it can later be built
as a remote or replaced by a company's own addon under the same URL. `modules/help` is the
reference; copy its shape.

```
modules/<name>/
  package.json      @oakestra/module-<name>, private, exports "." -> ./src/index.ts
  src/index.ts      default export defineAddon({ label, routes, contributions })
  src/pages/        route components (React.lazy in index.ts), tests next to them
  vitest.config.ts  + vitest.setup.ts (jsdom, jest-dom, cleanup), tsconfig.json
```

- **Wire it up:** add the package to `apps/shell/package.json`, then
  `{ name: '<name>', definition, mount: '/<name>' }` to `linkedAddons` in `src/app/modules.ts`, and remove the
  `CoreModule`. The name stays the old module id (presets name it). `registerLinkedAddons`
  (`core/addons/linked-addons.ts`) validates it with `parseAddonDefinition` and registers it as
  `loaded` (`origin: 'linked'`) before the first render, so its nav items exist like core ones;
  an invalid definition becomes a `failed` entry. The loader never loads, replaces or removes a
  linked entry; `/ui-addons` entries and dev overrides with its name are ignored with a warning.
  Linked addons are hidden from the addon manager.
- **One mount per package.** Routes and nav `path`s are relative to it (`''` is the mount); links
  inside the package use `useAddonPath()`. A feature that owned several top-level paths gets one
  mount and redirects for the old URLs. The mount is routed at `${mount}/*` like a preset mount,
  `/addons/<name>` redirects there. Nav keys change from `core:<id>:<item>` to
  `addon:<id>:<item>` (update `docs/addons/presets.md` and `apps/shell/presets/`); nav test ids
  (`nav-<sourceId>-<itemId>`) stay the same when the item id does.
- **No loaders.** `requireRole` becomes `roles` on the route (a parent guards its children; hide the
  nav item with `roles` too). Data comes from `useQuery` in the page, keyed with
  `useAddonQueryKey()` (`addonQueryKey(addonId, ...)` where a command source shares the query); a detail page reached from a list passes
  `initialData`/`initialDataUpdatedAt` from `seedFromLists(...)` (SDK) instead of a loader. A
  missing entity (404, or `null` from a `select`) renders inline, not as a route error:
  `QueryState` with `notFound` (a `NotFoundState` and a way back) does both.
- **Pages:** each route component is `<Page title width>` with its content in `QueryState`, like
  core pages (see "Feature modules"); lists are `DataList` fed by `useListParams`, and a record's
  header tabs that are routes use `TabNav`. A page does not hand-build headings, skeletons or error
  alerts.
- **Crumbs:** the addon `label` is the first crumb and links to the mount, so the index route
  usually has none. A crumb that needs data is a named component
  (`function ClusterCrumb({ params }: AddonCrumbProps)`, `crumb: ClusterCrumb`) running its own
  `useQuery` with the page's options, so both share one cache entry. It renders in the header
  with the addon context and its own error boundary; failing or suspended, it shows the last path
  segment.
- **Cross-package data:** use the SDK platform queries (`clustersQuery`, `profileQuery`, `usersQuery`,
  `organizationsQuery`, `applicationsQuery`, `applicationQuery`, `serviceQuery`,
  `servicesByApplicationQuery`, `platformQueryKeys`)
  instead of the shell's feature queries. Add a new one
  to `packages/dashboard-sdk/src/platform-queries.ts` only when two packages (or a package and the
  shell) really need the same cache entry; the shell then re-exports it.
- **Cross-package links:** `usePlatformPath('<id>')`, never a hard-coded `/infrastructure/...`. Never import another package; a constant both need (such as
  `INFRASTRUCTURE_ROLES`) is repeated with a comment naming the original.
- **Slots:** `Slot` from the SDK, like remote addons. A page with tab points (`application.detail.tabs`
  and its siblings) hosts them with `SlotTabs` (its own tabs first, the tab list only shows with
  more than one tab in all, the active tab in `?tab=`, a vanished contributed tab falls back to
  the first); the tab components come from `@oakestra/ui` as a `SlotTabsComponents` object
  (`modules/applications/src/components/tab-components.ts`). Search params that only mean
  something on one tab go in `tabParams`. Detail pages add contributed menu entries with
  `useContributedActions`. The old `wrap`/`empty` recipe for tab lists is gone.
- **Overview widgets:** `features/overview` is only the greeting, an empty state and the layout;
  every tile and section is a `home.widgets` contribution of the package that owns the data
  (`modules/applications/src/overview`, `ClustersTile` in `modules/infrastructure`), so a package a
  preset leaves out takes its tiles along. `size` places a widget (SDK `WidgetSize`, parsed in
  the SDK's `addon-definition.ts`, an unknown value falls back to `card`): `stat` tiles in the summary
  row and `wide` sections draw their own frame (`StatCard`, `SectionCard`), `card` widgets get the
  shell's card with `title`. Orders go in steps of 100 per size (stats: applications 100, services
  200, instances 300, clusters 400; wide: needs attention 100, recent applications 200) so
  deployments can slot their own in between; the table in `docs/addons/reference.md` lists them.
  A widget that has nothing to say returns `null`, the shell hides its empty wrapper.
- **Host links:** external links from the runtime config reach packages through `useHostLinks()`
  (SDK, `HostContextValue.links`, filled by `hostLinksFromConfig` in `core/host/host-context.ts`);
  add a field there instead of reading the shell's config. Today: `grafanaUrl` (the infrastructure
  page's "Open Grafana").
- **Styling:** plain Tailwind classes, no prefix (the shell scans `modules/*/src`). No CSS imports.
- **Tests:** unit tests in the package with `renderInHost` from `@oakestra/dashboard-sdk/testing`
  (`api` mocks, `user`, `features`, `links`, `addon: { addonId, basePath: mount }`,
  `route`/`path`, `contributions`, `preferences`, `backend`; the packages keep their own
  `vitest.config.ts`, unlike remote addons). Page
  tests against the real router, layout, guards and MSW backend go to `apps/shell/src/linked/`
  and render with `renderApp({ linked: linkedAddons, route, user })` (`modules` is optional
  there); `mockStore` and `mockServer.use()` work as in feature tests. `app/routes.test.tsx`
  includes `linkedAddons`, so add the package's URLs to its cases.

## Module Federation rules

- `sharedDeps` in `packages/dashboard-sdk/src/federation.ts` is the single source of the shared
  config for shell and addons. Addons build with `oakestraAddon()` from
  `@oakestra/dashboard-sdk/vite`, which applies `withoutFallback(sharedDeps)` (`import: false`)
  and fixes the federation options (`./addon` expose, `remoteEntry-[hash].js`, the manifest with its
  `oakestra` block, `publicPath: 'auto'`, the container name `oakestra_addon_<name>`, because the
  runtime keeps containers on `window`). `backend` proxies `/api/` in dev and preview,
  `allowedClasses` lets the class names of a shipped library pass the CSS check, and the build fails
  when `ui.sdk` in `marketplace-definition.json` belongs to another breaking version than the SDK.
  The plugin also fills the Vitest defaults (`test.environment: 'jsdom'`, `test.css: false`,
  `test.testTimeout: 30000`, `test.setupFiles: ['@oakestra/dashboard-sdk/testing/setup']` when the
  addon lists none; the addon's own values win; `test.server.deps.inline` has `@oakestra/ui` and the
  SDK and `resolve.dedupe` has `@oakestra/ui`, so that the installed test host finds the addon's copy), so an addon has no `vitest.config.ts`: Vitest reads
  `vite.config.ts` (Module Federation switches itself off under Vitest). Its dev and
  preview port defaults to `defaultAddonPort(name)` (FNV-1a hash into 5200 to 5999, `strictPort`);
  `tools/create-addon/src/options.ts` keeps a tested copy, because tools may not import the SDK.
- The plugin checks addon source classes: a prefix that is not the first segment (`sm:ex:flex`),
  classes Tailwind generated no CSS for, `!important`, literal colours and arbitrary font sizes,
  the default palette, gradients, shadows above `shadow-xs`. They warn (dev always warns); with
  `strict: true` the build fails (the default turns `true` in a later release). A comment
  `oakestra-style-ignore [rule...]` on the same or previous line silences one (`css-prefix.ts`
  holds the rules and messages; the same scanner is exported as `./style-check` and drives the
  `@oakestra/eslint-config` class rules, which share these names, except `unused-class`). The check
  of the emitted CSS (selectors that can hit an element outside the addon's own prefixed or
  `allowedClasses` elements, rules without any class such as `body`) is
  independent and always fails the build. `vite build` also warns, with `strict` too, when the static
  graph of `./addon` passes `STARTUP_LIMIT` (60 kB before minification): it loads on every dashboard
  page. Module Federation, virtual modules and `sharedDeps` do not count.
- `sharedDeps` also holds `@oakestra/api` (stateless, shared so an addon's `useAddonClient`
  and schemas use the shell's copy), `@oakestra/ui/form`, and `react-hook-form`,
  `@hookform/resolvers` and `zod`: the form layer reads RHF context an addon's own code provides,
  so both must be one copy. An addon still lists them as dependencies (the build resolves them
  for types and the host's copy wins at runtime): `react-hook-form`, `@hookform/resolvers` and
  `zod` when it uses forms or schemas, as the template's `package.json` does. The shell's zod has
  only the English locale: `englishZodOnly()` in its `vite.config.ts` drops the rest, and
  `assert-prod-bundle.mjs` checks it.
- The SDK test host (`./testing`, guide `docs/addons/testing.md`) must behave like the shell where
  tests can tell: its `QueryClient` is built from `createQueryCaches` (`./host`, the same toast
  policy as the shell: mutations toast once unless `meta.silent`, queries only when a refetch fails
  over shown data, never a session error) and reports to `notify`, so a component that also
  toasts in `onError` shows two entries in `notify.calls`. `TestPageChrome` gives `@oakestra/ui` a
  router link (the same as `RouterLink` in `ShellPageChrome.tsx`) and records the leave guard in
  `leaveGuard.active` without blocking. The addon is `test-addon` unless a test
  names it. A contribution that crashes fails the test; `onCrash: 'isolate'` isolates it like the
  shell and records it in `crashes`. `backend` takes a `createFakeBackend`
  (routes `'GET /pools'`, `:params`, `calls`, `use()` overrides, an unmatched request is a 404 plus
  a warning) or a plain fetch function; without it a request rejects with a hint. `contributions`
  also feed `useContributions`, `SlotTabs` and the detail-action hooks (same filter and order as
  the shell, validated like a definition), `preferences` the `usePreference` store. When the shell's behaviour behind one of
  these changes, change the test host with it.
- Anything holding React context or global state must be in `sharedDeps`. Import `@oakestra/ui`
  only from its root entry or the heavy-component subpaths listed below: other deep imports would
  bypass the share and duplicate component contexts.
- Import `RouterProvider` from `react-router`, not `react-router/dom`: the `/dom` entry bundles its
  own copy of the router contexts, which addons (sharing only `react-router`) would not see.
- `federation.ts`, `vite.ts` and `css-prefix.ts` are loaded by Node from `vite.config.ts`, so they
  import nothing browser-only and use explicit `.ts` extensions on relative imports.
- The `@oakestra/ui` ranges in `sharedDeps` are `^` plus the ui version resolved from the
  consuming project (`resolveUiVersion`), falling back to `UI_VERSION_FALLBACK` with a warning.
  `federation.test.ts` keeps the fallback equal to `packages/ui/package.json`: bump both together.
- The shell entry is `main.tsx` -> `import('./bootstrap')`. That async boundary is required; keep
  `main.tsx` free of other imports.
- `index.html` has an inline script and boot screen: it sets the theme before the first paint and,
  when the start fails before React renders, shows an error with a Reload button.
  `scripts/index-html.test.ts` keeps its storage key and colours equal to `theme.ts` and
  `styles.css`. A failure after that is `ConfigErrorPage` with the `step` that failed.
- Dev-only code (the addon override) sits behind `import.meta.env.DEV` so it is compiled out.
  `apps/shell/scripts/assert-prod-bundle.mjs` fails the build if it leaks into `dist/`.
- `window.__OAK_DEBUG__` exists only in images built with `VITE_OAK_DEBUG=true` (the compose dev
  stack). The e2e singleton test depends on it.

## Styling

The look is modern shadcn: an inset layout (the page is a white panel on the sidebar's tint), Geist,
a dark ink-teal primary. A screen in its normal state stays neutral, so that abnormal states are easy
to spot: use neutrals for content, `primary` only for interactive elements, and `warning` and
`destructive` only for abnormal states (`StatCard`'s `tone` colors the value for those two only). No
tinted icon boxes, gradients or uppercase eyebrow labels. Cards and panels get a hairline and at most
`shadow-xs`. Related `StatCard`s go in a `StatGroup`. Radius follows hierarchy: tags `rounded-sm`,
controls and tooltips `rounded-md`, panels and floating surfaces (menus, popovers, hover cards)
`rounded-lg`, dialogs and sheets `rounded-xl`. Elevation follows the layer: panels `shadow-xs`, floating
surfaces `shadow-md`, dialogs and sheets `shadow-lg`, all overlays on `bg-popover`. `font-mono` is
for real identifiers and machine values only.

Type has one scale: page title 24px (`Page`), dialog title 18px, section and card title 16px
semibold (`sectionTitleClassName`), group heading 14px medium (`Subsection`), body 14px, caption
12px. Hierarchy never rests on weight alone, and pages do not write heading classes themselves.
Focus, hover and these titles come from the class recipes (see "Shared components"). The focus ring is
solid `ring-ring`, and `--control` is the border or track that alone identifies a control; both need
3:1 in both themes, which `packages/ui/src/styles/contrast.test.ts` checks with the chart and text
colours. Motion:
colours 150 ms, overlays and expanding parts 200 ms ease-out (a sheet opens in 300 ms). Reduced
motion is one global rule in `styles.css` (spinners exempt), so components carry no
`motion-reduce` classes. Tooltips wait 300 ms, the default of `TooltipProvider`; a
`Tooltip` without one above it brings its own.

Page conventions (wording in `docs/addons/wording.md`): the create action
sits in the `Page` header and repeats with the same label and icon in the empty state; destructive
actions are a menu item or an outline button that opens a `ConfirmDialog`, only the confirm button
is red and it names the thing ("Delete application"); a disabled control says why
(`DisabledReason`, `disabledReason`), never through a native `title`; facts in one line go through
`MetaList`; toasts read "<Thing> <name> <what happened>".

Collections are lists and cards, not tables: `DataList` with `Item`s or `Card`s (see "Shared
components"). `DataTable` stays public for addons, the dashboard's own pages do not use it.

The page scrolls inside the panel, where neither the browser nor react-router manage it:
`usePageScroll` (`app/layouts`) opens a new path at the top and restores the offset on back. It
ignores search params, which hold page state: writing one carries the offset over to the new history
entry. Restoring waits up to 5 s for the content to grow and stops on user input. Widths and gutters are variables of `styles.css`
(`--oak-readable-max`, `--oak-form-max`, `--oak-gutter-x/y`, `--oak-header-height`), mapped to
`max-w-readable/form` and `h-app-header` in `theme.css`:
use `Page width`, not a `max-w-*` of your own, and the variables for anything that must reach the
panel edge or stick below the header.

`ShellPageChrome` (`app/layouts`, around the whole `AppLayout`) is the
`PageChromeProvider` of the shell: it feeds every `Page` title to `document.title` ("<title> -
Oakestra", the innermost page wins, the deepest text breadcrumb when a page renders no `Page`),
gives `PageLink`/`TabNavLink` the router's `NavLink`, and owns the app's single `useBlocker`:
every form with unsaved changes registers through `UnsavedChangesGuard` and a change of path
(search params are page state, they never ask) opens one "Discard unsaved changes?" dialog; closing
the tab gets the browser's prompt. `useConfirmLeave()` asks the same before leaving without a
navigation (log out, through `useLogout()`). After a path change it reads the title out in a live
region, once it is final or after 3 s of loading, and `useRouteFocus` moves focus into the page only
when the focused element is gone.

The app header is `@container/header`: breadcrumbs and the palette button switch at `@2xl/header` and
`@4xl/header`, because the sidebar takes part of the viewport. A trail of more than three crumbs
collapses into a menu.

Sidebar rules (`app/layouts/nav-model.ts`, `AppNav.tsx`, `use-nav.ts`): remote addons always land
in the Addons group whatever `group` they ask for (a preset `group` can move one); core modules and
linked packages keep theirs. The Addons group is one A to Z list: preset `order` pins first, then
one block per source sorted by the label of its first item (case-insensitive, digits by value), so
an addon's items stay together and arrival order never moves anything. A remote addon still
downloading is a skeleton row (`loadingAddonRows`) in the place its block will take, none for a
failed, incompatible, hidden or moved one. The Addons group is collapsible (it opens by itself
when the active page is inside it) and the sidebar's open state is kept; both are personal
preferences through `usePreference` (`nav.addons.open`, `sidebar.open`,
stored in localStorage under `oakestra.pref.v1:`, scoped by user and addon id, by
`core/preferences/store.ts`; a store that cannot write keeps them in memory).

The account menu (`UserMenu`, with the theme picker) sits in the sidebar footer. The theme is a
preference of the account, so it has no place on the Settings page. The sidebar scrolls apart from
the page, and the page scrolls inside `SidebarInset` from the `md` breakpoint.

Fonts (Geist, Geist Mono) are self-hosted through `@fontsource-variable` packages imported in
`styles.css`, because an edge deployment may have no route to a font CDN. `theme.css` maps
`--font-sans`/`--font-mono` to the shell's `--font-ui`/`--font-code`, which addons pick up with the
theme import.

The shell imports `@oakestra/ui/styles.css` once, through `apps/shell/src/styles.css` (preflight,
token values, component utilities), which also adds `modules/*/src` as a Tailwind source: Tailwind
only detects classes below the Vite root, and linked module packages have no stylesheet or prefix
of their own. Keep that `@source` a file glob (`**/*.{ts,tsx}`); a glob ending in a directory
matches nothing, silently.
Addons import only `@oakestra/ui/addon-theme.css` (instead of `tailwindcss/theme.css`),
`tailwindcss/utilities.css` and `@oakestra/ui/theme.css` (see `addons/example/src/addon.css`; the
template's is the same). `theme.css` holds only the `@theme inline` mapping, never values, so the
shell stays the one owner of the variables. `addon-theme.css` (`packages/ui/src/styles/`) is
Tailwind's default theme minus the colour palette, shadows above `xs` and text sizes above `2xl`
(`@theme default`, so an addon can still override), which makes `ex:bg-red-500` generate nothing
and the build report it as unused. Its values are copies, and `addon-theme.test.ts` compares them
with the installed Tailwind (bump Tailwind, rerun it). The example defines its fuchsia probe
colours in its own `@theme` block; a real addon uses the tokens.

Addon utilities carry a per-addon Tailwind prefix (`prefix(ex)` on the theme import, classes like
`ex:flex ex:md:hidden`, lowercase letters only). The addon stylesheet loads after the shell's in
the same layer, so an unprefixed `.hidden` in it (Tailwind also scans comments) would beat the
shell's responsive classes and hide the sidebar. A lower cascade layer for addons was rejected: the
shell's base utilities would then beat the addon's own variants on addon elements. Every class in
addon code and in doc samples gets the prefix, including `className` passed to `@oakestra/ui`
components. `oakestraAddon({ prefix })` fails `vite build` when an emitted CSS asset has a class
selector without the prefix (bare `.dark` and `allowedClasses` exempt) or a rule without any class,
and warns in dev; `prefix` must equal the one in
`addon.css`. An e2e test in `addon-runtime.spec.ts` applies the same rule to the deployed example.
The class checks of `oakestraAddon()` are in "Module Federation rules".

To add a shadcn component: run `pnpm dlx shadcn@4 add <name>` in `packages/ui`, rewrite its
`@oakestra/ui/...` and `cn` imports to relative paths, drop any `next-themes` usage, and export it
from `packages/ui/src/index.ts`, and give it a story. `packages/ui` has its own vitest setup
(`pnpm --filter @oakestra/ui test`) for composites like `DataTable`.

Storybook (`pnpm storybook`, port 6006; `pnpm --filter @oakestra/ui build-storybook` writes
`packages/ui/storybook-static/`) shows every `@oakestra/ui` component with a light/dark switch,
autodocs and the a11y panel. Stories live in `packages/ui/stories/<group>/*.stories.tsx`, outside
`src/` on purpose: `styles.css` scans `src/components`, so story-only layout classes there would ship
in the shell's CSS (`.storybook/preview.css` adds `stories/` as a Tailwind source for Storybook only).
Stories import the public entries (`../../src`, `../../src/chart`, ...), never component files.
Rules: a docs page renders all stories of a file at once, so use `useId()` instead of fixed ids, and
tag stories that render an open modal with `tags: ['!autodocs']`. Keep docs previews inline:
`docs.story.inline: false` iframes do not get the theme global (the sidebar story contains its
position-fixed layout with a `transform` frame instead). CI builds it after `pnpm build`.
`src/stories-coverage.test.ts` fails when a story does not import a runtime export of an entry from
that entry (hooks, helpers, sub-parts and host plumbing are listed in its `NO_STORY` with a reason);
it shares the export reader `src/entry-exports.ts` with `components-docs.test.ts`.

## Import boundaries

Enforced by `packages/eslint-config` (`eslint-plugin-boundaries` plus `no-restricted-imports`) and
covered by `packages/eslint-config/boundaries.test.js` and `rules/rules.test.js`. The addon rules
live in `restrictions.js`, which the published `./addon` preset, the `addons/*` blocks of the
monorepo config and the `modules/*` blocks all share, so they cannot drift:

- `addons/*` import only their own files, `@oakestra/dashboard-sdk`, `@oakestra/ui` and
  `@oakestra/api`. `@oakestra/api` is a shared singleton, so its schemas and status helpers are
  fine at runtime; only the client factories (`createOakestraApi`, `createOakestraClient`,
  `createAddonsClient`, `createAddonsManagerApi`, `createMarketplaceApi`, `createJsonClient`) are
  banned, because the host owns the token (`useOakestraApi()`, `useAddonClient()`). Addons ship as
  separate containers; anything else would not exist at runtime. Banned SDK entries:
  `/federation` (`oakestraAddon()` configures Module Federation), `/style-check` (Node only, for
  ESLint) and `/host` (shell and test host only); `/testing` is allowed in addon `*.test.ts(x)`
  only, never in addon runtime code or shell production code; `/vite` only in addon `vite.config.ts`
  and `vitest.config.ts` (addons have no `vitest.config.ts`, the plugin sets the Vitest defaults,
  the setup file is named by string, not imported). The host-only names of the SDK and ui roots
  (`hostOnlyPaths`) are errors, in tests too; `host-only.test.js` checks that each still exists. Deep
  `@oakestra/*/src` imports are banned everywhere.
- `modules/*` follow the addon rules (own files, SDK, `@oakestra/ui` root and subpaths,
  `@oakestra/api` minus the client factories, the SDK testing entry in tests), minus
  `@oakestra/ui/*.css`. They never import each other or the shell. Only
  the shell's `src/app` (and the tests in `src/linked`) import them.
- `features/*` use `core`, the shared `src/components` and `src/lib`, the packages and their own files; another feature only via its
  `index.ts`. `core` never imports features.
- `packages/ui` never imports the SDK, and the SDK never imports the shell or `ui` sources. Its
  one import of `@oakestra/ui` is the optional `await import()` in `test-page-chrome.tsx` (part of
  `./testing`); the root and `./host` must not reach it. Never list it under `dependencies` or
  `peerDependencies` of the SDK: the federation plugin follows those and would load every
  `@oakestra/ui` entry, Recharts included, before the first page (`host-imports.test.ts`). The
  SDK may use `@oakestra/api`, at runtime too (`createJsonClient` behind `useAddonClient`,
  `isApiError`, `describeError`; addons get that copy because `@oakestra/api` is in `sharedDeps`);
  `@oakestra/api` imports nothing internal. `@oakestra/ui/form` and the other subpaths import the
  root by package name, never by relative path. `@oakestra/dashboard-sdk/host` is for the shell and
  the SDK's own `./testing` only, not addons.
- `@oakestra/mocks` and `src/test` are allowed in shell tests, `src/test` and `src/mock-api.ts`
  only. Production code importing them fails lint, and `scripts/assert-prod-bundle.mjs` fails the
  build if mock code reaches `dist/`.

## Docker and nginx

- Every upstream in `apps/shell/docker/nginx.conf.template` goes through a variable plus
  `resolver`, so nginx starts when the addons manager or addon containers are missing. A literal
  `proxy_pass http://host` reintroduces the startup failure.
- `index.html`, `config.json` and `mf-manifest.json` are `no-cache` (for an addon's manifest the
  dashboard's nginx overrides whatever the container sends); only content-hashed `/assets/` are
  immutable.
- The entrypoint renders `config.json` from env. `API_URL` wins; `API_ADDRESS` (host:port, as used
  by the Angular dashboard) maps to `http://<API_ADDRESS>/api`. `GRAFANA_URL`, `MAP_STYLE_URL`, `MAP_STYLE_DARK_URL` and
  `ADDONS_MANAGER_URL` (`/addons-api`) and `MARKETPLACE_URL` (`/marketplace-api`) are config
  fields; `GRAFANA_URL` is optional and becomes an external nav link. `PRESET_URL` (empty: no
  preset; `/preset.json` for a mounted file) becomes `presetUrl`. nginx serves `/preset.json`
  (`no-cache`) and `/bundled-addons/<name>/` from the html
  root (only `assets/` is immutable, everything else `no-cache` plus `frame-ancestors 'none'`), where derived images copy a preset and addon `dist/` folders.
- `/addons-api/*` and `/marketplace-api/*` are rewritten by nginx to `/api/v1/addons/*` and
  `/api/v1/marketplace/addons/*` of the upstreams below (`no-store`, 502 while they are missing).
- Those two and `/ui-addons` serve backend bodies on the dashboard origin, and the addons-manager
  sends unescaped user strings (addon names, monitor logs) as `text/html`. They therefore carry
  `Content-Security-Policy: default-src 'none'; sandbox`, `Content-Disposition: attachment` and
  `X-Content-Type-Options: nosniff`, so opening `/addons-api/<id>` in a tab cannot run script next
  to the refresh token in localStorage (fetch ignores all three). `add_header` in a location
  replaces the server-level ones, so every location repeats the full set; `nginx-headers.test.ts`
  and `e2e/tests/proxy-headers.spec.ts` check it. The Vite dev proxies add the same headers
  (`apps/shell/dev-proxy.ts`). `index.html` only gets `frame-ancestors`, `base-uri`, `object-src`
  and `form-action`: a `default-src` policy would have to include the API, Grafana and tile origins
  from the runtime `config.json` and the `/addon-assets` remotes, which nginx cannot know.
  `/addon-assets/<name>/api/` hides the backend's own `Content-Disposition` first, because `add_header`
  appends and two different values make Chromium fail the response; the `$addon_api_disposition` map
  keeps a backend's `attachment; filename=...`, and `dev-proxy.ts` follows the same rule. Its
  `proxy_read_timeout` of 360s is longer than the one in addon containers (300 to 330s), so that their
  proxy gives up first.

  | env                      | default                     | meaning                                  |
  | ------------------------ | --------------------------- | ---------------------------------------- |
  | `ADDONS_MANAGER_ADDRESS` | `root_addons_manager:11101` | upstream of `/ui-addons`, `/addons-api/` |
  | `MARKETPLACE_ADDRESS`    | `marketplace_manager:11102` | upstream of `/marketplace-api/`          |

- `/addon-assets/<name>/api/` carries the addon's own backend (through the addon container's
  `/api/`), WebSockets included, and gets the same sandbox headers; an `attachment` of the backend
  keeps its file name. Its path comes raw from `$request_uri` through a `map`, because nginx would
  decode `%2F` in an id; the same map answers 400 for `..` in any spelling. The addon template's nginx
  does the same one hop later. In `pnpm dev`, an addon that has neither an override nor an entry in
  `ADDON_ASSETS` (for production builds) answers 404 (`addonAssetsNotFound` in `vite.config.ts`), not
  the SPA's index.html.

- In the compose stack the dashboard's `API_URL` points at `tools/mock-system-manager` on host port
  10010 (the browser calls the API directly). The e2e fixtures log in by seeding a refresh token
  (`loggedInAs` option, default `Admin`) and reset both mocks around every test. Only for the suite,
  the stack has `addonui-echo` (answers with the raw request path) and the alias
  `addonui-local--example` on the example container. `serveNewExampleBuild()` in `fixtures.ts`
  simulates an upgraded build and replaces a text of `ExamplePage.tsx` (`EXAMPLE_BANNER`).

## Versions

- TypeScript stays on 6.0.x: typescript-eslint 8 supports `<6.1`.
- ESLint stays on 9: eslint-plugin-jsx-a11y supports only up to 9.
- React Router is v8 (data mode). v8 removed `react-router-dom`; everything comes from
  `react-router`.
- pnpm 12 refuses install scripts that are not listed in `allowBuilds` (pnpm-workspace.yaml) and
  holds back very fresh releases (`minimumReleaseAgeExclude`).
- MSW is v3: unhandled requests are configured with `onUnhandledFrame` (not
  `onUnhandledRequest`), and `msw/vite` serves the worker script in `dev:mock` mode.
- `packages/api`, `packages/mocks` and `tools/*` run under plain Node (type stripping): relative
  imports need explicit `.ts` extensions and only erasable TypeScript syntax is allowed.
- tsdown 0.23 (rolldown, like Vite 8) builds the public packages unbundled, one file per source
  file. API Extractor 7.60 bundles TS 6.0.3. The package tsconfigs set `stableTypeOrdering`,
  otherwise TS 6 prints inferred unions in varying order and the API reports flap.
- `@types/geojson` is a dependency (not a devDependency) of `@oakestra/ui` because `map.d.ts`
  references it.

## Backend quirks (system-manager)

Checked against a real system-manager; the mocks reproduce them.

- Most responses have no schema in the OpenAPI spec, so `paths` types say little about responses;
  the Zod models are the source of truth. Request bodies are typed by the models too (the spec
  documents `organization` for login, the backend reads `organization_name`).
- Error bodies vary: `{message}`, `{msg}` (JWT errors, 401 or 422), `{code, status}` (the message
  is lost) or plain strings. `ApiError.message` normalizes them.
- `GET /applications/{userId}` takes the user's `_id` (not the name) and answers a mismatch with
  401, not 403. `GET /user/{name}` and `GET /permission/{name}` only work for the caller (403).
  `PUT /user/{name}` is Admin only, even for one's own email. `/users/` returns password hashes
  and also password reset token documents (dropped by the model).
- `POST /service/` answers 200 even when services failed: `deployed_services` and
  `failed_services` are `{service_name, status, message?}` objects (no ids), and `job_id` is the
  last inserted service, which may be one that was rolled back. A service whose round-robin IP
  is already allocated (net-manager) fails with a message; a copy must therefore not carry the
  original's `rr_ip`/`RR_ip`. Unikernel services need `arch` (e.g. `["amd64"]`), otherwise the
  backend raises a KeyError (500); containers never read it.
- A new instance request sets the service to `REQUESTED` at once but adds the instance to
  `instance_list` only after scheduling, so "no instances" does not mean "nothing requested".
- `PUT /service/{id}` returns 501 "Not implemented"; editing a service is not possible yet.
- addons-manager (11101, `/api/v1/addons`) and marketplace-manager (11102,
  `/api/v1/marketplace/addons`) do not authenticate requests (CORS only), so the Admin-only addon
  pages are a convenience, not a security boundary, until both verify the Oakestra JWT. The shell
  sends the bearer token anyway. The addons-manager returns `json.dumps(...)` strings (Content-Type
  `text/html`), the marketplace real JSON. `POST /addons` is 400 if the definition is installed
  (installing unapproved ones works), 500 for an unknown marketplace id. `DELETE /addons/<id>`
  only moves a not yet `disabled` addon to `disabling` (200 with the addon); a `disabled` one is
  deleted (204); one stuck in `installing` can be sent to `disabling` too. A path id that is
  not an ObjectId is an unhandled exception in both backends (500 HTML). The marketplace list
  shows approved definitions only; its schema rejects unknown fields with a flask-smorest 422
  (`{code, status, errors: {json: {ui: ["Unknown field."]}}}`, nested as `services.0.image`) and
  does not return `ui`. The `ui` block (`{service, sdk}`) and `GET /ui-addons` are planned, the
  models treat `ui` as optional. The monitor only sees a container crash on a later 30s loop
  (one restart first): an install goes `installing` -> `active` (`docker run` is detached), and
  `failed` / `partially_active` with logs follows 30-90s later. A failure while installing is
  `failed` with `status_details: {}` and no logs.
- The token's `organization` claim is an organization id, the root organization's id when the
  user logged in without one (never the string "root"). Use it as the SLA `customerID`.
- Cluster figures are sums over the workers, not capacities: `memory_in_mb` is the memory still
  AVAILABLE (summed `mem.Available`, not the installed total), `memory_percent` the mean usage
  (so "X% of Y" is wrong), and `vcpus` the total core count. The root scheduler's cluster filter
  checks only virtualization, `vcpus`, memory, GPUs (docker only; `vram` is per GPU and without
  `vgpus` means one), a direct constraint and CSI drivers; the
  placement explanation (`modules/applications/src/services/placement.ts`) replays exactly that
  and lists everything else as not evaluated. Passing means "not ruled out", never "will run".
- Node engines advertise `docker`, `unikernel`, `crosvm` and `runc`, never `vm`. Clusters address a
  service by `name.namespace`, so that pair must be unique per application; the form and the import
  check it. Organization names have to be unique too and `root` is reserved, which only the dialog
  enforces.
- A cluster's `active` is computed by the backend on every read. `clusterReportState(cluster)`
  (`@oakestra/api`) tells `reporting` from `silent` (stopped reporting, keeps last-known values,
  shown stale and never counted in capacity) and `never-reported` (no `last_modified_timestamp`,
  no values). `modules/infrastructure/src/lib.ts` is the one place that maps it to presentation;
  silent is abnormal but not an error, so it is neutral and hatched, not red. A failed placement
  can sit only on an instance (`NO_WORKER_CAPACITY`), see `placementFailureStatus`.
- Instance metrics are numeric strings, instance history uses ISO timestamps, cluster history
  epoch seconds; `memory_percent` of instances holds bytes. The models normalize all of it.
- `/clusters/active` repeats `virtualization` entries per node (deduplicated by the model).
  `/clusters/` and `/clusters/active` need no token.
- Password reset emails link to `http://<host>/resetPassword/<token>`; the shell redirects that
  path to `/reset-password/:token`.

## Command palette

"Find or run anything" (Ctrl or Cmd K, and a button in the header) is `app/layouts/CommandPalette.tsx`
plus `app/layouts/command-palette/`. Its contract (`command.actions`, `command.sources`,
`CommandContext`) is in the SDK (`extension-points.ts`) and `docs/addons/reference.md`.

- The shortcut and button are on every page, the dialog body is `React.lazy` because it pulls in
  cmdk. It sits in its own error boundary. The shortcut does nothing while another modal is open.
- cmdk's `vimBindings` stays `false`: it is on by default and turns Ctrl+K into "move up", the
  key that closes the palette. `shouldFilter` is also `false`: matching is `match.ts`, so the
  order of groups and rows is ours. The selection is controlled: the top row until the user moves it,
  then their row. Enter before any result opens the first one when it arrives.
- Sources run through `useQueries` (`use-source-search.ts`: 150 ms debounce, `signal` from
  TanStack Query, short `gcTime`). `results.ts` caps a source at 20 results, gives `search` 5 s
  (`SEARCH_TIMEOUT_MS`, settled even when the source ignores `signal`), and validates every result
  with Zod: one bad result is dropped with a console warning, a non-array fails the source.
  A failing source shows a status line and never affects the others. Action definitions are
  validated with the addon definition (path XOR run, relative, no `..`).
- `ctx.navigate` accepts absolute app paths only (`assertAppPath`, so no other origin). An addon's
  `ctx.addon.path` is `buildAddonPath` with its base path. Built-in sources read the same query
  cache as the pages (`modules/applications/src/search.ts`: Admins read `allApplicationsQuery` and
  `allServicesQuery` but keep only their own applications, because detail pages are owner-scoped
  and anyone else's would open on a 404; others use `applicationsQuery`;
  `modules/infrastructure/src/search.ts`) through the SDK's `readCached` (`ensureQueryData` with
  `revalidateIfStale` and `meta.silent`), so typing is answered from the cache and a failed refresh
  does not toast.
- "New application" opens `/applications?new=1`, which the applications page turns into its
  create dialog (`useSearchParam('new')`), so it works from any page; `/users?new=1`,
  `/organizations?new=1`, `/profile?password=1` and `/addon-manager/marketplace?register=1` do the
  same. A user result opens `/users?q=<name>`, users have no page.
- The Account group (theme, log out) is made of shell-only entries (target kind `shell`), not of
  contributions.
- Remote addon entries carry a `SourceTag` (`SlotSource.remote`, `displayName`, `version`, filled
  by the registry; the SDK testing host takes them as `contributionSource`). Packages built into
  the dashboard are of kind `addon` but not remote, so `kind` alone cannot tell them apart.
- `useContributions` is used by the palette to read both points, the same way as for `nav.items`.

## Failures the shell shows

- `ContributionBoundary` renders a failed contribution inline, without a frame (it sits in cards,
  tab panels and bare pages): "<label> from <origin> failed to render" (origin is the addon's
  `displayName`, the label people know, falling back to its id), **Try again** (resets the
  boundary; its `aria-label` names the contribution) and a collapsed "Error details". A chunk load
  error (`chunk-load-error.ts`) offers **Reload page** instead, because the boundary cannot
  download the code again.
- The shell's own error screens are `PageMessage` states from `@oakestra/ui`: `NotFoundPage`
  (404 route), `ForbiddenPage` (`requireRole` and role-gated addon routes) and `RouteErrorPage`
  (`CrashState` "Could not show this page" with Reload page), all `standalone` so the title is the
  h1. As the `errorElement` of a layout route it gets `fullscreen` and renders in
  `StandaloneFrame` (centred, with the logo), which `ConfigErrorPage` shares, because no app
  chrome is around it then. `AppLoading` (`app/errors`) is the pulsing logo of the hydrate
  fallback. A page with data shows
  the same states inline through `QueryState`.
- `app/layouts/AddonIssuesNotice.tsx` tells Admins (with the addon manager enabled) about remote
  addons that are `incompatible`, `invalid` or `crashed` at once, and about `unreachable` and
  `timeout` ones after 30 s (`ADDON_ISSUE_GRACE_MS`, the container of a new install fails its first
  loads). Dismissals live in `sessionStorage` keyed by name,
  version and state. Linked packages never show up.

## Demo data

`packages/mocks/src/scenarios.ts` has `withPlacementDemo`, a `customize` function for
`createMockStore` that adds clusters (one silent, one never reported), instances, unplaced
services and service `connectivity` (frontend -> api -> cache, ingest -> process) for the by-cluster
board, the topology graphs and the placement panel. It is not in `backend.json` because unit
tests count the seed. `pnpm dev:mock` (`apps/shell/src/mock-api.ts`) always uses it, the HTTP
mock only with `PLACEMENT_DEMO=true` (`tools/mock-system-manager`). Ids are fixed and
timestamps relative to when the store is built.

## Online demo

A static build for GitHub Pages (`docs/demo.md`, section 3): `pnpm build:demo` runs
`vite build --mode demo` into `apps/shell/dist-demo/`, builds `example`, `carbon` and `flops` into
`dist-demo/addon-assets/<name>/`, writes the demo `config.json` (`apps/shell/demo/`), `404.html`
(Pages has no SPA fallback) and `.nojekyll`. `deploy-demo.yml` publishes it from `main`.

- The site lives below `DEMO_BASE` (default `/dashboard-v2/`). Files the shell serves itself go
  through `sitePath()` and the router gets `routerBasename()` (`core/base-path.ts`); both are no-ops
  at `/`. Router links and API URLs need nothing; a new hard-coded `/something` file URL does.
- MSW runs in a service worker below the base (`serviceWorkerUrl`). The addon mocks use
  `uiBlockSupport` and `withShowcaseAddons` (`packages/mocks/src/showcase.ts`): `carbon` installed,
  `flops` installable with a UI, the failure-test definitions dropped. The store resets on reload.
- Demo-only UI is `apps/shell/src/demo/` (login banner, `DemoBar`, the driver.js tour in
  `tour-steps.ts`). It is reached only through `import()` behind an inline
  `import.meta.env.MODE === 'demo'` check: a constant imported from another module does not stop
  Rolldown from emitting the chunk, and a static import of `demo/*` fails lint. `assert-prod-bundle`
  fails `pnpm build` when `oakestra-demo` (in every demo chunk) reaches `dist/`.
- Tour steps select existing test ids or `data-tour` attributes (`nav-group-<id>`,
  `application-services`, `cluster-widget-<source>-<item>`); renaming one breaks a step, which then
  is skipped after a timeout rather than failing.

## Mock addons manager

`tools/mock-addons-manager` serves the shared `@oakestra/mocks` addon backend (also behind the MSW
handlers `createAddonsHandlers`, `mockAddons` in unit tests) on one port: `/api/v1/addons`,
`/api/v1/marketplace/addons` and `/api/v1/ui-addons` (active installed addons whose definition has
a `ui` block). Installs go `installing` -> `active` after `INSTALL_DELAY_MS` (default 1500, compose
500), removals `disabling` -> `disabled`. `flaky-addon` and `broken-addon` go `active` first and
turn `partially_active` / `failed` (with `status_details` and `logs`) `MONITOR_DELAY_MS` later
(default 4000), like the real monitor; `install-error-addon` goes `failed` at once with `{}` and
no logs. Marketplace behavior follows the real one: unknown fields (including `ui`) are a 422,
responses never contain `ui`, non-ObjectId ids are a 500, and PATCH is a plain `$set` (it keeps
`status_details` and `logs`). The `uiBlockSupport` backend option (`UI_BLOCK_SUPPORT=true` for
the HTTP mock, set by the compose file and the shell's unit-test setup) stands in for the planned
backend: it accepts and returns `ui`, keeps the `ui` block of the `example` seed and thereby
`/ui-addons`. Without it the seed has no `ui` anywhere. Seed: `example` (ui block, installed, active),
`analytics` (partially_active), `legacy-exporter` (failed) installed; `flops`, `flaky-addon`,
`broken-addon`, `install-error-addon` installable; `community-tool` (under_review) and `rejected-addon`
(verification_failed) reachable by id only, like the real list that shows approved ones.

The `/__test` API predates the two backends and maps onto them: `PUT /__test/addons/<name>`
`{enabled?, version?, sdk?}` installs and activates (`enabled: true`) or sets `disabled`
(`enabled: false`) at once, `sdk` edits `ui.sdk` of the definition, `version` is only reported by
`/ui-addons`; unknown names get a definition with a ui block. Also `GET /__test/addons|state`,
`DELETE /__test/addons/<name>`, `PUT /__test/config {installDelayMs, disableDelayMs, reviewDelayMs, monitorDelayMs}`
and `POST /__test/reset` (keeps the delays).

## Addon manager

`features/addon-manager` (Admin only, one nav item "Addons", its page tabs are the only switch between the two) has two real routes under `/addon-manager`.
`AddonManagerLayout` is the one `<Page title="Addons">` with a `TabNav` (Installed and Marketplace,
with counts and a warning dot on Installed) and an `Outlet`; the two pages render only their
content. `installed` (DataList, detail sheet with an "Open settings" link for an addon that
declares `settings`, disable then remove, "Dashboard UI" column from the addon
registry showing `addonLabel(entry)`, the definition's `label` once loaded, plus a section for registry UIs without an installed record such as dev overrides) and
`marketplace` (card grid, install, register, delete a definition; "Register addon" is a header
action of the layout, shown on the marketplace route, and its dialog opens through `?register=1`,
so the empty state can offer the same action). `/addon-manager` and the old
`/settings/addons` redirect to `installed`; the prefix is not `/addons` because `/addons/:addonId/*`
belongs to addon pages. The installed query polls every 2.5s while an addon is installing or
disabling and every 10s otherwise (while the tab is visible), because the monitor reports crashes
of already `active` addons later. After 2 minutes in `installing` or `disabling` on the page
(`STUCK_AFTER_MS`; records have no timestamps) fast polling stops and an install offers "Disable
anyway", with a warning that a monitor mid-install may overwrite the status. A failed background
poll keeps the list and shows `QueryState`'s `staleNotice` (the query is `silent`, no toast per poll).
The detail sheet offers "Try again" for a failed dashboard UI unless the page has to be reloaded.

What a user starts (install, disable, review) is an `AddonOperations` entry (`api/operations.ts`, in
sessionStorage per user). `AddonWatcher`, mounted in `AppLayout`, announces how it ended on any page:
while an operation is open or an addon-manager page is shown it loads `AddonStatusWatcher`, which
polls, toasts the outcomes and calls `refreshUiAddons` when an addon becomes or stops being `active`.
An install stays watched for `CRASH_WATCH_MS` after `active`, because of the late monitor; no operation
stays open longer than `OPERATION_MAX_AGE_MS`. Disable reads the addon
first and does not send DELETE for one that is already `disabled` (the backend would delete it);
a 404 on remove counts as removed. A definition registered from the page starts `under_review` and is
not listed yet, so `useReviewOutcomes` (in `AddonStatusWatcher`) polls it by id (`marketplace.get`) until it
is `approved` or `verification_failed`, then refetches the marketplace and toasts the result; it
polls every `REVIEW_POLL_MS`, and less often after `REVIEW_SLOW_AFTER_MS`, because a real review
pulls every image. Environment values are never rendered, only their names.
Marketplace 422s are flattened by `messageFromErrorBody` into `ui: Unknown field.`; the register
dialog (a `FormDialog` with one text field) never shows JSON.parse's message, which quotes the pasted text, only line and column.

E2E: compose sets `ADDONS_POLL_INTERVAL_MS=1000`, which would mask a missing `refreshUiAddons`,
so addon-manager tests serve a `config.json` with a one hour interval (`withoutUiAddonsPolling`)
and wait for the `/ui-addons` request. Their timeouts are the configured backend delay plus one
shell poll plus slack.

## Conventions

- Plain hyphens only: no em or en dashes anywhere, including comments and docs.
- Comments explain why (decisions, invariants, traps), written for the next developer.
- Leave git staging and commits to the user.
