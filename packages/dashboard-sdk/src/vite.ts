/**
 * Vite plugin for addon UIs: the Module Federation setup the shell expects, the build and Vitest
 * defaults that go with it, a check that the addon's CSS cannot override the shell's classes, checks
 * of the classes in the addon's source and a warning about code that loads on every page.
 *
 * Loaded by Node from an addon's vite.config.ts (like `./federation`): no browser-only imports,
 * explicit `.ts` extensions on relative imports. Not part of `sharedDeps`, it never runs in the
 * browser.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';

import { federation } from '@module-federation/vite';
import type { Plugin, Rolldown, UserConfig } from 'vite';

import {
  assertValidPrefix,
  checkClassPrefix,
  describePrefixProblem,
  findUnusedClasses,
  formatClassIssues,
  scanClasses,
  type ClassCandidate,
  type ClassIssue,
} from './css-prefix.ts';
import { sharedDeps, withoutFallback } from './federation.ts';
import { SDK_VERSION } from './version.ts';

export interface AddonBackendProxy {
  /** Where the backend runs in development, e.g. `http://localhost:8000`. */
  target: string;
  /**
   * Turns the path the browser asked for (`/api/pools?all=1`) into the backend's. Drops `/api` by
   * default, as the nginx config of the addon template does in the image.
   */
  rewrite?: (path: string) => string;
}

export interface OakestraAddonOptions {
  /**
   * The name of the build: of the Module Federation container and in the manifest. Lowercase
   * letters, digits and `-`. The dashboard may run the same build under another name (installed
   * from a tap, registered locally), so source files read that one with `useAddonContext()` or
   * `useAddonQueryKey()`.
   */
  name: string;
  /**
   * The Tailwind prefix of the addon's classes, the same value as `prefix(...)` on the
   * `@oakestra/ui/addon-theme.css` import in addon.css. Lowercase letters only. The build fails when
   * the emitted CSS has a class selector without it, unless the element is inside one that has it
   * (`.ex\:x .title`). It also fails for a rule without any class (`body`, `*`).
   */
  prefix: string;
  /**
   * Class names of a library whose stylesheet the addon ships (a terminal, a code editor), exact
   * or as a pattern: `['xterm', /^cm-/]`. Rules for such an element and what is inside it pass the
   * prefix check. Never list a name the dashboard could use too, the rules would apply there as well.
   */
  allowedClasses?: readonly (string | RegExp)[];
  /** The module exposed as `./addon`, whose default export is `defineAddon({...})`. */
  entry?: string;
  /**
   * Port of `vite` (dev) and `vite preview`, with `strictPort` on. Defaults to a port derived
   * from `name` (`defaultAddonPort`), so addons get different ports without coordinating; set it
   * when something else (an override URL in docs, a compose file) names the port.
   */
  port?: number;
  /**
   * The addon's own backend in development: the dev server (and `vite preview`) proxies `/api/` to
   * it, as the nginx of the addon's image does in a deployment, and the dashboard's dev server
   * sends `useAddonApi()` requests of an overridden addon there. A URL, or an object to change how
   * paths are rewritten.
   */
  backend?: string | AddonBackendProxy;
  /**
   * Whether the class checks of the addon source fail the build. They report a prefix that is not
   * the first segment (`sm:ex:flex`, which Tailwind ignores), classes Tailwind generated no CSS
   * for, `!important`, literal colors and font sizes in arbitrary values, Tailwind's default
   * palette, gradients and shadows above `shadow-xs`. With `false` (the default) each one is a
   * warning with file, line and a suggestion; with `true` the build fails with the full list. The
   * dev server always only warns. A comment `oakestra-style-ignore` (optionally followed by rule
   * names) on the same or the previous line silences a line.
   *
   * The default becomes `true` in a later release. The check for unprefixed selectors in the
   * emitted CSS is independent of this option and always fails the build.
   */
  strict?: boolean;
}

/** The rule of the shell for `/ui-addons` names and of the nginx `/addon-assets/<name>/` proxy. */
const ADDON_NAME = /^[a-z0-9-]+$/;

/** Where `defaultAddonPort` puts addons: above the shell's 5173 and the ports set explicitly. */
const DERIVED_PORT_FIRST = 5200;
const DERIVED_PORT_COUNT = 800;

/** The definition registered in the marketplace, next to vite.config.ts in the addon template. */
const MARKETPLACE_DEFINITION = 'marketplace-definition.json';

/**
 * The Module Federation container name. The runtime stores the container under it on `window` and
 * deletes it there when the addon is loaded again, so the bare name of an addon called `history`
 * would take `window.history` along.
 */
const containerName = (name: string) => `oakestra_addon_${name.replaceAll('-', '_')}`;

/** What `^` keeps together: the major version, below 1.0.0 the minor. */
function breakingVersion(range: string): string | undefined {
  const [, major, minor] = /^[\^~]?(\d+)\.(\d+)/.exec(range) ?? [];
  return major === '0' ? `0.${minor}` : major;
}

/**
 * The range in the marketplace definition is typed by hand, and the dashboard skips an addon
 * whose range excludes its SDK without looking at the bundle. Forgetting to raise it with an SDK
 * upgrade would keep a working addon out.
 */
function describeStaleSdkRange(root: string): string | undefined {
  const file = join(root, MARKETPLACE_DEFINITION);
  if (!existsSync(file)) return undefined;
  const { ui } = JSON.parse(readFileSync(file, 'utf8')) as { ui?: { sdk?: unknown } };
  if (typeof ui?.sdk !== 'string') return undefined;
  const declared = breakingVersion(ui.sdk);
  if (declared === undefined || declared === breakingVersion(SDK_VERSION)) return undefined;
  return (
    `${MARKETPLACE_DEFINITION}: ui.sdk is "${ui.sdk}", but this addon is built with ` +
    `@oakestra/dashboard-sdk ${SDK_VERSION}. Set it to "^${SDK_VERSION}".`
  );
}

/**
 * The dev port of an addon that sets none: a stable hash of its name into 5200 to 5999, the same
 * on every machine, so the override URL of an addon never changes. Two names can collide; give
 * one of them a `port` then (`strictPort` reports the clash on start).
 */
export function defaultAddonPort(name: string): number {
  // FNV-1a: tiny, well spread over short strings, and no Node crypto in a config file.
  let hash = 0x811c9dc5;
  for (let index = 0; index < name.length; index++) {
    hash = Math.imul(hash ^ name.charCodeAt(index), 0x01000193) >>> 0;
  }
  return DERIVED_PORT_FIRST + (hash % DERIVED_PORT_COUNT);
}

/** Registers jest-dom, unmounts after each test and polyfills what jsdom lacks. */
const TEST_SETUP = '@oakestra/dashboard-sdk/testing/setup';

/**
 * Vitest's own 5 seconds are too few for the first test of a file on a busy CI machine, which also
 * waits for its modules. Above the `asyncUtilTimeout` of the setup file, so a stuck `findBy` still
 * reports what it was waiting for.
 */
const TEST_TIMEOUT_MS = 30_000;

/**
 * The part of Vitest's `test` options the plugin fills in. Spelled out instead of imported from
 * `vitest/config`, which is an optional peer and would make every addon's config need it.
 */
interface VitestDefaults {
  environment?: string;
  css?: unknown;
  testTimeout?: number;
  setupFiles?: string | string[];
  server?: { deps?: { inline?: (string | RegExp)[] } };
}

const CSS_REQUEST = /\.css(?:$|\?)/;
const SCRIPT_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const NOT_STYLESHEET = /[?&](?:raw|url)\b/;

/**
 * What an addon may load on every dashboard page, before minification, which is what the bundler
 * reports per module. Addons with lazy pages have 9 to 36 kB there, addons that import their pages
 * 104 kB and more (74 to 244 kB minified).
 */
const STARTUP_LIMIT = 60_000;

const kilobytes = (size: number) => `${Math.round(size / 1000)} kB`;

/** `src/pages/JobsPage.tsx`, or the package for a module of a dependency. */
function describeModule(id: string, root: string): string {
  const dependency = id.split('/node_modules/').slice(1).at(-1);
  if (dependency === undefined) return relative(root, id);
  return dependency
    .split('/')
    .slice(0, dependency.startsWith('@') ? 2 : 1)
    .join('/');
}

/**
 * The message for an addon that loads too much at startup: everything reachable from the chunk of
 * the entry without a dynamic import. The shell evaluates that on each page it shows, the login
 * excepted, whether or not the user ever opens the addon.
 */
function describeStartupCode(
  bundle: Rolldown.OutputBundle,
  entryFile: string,
  root: string,
): string | undefined {
  const start = Object.values(bundle).find(
    (output) => output.type === 'chunk' && entryFile in output.modules,
  );
  if (start === undefined) return undefined;

  const sizes = new Map<string, number>();
  const seen = new Set<string>();
  const queue = [start.fileName];
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    const chunk = bundle[file];
    if (seen.has(file) || chunk?.type !== 'chunk') continue;
    seen.add(file);
    queue.push(...chunk.imports);
    for (const [id, module] of Object.entries(chunk.modules)) {
      // Virtual modules are the glue to the shared packages and Vite's own helpers.
      if (id.startsWith('\0') || id.startsWith('virtual:')) continue;
      const name = describeModule(id.replace(/\?.*$/, ''), root);
      if (name.startsWith('@module-federation/') || name in sharedDeps) continue;
      sizes.set(name, (sizes.get(name) ?? 0) + module.renderedLength);
    }
  }

  const total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
  if (total <= STARTUP_LIMIT) return undefined;
  const largest = [...sizes].sort(([, a], [, b]) => b - a).slice(0, 5);
  return [
    `The dashboard loads ${kilobytes(total)} of this addon on every page, before minification. ` +
      `More than ${kilobytes(STARTUP_LIMIT)} usually means that pages are imported directly. The largest parts:`,
    ...largest.map(([name, size]) => `  ${name} (${kilobytes(size)})`),
    "Load pages when they are opened: const JobsPage = lazy(() => import('./pages/JobsPage')).",
  ].join('\n');
}

/**
 * Plugins for an addon UI's vite.config.ts, next to `react()` and `tailwindcss()`:
 *
 * ```ts
 * plugins: [react(), tailwindcss(), oakestraAddon({ name: 'insights', prefix: 'ins' })]
 * ```
 *
 * Settings of your own vite.config.ts win over the defaults set here (`base`, `build.target`,
 * `server`, `preview`, and for Vitest `test.environment`, `test.css`, `test.testTimeout`,
 * `test.setupFiles`). The federation options are the contract with the shell and fixed.
 */
export function oakestraAddon(options: OakestraAddonOptions): Plugin[] {
  const {
    name,
    prefix,
    entry = './src/index.tsx',
    strict = false,
    allowedClasses,
    backend,
  } = options;
  if (typeof name !== 'string' || !ADDON_NAME.test(name)) {
    throw new Error(
      `oakestraAddon(): name ${JSON.stringify(name)} is not a valid addon name. Use lowercase ` +
        `letters, digits and "-" (^[a-z0-9-]+$): it must equal the addon name in /ui-addons.`,
    );
  }
  assertValidPrefix(prefix);
  const port = options.port ?? defaultAddonPort(name);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`oakestraAddon(): port ${JSON.stringify(port)} is not a valid port.`);
  }

  const backendProxy = typeof backend === 'string' ? { target: backend } : backend;

  let root = process.cwd();
  let serving = false;
  // Dev warns once per stylesheet version: Tailwind regenerates the CSS on every new class.
  const lastWarning = new Map<string, string>();
  // Per file, so a module transformed again in watch mode replaces its old results.
  const sourceIssues = new Map<string, ClassIssue[]>();
  const sourceCandidates = new Map<string, ClassCandidate[]>();
  const lastSourceWarning = new Map<string, string>();

  /** The addon's own script files; dependencies, virtual modules and `?raw` imports are not. */
  const isOwnScript = (id: string) =>
    SCRIPT_FILE.test(id) && id.startsWith(`${root}/`) && !id.includes('/node_modules/');

  const addon: Plugin = {
    name: 'oakestra-addon',

    config(userConfig, { command }): UserConfig & { test: VitestDefaults } {
      const { server = {}, preview = {}, build = {} } = userConfig;
      const test = (userConfig as { test?: VitestDefaults }).test ?? {};
      const devPort = server.port ?? port;
      return {
        // Relative asset URLs in production, where the addon is served below
        // /addon-assets/<name>/; absolute ones from the dev server.
        base: userConfig.base ?? (command === 'build' ? './' : '/'),
        // The SDK's test host imports @oakestra/ui without declaring it, so it has to be looked up
        // from the addon (see test-page-chrome.tsx).
        resolve: { dedupe: ['@oakestra/ui'] },
        // The federation runtime uses top-level await.
        build: { target: build.target ?? 'esnext' },
        server: {
          port: devPort,
          strictPort: server.strictPort ?? true,
          // The shell runs on another origin. `origin` makes dev asset URLs absolute, otherwise
          // the browser asks the shell for them.
          origin: server.origin ?? `http://localhost:${devPort}`,
          cors: server.cors ?? true,
          // `vite preview` takes over the proxy of `server`.
          ...(backendProxy && {
            proxy: {
              '/api/': {
                target: backendProxy.target,
                changeOrigin: true,
                ws: true,
                rewrite: backendProxy.rewrite ?? ((path) => path.replace(/^\/api/, '')),
              },
            },
          }),
        },
        preview: {
          port: preview.port ?? devPort,
          strictPort: preview.strictPort ?? true,
          cors: preview.cors ?? true,
        },
        // Vitest reads vite.config.ts when there is no vitest.config.ts, so these make a separate
        // test config unnecessary; Module Federation switches itself off under Vitest. Vite merges a
        // plugin's result over the user config and concatenates arrays, so each value repeats the
        // user's own, and `setupFiles` is only added when the addon lists none (to keep ours, list
        // it too).
        test: {
          environment: test.environment ?? 'jsdom',
          // The Tailwind entry is built by the Vite plugin; tests do not need styles.
          css: test.css ?? false,
          testTimeout: test.testTimeout ?? TEST_TIMEOUT_MS,
          ...(test.setupFiles === undefined ? { setupFiles: [TEST_SETUP] } : {}),
          // Installed from the registry, these are externalized and loaded by Node, which cannot
          // import the stylesheets their heavy components pull in (React Flow, MapLibre). The SDK
          // is here because its test host imports @oakestra/ui: loaded by Node it would get a
          // second copy, whose contexts the addon's components do not read.
          server: {
            deps: { inline: [/@oakestra\/ui/, /@oakestra\/dashboard-sdk/, /@xyflow\/react/] },
          },
        },
      };
    },

    configResolved(config) {
      root = config.root;
      serving = config.command === 'serve';
    },

    buildStart() {
      const problem = serving ? undefined : describeStaleSdkRange(root);
      if (problem !== undefined) this.error(problem);
    },

    // Runs after Tailwind and vite:css, before vite:css-post turns the stylesheet into JS, so the
    // code is the generated CSS. Dev only warns: failing here would break the page on every save
    // of a comment that mentions a class.
    transform(code, id) {
      if (!serving || !CSS_REQUEST.test(id) || NOT_STYLESHEET.test(id)) return;
      const file = relative(root, id.replace(/\?.*$/, ''));
      const problem = describePrefixProblem(
        file,
        prefix,
        checkClassPrefix(code, prefix, allowedClasses),
      );
      if (problem === undefined) lastWarning.delete(id);
      else if (lastWarning.get(id) !== problem) {
        lastWarning.set(id, problem);
        this.warn(problem);
      }
    },

    generateBundle: {
      order: 'post',
      handler(_outputOptions, bundle) {
        const problems: string[] = [];
        for (const output of Object.values(bundle)) {
          if (output.type !== 'asset' || !output.fileName.endsWith('.css')) continue;
          const css =
            typeof output.source === 'string'
              ? output.source
              : new TextDecoder().decode(output.source);
          const problem = describePrefixProblem(
            output.fileName,
            prefix,
            checkClassPrefix(css, prefix, allowedClasses),
          );
          if (problem !== undefined) problems.push(problem);
        }
        if (problems.length > 0) this.error(problems.join('\n\n'));

        const startupCode = describeStartupCode(bundle, posix.join(root, entry), root);
        if (startupCode !== undefined) this.warn(startupCode);
      },
    },
  };

  const classes: Plugin = {
    name: 'oakestra-addon:classes',
    enforce: 'pre',

    // Before any other transform: the JSX transform drops comments (and with them the ignore
    // comments) and moves lines, and the class strings are easiest to find as written.
    transform: {
      order: 'pre',
      handler(code, id) {
        if (!isOwnScript(id)) return;
        const file = relative(root, id);
        const { issues, candidates } = scanClasses(code, prefix, file);
        if (!serving) {
          sourceIssues.set(file, issues);
          sourceCandidates.set(file, candidates);
          return;
        }
        // Unused classes need the generated CSS, which in dev may lag behind the module being
        // transformed, so dev reports the source rules only, once per file version.
        const report = issues.length === 0 ? undefined : formatClassIssues(issues, false);
        if (report === undefined) lastSourceWarning.delete(file);
        else if (lastSourceWarning.get(file) !== report) {
          lastSourceWarning.set(file, report);
          this.warn(report);
        }
      },
    },

    generateBundle: {
      order: 'post',
      handler(_outputOptions, bundle) {
        const stylesheets: string[] = [];
        for (const output of Object.values(bundle)) {
          if (output.type !== 'asset' || !output.fileName.endsWith('.css')) continue;
          stylesheets.push(
            typeof output.source === 'string'
              ? output.source
              : new TextDecoder().decode(output.source),
          );
        }
        const issues = [
          ...[...sourceIssues.values()].flat(),
          ...findUnusedClasses([...sourceCandidates.values()].flat(), stylesheets),
        ];
        if (issues.length === 0) return;
        if (strict) this.error(formatClassIssues(issues, true));
        else this.warn(formatClassIssues(issues, false));
      },
    },
  };

  return [
    addon,
    classes,
    // Returns no plugins under Vitest, so vite.config.ts doubles as the test config.
    ...(federation({
      name: containerName(name),
      // Hashed, because browsers evaluate a module once per URL: an upgraded addon only runs in an
      // open page when its entry has a new one. The manifest names the file.
      filename: 'remoteEntry-[hash].js',
      exposes: { './addon': entry },
      // The addon only ever runs inside the shell, so it never ships its own React, SDK, etc.
      shared: { ...withoutFallback(sharedDeps) },
      // The shell loads addons by mf-manifest.json; chunk URLs resolve relative to it, so the
      // same build works below /addon-assets/<name>/ and from a dev server. The `oakestra` block
      // lets the shell check contract and SDK before it runs any code of the addon.
      manifest: {
        additionalData: ({ stats }) => ({
          ...stats,
          oakestra: {
            contract: 1,
            sdk: sharedDeps['@oakestra/dashboard-sdk']!.requiredVersion,
          },
        }),
      },
      // Fast Refresh in a page of the shell: edits go through the shell's React Refresh runtime
      // instead of one of the addon's own, which no React listens to.
      dev: { remoteHmr: true },
      publicPath: 'auto',
      dts: false,
    }) as Plugin[]),
  ];
}
