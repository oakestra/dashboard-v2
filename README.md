# Oakestra Dashboard

> [!WARNING]
> Dashboard v2 is a work in progress. Until the first stable release, the addon SDK
> (`@oakestra/dashboard-sdk`) and the other public packages may change without notice, including
> breaking changes.

The web dashboard for [Oakestra](https://www.oakestra.io/), the orchestration platform for edge
computing. Deploy and watch applications, manage clusters, users and organizations, and install
addons.

Addons can ship their own UI, which the dashboard loads at
runtime with [Module Federation](https://module-federation.io/). An addon can add pages, sidebar
entries, widgets and tabs without a new dashboard release.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.png">
  <img alt="Overview page of the Oakestra dashboard" src="docs/images/overview.png">
</picture>

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Deployment](#deployment)
- [Addon UIs](#addon-uis)
- [Development](#development)
- [Repository layout](#repository-layout)
- [Documentation](#documentation)

## Features

- **Applications and services**: create, edit and delete applications; create services from an
  SLA form, duplicate and delete them, deploy instances, and follow their status and metrics. A
  "By cluster" view shows what runs where, with health, CPU and memory lenses; services that are
  not placed explain which cluster checks they fail.
- **Infrastructure**: clusters on a map, with resources and usage history per cluster. Clusters
  that stopped reporting are marked silent and keep their last known values.
- **Command palette**: Ctrl or Cmd K opens "Find or run anything" for pages, actions and search
  over applications, services, clusters, users and organizations. Addons add their own actions and searches.
- **Users and organizations**: manage accounts, roles and organization members.
- **Addon manager**: install addons from the marketplace, follow their status and logs, and
  disable or remove them.
- **Addon UIs**: active addons extend the dashboard with their own pages and widgets, loaded at
  runtime from the addon's container.
- **Role-aware UI**: pages, sidebar entries, widgets and tabs adapt to the user's roles (Admin,
  Organization Admin, Application Provider, Infrastructure Provider). Addons can limit their
  contributions to roles too.
- **Light and dark mode**, with accessibility lint rules and checks in Storybook.

## Screenshots

| Applications                                            | Infrastructure                                              |
| ------------------------------------------------------- | ----------------------------------------------------------- |
| ![Applications list](docs/images/applications.png)      | ![Clusters on a map](docs/images/infrastructure.png)         |
| **Addon marketplace**                                   | **Installed addons**                                        |
| ![Addon marketplace](docs/images/addon-manager-marketplace.png) | ![Installed addons](docs/images/addon-manager-installed.png) |
| **A page contributed by an addon**                      | **A tab contributed by an addon**                           |
| ![Example addon page](docs/images/addon-page.png)       | ![Addon tab on an application](docs/images/application-detail-addon-tab.png) |
| **Application topology**                                | **Infrastructure topology**                                 |
| ![Services placed in clusters, with the details of one service](docs/images/topology-application.png) | ![Root orchestrator, clusters and workers, with a failed worker selected](docs/images/topology-infrastructure.png) |
| **Hover preview**                                       | **Why a service cannot be placed**                          |
| ![Preview card of a cluster](docs/images/topology-hover.png) | ![Placement diagram of a service no cluster can take](docs/images/placement-diagram.png) |

## Quick start

**No install:** the [online demo](https://oakestra.io/dashboard-v2/) runs the dashboard in
your browser with simulated clusters, a few addons and a guided tour.

The fastest way to see the dashboard, including a working addon, is the demo stack. It runs
the dashboard with mock Oakestra backends, so you need nothing but Docker:

```sh
docker compose -f compose.dev.yml up --build -d
```

Open <http://localhost:8080> and log in as `Admin` with the password `Admin`.

[Try the addon demo](docs/demo.md) walks you through it: turn the example addon on and off,
release a new version, break it on purpose and change its code.

### Run from source

You need Node.js 24 and pnpm 12 (`corepack enable` picks the version from `package.json`).

```sh
pnpm install
pnpm dev:mock   # http://localhost:5173, all backends mocked in the browser
```

`pnpm dev:mock` uses a demo scenario with more clusters (one silent), instances and unplaced
services, so the by-cluster view of Applications and the placement explanation have something to
show. The mock system manager used by the Docker stack has the same data with
`PLACEMENT_DEMO=true`.

Log in as `Admin`, `alice`, `bob`, `carol` or `dave`. The password is the username. Each user has
different roles, so you can see how the UI changes per role.

To work against a real Oakestra root orchestrator on `http://localhost:10000`, run `pnpm dev`
instead. Change the API address in
[`apps/shell/public/config.json`](apps/shell/public/config.json).

## Deployment

The dashboard is a static app served by nginx, published as the image
`ghcr.io/oakestra/dashboard-v2`: `latest` is the newest release, a release `v1.2.3` is also
tagged `v1.2` and `v1`, a prerelease like `v1.3.0-rc.1` only gets its own tag, and `main` (plus
`sha-<commit>`) is the current `main` branch. The image reads its configuration from environment
variables when the container starts:

| Variable                  | Default                     | Description                                                                 |
| ------------------------- | --------------------------- | --------------------------------------------------------------------------- |
| `API_URL`                 |                             | URL of the system-manager API as the browser sees it, e.g. `https://oakestra.example/api` |
| `API_ADDRESS`             |                             | Alternative to `API_URL`: `host:port` of the system-manager, becomes `http://<API_ADDRESS>/api` |
| `GRAFANA_URL`             |                             | Optional. Adds a Grafana link to the sidebar and the infrastructure page   |
| `MAP_STYLE_URL`           | public CARTO styles         | Optional. MapLibre style URL of the basemap, see [Maps and privacy](#maps-and-privacy) |
| `MAP_STYLE_DARK_URL`      | `MAP_STYLE_URL`             | Optional. Basemap for the dark theme                                        |
| `ADDONS_MANAGER_ADDRESS`  | `root_addons_manager:11101` | Addons manager, reached by nginx (`/ui-addons`, `/addons-api/`)             |
| `MARKETPLACE_ADDRESS`     | `marketplace_manager:11102` | Marketplace manager, reached by nginx (`/marketplace-api/`)                 |
| `ADDONS_POLL_INTERVAL_MS` | `15000`                     | How often the dashboard checks for added or removed addon UIs, in milliseconds (at least `1000`) |
| `PRESET_URL`              |                             | Optional. URL of a [deployment preset](docs/addons/presets.md), e.g. `/preset.json` for a mounted file |
| `DNS_RESOLVER`            | `127.0.0.11`                | DNS server nginx uses for the upstreams above (Docker's by default)         |

### Maps and privacy

The dashboard's own fonts and scripts are served from the dashboard itself. The one exception is the
basemap: pages with a map (infrastructure, cluster and instance details, the location constraint of
the service form) load its style, tiles and label fonts from a tile server, which sees the viewer's
IP address. By default that is the public [CARTO](https://carto.com/basemaps) server, a US host.

If that transfer is not acceptable for your deployment, for example under the GDPR, serve the tiles
yourself and set `MAP_STYLE_URL` (and `MAP_STYLE_DARK_URL` for a separate dark style). The dashboard
then contacts no third party for maps, as long as your style does not reference one for its tiles,
sprites or glyphs. With only one of the two set, it is used for both themes. Otherwise cover the
public tile server in your privacy notice.

Either `API_URL` or `API_ADDRESS` is required. Example:

```sh
docker run -p 8080:80 -e API_ADDRESS=10.0.0.5:10000 ghcr.io/oakestra/dashboard-v2
```

nginx starts even when the addons manager or an addon container is missing; the addon features
then stay empty until they are reachable. Addon UI containers must be named `addonui-<name>` and
be on the same Docker network as the dashboard, see [Packaging an addon](docs/addons/packaging.md).

## Addon UIs

An addon UI is a small React app in its own container. The dashboard asks the addons manager
which addons are active, downloads their code and plugs it into the page:

```mermaid
sequenceDiagram
  participant B as Browser (dashboard)
  participant M as Addons manager
  participant A as Addon container addonui-name
  B->>M: GET /ui-addons
  M-->>B: [{ name, version }]
  B->>A: GET /addon-assets/name/mf-manifest.json
  A-->>B: manifest with the SDK version range
  B->>B: check the range
  B->>A: GET the files it names
  A-->>B: addon code
  B->>B: validate the definition, add pages, nav entries, widgets, tabs
```

An addon declares what it adds with `defineAddon` from `@oakestra/dashboard-sdk`:

```tsx
import { defineAddon } from '@oakestra/dashboard-sdk';

export default defineAddon({
  label: 'Example',
  routes: [{ index: true, Component: ExamplePage }],
  contributions: {
    'nav.items': [{ id: 'main', label: 'Example', path: '' }],
    'home.widgets': [{ id: 'hello', title: 'Example addon', component: HelloWidget }],
  },
});
```

Start with the [addon developer guide](docs/addons/README.md). The reference addon in
[`addons/example`](addons/example) uses every extension point.

## Development

| Command                                     | What it does                                                   |
| ------------------------------------------- | -------------------------------------------------------------- |
| `pnpm dev`                                  | Shell on <http://localhost:5173> against the API in `apps/shell/public/config.json` |
| `pnpm dev:mock`                             | Shell with all backends mocked in the browser, with the richer demo scenario |
| `pnpm --filter @oakestra/addon-example dev` | Example addon dev server on <http://localhost:5174>            |
| `pnpm storybook`                            | Storybook of the UI components on <http://localhost:6006>      |
| `pnpm lint`                                 | ESLint (including import boundaries) and Prettier              |
| `pnpm typecheck`                            | TypeScript in every package                                    |
| `pnpm test`                                 | Unit tests (Vitest, with MSW mocks)                            |
| `pnpm build`                                | Production build of every package                              |
| `pnpm build:demo`                           | Static online demo in `apps/shell/dist-demo` ([docs](docs/demo.md#3-the-online-demo)) |
| `pnpm e2e`                                  | Playwright suite against the demo stack (start it first)       |
| `pnpm gen:api`                              | Refresh the API types from a running system-manager            |
| `pnpm api:check`                            | Compare the public types of the npm packages with their API reports |
| `pnpm api:update`                           | Rewrite the API reports after an intended API change           |
| `pnpm pack:check`                           | Build the example addon and a freshly generated one outside the repository against the packed packages |
| `pnpm pack:local`                           | Pack the npm packages into `.local-packages/` and print the overrides for an addon repository ([docs](docs/addons/packaging.md#working-against-unreleased-packages)) |
| `pnpm create:addon <name>`                  | Create a new addon UI in `addons/<name>` (`--prefix`, `--label`, `--port`, `--dir`) |

Before you open a pull request, run:

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

If you changed the public types of the SDK, `@oakestra/ui` or `@oakestra/api`, also run
`pnpm api:update` and commit the updated reports (see [Releasing](#releasing)).

Changes to addon loading, nginx, Docker or the SDK also need the end-to-end suite:

```sh
docker compose -f compose.dev.yml up --build -d
pnpm e2e
```

CI runs the same steps on every pull request. Commit messages follow
[Conventional Commits](https://www.conventionalcommits.org/) (`feat: ...`, `fix: ...`).

The shell is React 19, React Router 8, TanStack Query, Tailwind CSS 4 and shadcn/ui components,
built with Vite. [AGENTS.md](AGENTS.md) has the detailed conventions (feature modules, query keys,
mutations, tests, styling, import boundaries).

## Releasing

`@oakestra/dashboard-sdk`, `@oakestra/ui`, `@oakestra/api` and the lint preset
`@oakestra/eslint-config` are prepared for npm so that addons can live in their own
repositories. [`release-packages.yml`](.github/workflows/release-packages.yml) publishes them to
GitHub Packages for now, and to npmjs.com as well once we own the `@oakestra` scope there.
Installing from GitHub Packages needs a GitHub token with `read:packages`, even for public
packages:

```ini
# .npmrc
@oakestra:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Every published version goes under one of three dist-tags:

| Dist-tag         | What it is             | How it's published                                                                      | Example           |
| ---------------- | ---------------------- | --------------------------------------------------------------------------------------- | ----------------- |
| `latest`         | A release              | Merging a PR that ran `pnpm version-packages`, outside pre mode                         | `0.2.0`           |
| `beta` (or `rc`) | A prerelease           | The same while Changesets is in pre mode                                                | `0.3.0-beta.1`    |
| `canary`         | A snapshot of a commit | A push to `main` that changes a package and doesn't release, or a manual "snapshot" run | `0.2.1-canary.57` |

- Releases use [Changesets](https://github.com/changesets/changesets). Run `pnpm changeset` in a
  PR that changes a package and describe the change. To release, open a PR that runs
  `pnpm version-packages`, which bumps the versions and writes the changelogs. Merging it
  publishes under `latest` and tags `<name>@<version>`. The four packages always share one
  version.
- Prereleases use Changesets pre mode (`pnpm changeset pre enter beta`, see
  [`.changeset/README.md`](.changeset/README.md)) and publish under that dist-tag
  (`pnpm add @oakestra/dashboard-sdk@beta`).
- Every push to `main` that changes a package and doesn't release publishes a snapshot with a
  version like `0.1.2-canary.42` under the dist-tag `canary`. To publish another branch that
  way, run the workflow by hand with "snapshot" checked.

Package versions don't follow the image's `v*` tags. Addons are checked against the SDK and ui
versions, so those only move when the packages change.

Inside this repository every package exports its TypeScript sources, which the shell, Vite and
Module Federation use directly. `pnpm build` also builds the SDK, ui and api into `dist/` with
[tsdown](https://tsdown.dev) (ES modules and type declarations), and `publishConfig` in its
`package.json` points `exports` at `dist/` when the package is packed. `pnpm pack` and
`pnpm publish` rebuild `dist/` first (`prepack`).

Every public entry (`.`, `./federation`, `./testing`, `./vite`, the ui subpaths) has an API report,
`packages/<name>/api-report/<entry>.api.md`, generated by
[API Extractor](https://api-extractor.com) from the built declarations. CI fails when the types
change and the report does not. After an intended change, run `pnpm api:update` and commit the
reports; their diff is what reviewers check against semver (see
[SDK versions](docs/addons/packaging.md#sdk-versions-and-compatibility)).

Before a release:

```sh
pnpm build
pnpm api:check    # public types match the committed reports
pnpm pack:check   # packs the four npm packages, copies addons/example out of the repository and
                  # generates a fresh addon, installs the tarballs, runs typecheck, tests and build
                  # (and lint in the generated one)
```

`pnpm pack:check --dir <empty directory outside the repository>` keeps the copy for a closer look.

## Repository layout

```text
apps/shell                  The dashboard (host app)
  src/core                  Platform: config, auth, API client, theme, extension registry, addon runtime
  src/features/<name>       Built-in features: overview, addon-manager, profile, ...
modules/<name>              Features as addon packages linked into the shell: applications, infrastructure, ...
packages/dashboard-sdk      The public contract addons build against (@oakestra/dashboard-sdk)
packages/ui                 Shared UI components and Tailwind theme (@oakestra/ui)
packages/api                Typed client for the Oakestra system-manager API (@oakestra/api)
packages/mocks              Mock backends for tests and the demo
addons/example              Reference addon, also used by the e2e suite
tools/mock-addons-manager   Mock addons manager and marketplace for the demo stack
tools/mock-system-manager   Mock system-manager for the demo stack
tools/create-addon          Generator behind `pnpm create:addon` (template in `template/`)
tools/package-checks        API report and pack checks for the published packages
e2e                         Playwright end-to-end tests
docs                        Documentation
```

## Documentation

- [Try the addon demo](docs/demo.md): run the demo and experiment with addon UIs.
- [Building addon UIs](docs/addons/README.md): concepts and a step-by-step tutorial.
- [SDK reference](docs/addons/reference.md): `defineAddon`, extension points, hooks and components.
- [Testing addons](docs/addons/testing.md): check a definition and test pages against a fake backend.
- [Packaging an addon](docs/addons/packaging.md): build, container, marketplace entry and versioning.
- [Deployment presets](docs/addons/presets.md): pick built-in features, rename sidebar items and bundle addons per deployment.
- [Troubleshooting addons](docs/addons/troubleshooting.md): common problems and how to fix them.

## License

[Apache 2.0](LICENSE)
