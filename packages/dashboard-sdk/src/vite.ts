/**
 * Vite plugin for addon UIs: the Module Federation setup the shell expects, the build and Vitest
 * defaults that go with it, a check that the addon's CSS cannot override the shell's classes,
 * checks of the classes in the addon's source, and the addon name as a module, so the definition
 * id and the federation name come from one place.
 *
 * Loaded by Node from an addon's vite.config.ts (like `./federation`): no browser-only imports,
 * explicit `.ts` extensions on relative imports. Not part of `sharedDeps`, it never runs in the
 * browser.
 */
import { relative } from 'node:path';

import { federation } from '@module-federation/vite';
import type { Plugin, UserConfig } from 'vite';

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

export interface OakestraAddonOptions {
  /**
   * The addon name: the Module Federation container name, the name in `/ui-addons` and the
   * container suffix (`addonui-<name>`). Lowercase letters, digits and `-`. Source files get it
   * as `ADDON_ID` from `virtual:oakestra-addon` for `defineAddon({ id: ADDON_ID })`.
   */
  name: string;
  /**
   * The Tailwind prefix of the addon's classes, the same value as `prefix(...)` on the
   * `@oakestra/ui/addon-theme.css` import in addon.css. Lowercase letters only. The build fails when the
   * emitted CSS contains a class selector without it.
   */
  prefix: string;
  /** The module exposed as `./addon`, whose default export is `defineAddon({...})`. */
  entry?: string;
  /**
   * Port of `vite` (dev) and `vite preview`, with `strictPort` on. Defaults to a port derived
   * from `name` (`defaultAddonPort`), so addons get different ports without coordinating; set it
   * when something else (an override URL in docs, a compose file) names the port.
   */
  port?: number;
  /**
   * Whether the class checks of the addon source fail the build. They report a prefix that is not
   * the first segment (`sm:ex:flex`, which Tailwind ignores), classes Tailwind generated no CSS
   * for, `!important`, literal colors and font sizes in arbitrary values, Tailwind's default
   * palette, gradients and shadows above `shadow-xs`. With `false` (the default) each one is a
   * warning with file, line and a suggestion; with `true` the build fails with the full list. The
   * dev server always only warns. A comment `oakestra-style-ignore` (optionally followed by rule
   * names) on the same or the previous line silences a line.
   *
   * The default becomes `true` in the next release. The check for unprefixed selectors in the
   * emitted CSS is independent of this option and always fails the build.
   */
  strict?: boolean;
}

/** Exports `ADDON_ID`; its types are in `@oakestra/dashboard-sdk/vite/client`. */
const ADDON_ID_MODULE = 'virtual:oakestra-addon';

const RESOLVED_ADDON_ID_MODULE = `\0${ADDON_ID_MODULE}`;

/** The rule of the shell for `/ui-addons` names and of the nginx `/addon-assets/<name>/` proxy. */
const ADDON_NAME = /^[a-z0-9-]+$/;

/** Where `defaultAddonPort` puts addons: above the shell's 5173 and the ports set explicitly. */
const DERIVED_PORT_FIRST = 5200;
const DERIVED_PORT_COUNT = 800;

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
 * The part of Vitest's `test` options the plugin fills in. Spelled out instead of imported from
 * `vitest/config`, which is an optional peer and would make every addon's config need it.
 */
interface VitestDefaults {
  environment?: string;
  css?: unknown;
  setupFiles?: string | string[];
  server?: { deps?: { inline?: (string | RegExp)[] } };
}

const CSS_REQUEST = /\.css(?:$|\?)/;
const SCRIPT_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const NOT_STYLESHEET = /[?&](?:raw|url)\b/;

/**
 * Plugins for an addon UI's vite.config.ts, next to `react()` and `tailwindcss()`:
 *
 * ```ts
 * plugins: [react(), tailwindcss(), oakestraAddon({ name: 'insights', prefix: 'ins' })]
 * ```
 *
 * Settings of your own vite.config.ts win over the defaults set here (`base`, `build.target`,
 * `server`, `preview`, and for Vitest `test.environment`, `test.css`, `test.setupFiles`). The
 * federation options are the contract with the shell and fixed.
 */
export function oakestraAddon(options: OakestraAddonOptions): Plugin[] {
  const { name, prefix, entry = './src/index.tsx', strict = false } = options;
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
        // The federation runtime uses top-level await.
        build: { target: build.target ?? 'esnext' },
        server: {
          port: devPort,
          strictPort: server.strictPort ?? true,
          // The shell runs on another origin. `origin` makes dev asset URLs absolute, otherwise
          // the browser asks the shell for them.
          origin: server.origin ?? `http://localhost:${devPort}`,
          cors: server.cors ?? true,
        },
        preview: {
          port: preview.port ?? devPort,
          strictPort: preview.strictPort ?? true,
          cors: preview.cors ?? true,
        },
        // Vitest reads vite.config.ts when there is no vitest.config.ts, so these make a separate
        // test config unnecessary; it also gets `virtual:oakestra-addon` from this plugin, and
        // Module Federation switches itself off under Vitest. Vite merges a plugin's result over
        // the user config and concatenates arrays, so each value repeats the user's own, and
        // `setupFiles` is only added when the addon lists none (to keep ours, list it too).
        test: {
          environment: test.environment ?? 'jsdom',
          // The Tailwind entry is built by the Vite plugin; tests do not need styles.
          css: test.css ?? false,
          ...(test.setupFiles === undefined ? { setupFiles: [TEST_SETUP] } : {}),
          // Installed from the registry, these are externalized and loaded by Node, which cannot
          // import the stylesheets their heavy components pull in (React Flow, MapLibre).
          server: { deps: { inline: [/@oakestra\/ui/, /@xyflow\/react/] } },
        },
      };
    },

    configResolved(config) {
      root = config.root;
      serving = config.command === 'serve';
    },

    resolveId(id) {
      return id === ADDON_ID_MODULE ? RESOLVED_ADDON_ID_MODULE : undefined;
    },

    load(id) {
      return id === RESOLVED_ADDON_ID_MODULE
        ? `export const ADDON_ID = ${JSON.stringify(name)};\n`
        : undefined;
    },

    // Runs after Tailwind and vite:css, before vite:css-post turns the stylesheet into JS, so the
    // code is the generated CSS. Dev only warns: failing here would break the page on every save
    // of a comment that mentions a class.
    transform(code, id) {
      if (!serving || !CSS_REQUEST.test(id) || NOT_STYLESHEET.test(id)) return;
      const file = relative(root, id.replace(/\?.*$/, ''));
      const problem = describePrefixProblem(file, prefix, checkClassPrefix(code, prefix));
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
            checkClassPrefix(css, prefix),
          );
          if (problem !== undefined) problems.push(problem);
        }
        if (problems.length > 0) this.error(problems.join('\n\n'));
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
      name,
      filename: 'remoteEntry.js',
      exposes: { './addon': entry },
      // The addon only ever runs inside the shell, so it never ships its own React, SDK, etc.
      shared: { ...withoutFallback(sharedDeps) },
      // The shell loads addons by mf-manifest.json; chunk URLs resolve relative to it, so the
      // same build works below /addon-assets/<name>/ and from a dev server.
      manifest: true,
      publicPath: 'auto',
      dts: false,
    }) as Plugin[]),
  ];
}
