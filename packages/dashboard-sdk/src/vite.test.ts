// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { federation } from '@module-federation/vite';
import type { Plugin, ProxyOptions } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sharedDeps, withoutFallback } from './federation';
import { SDK_VERSION } from './version';
import { defaultAddonPort, oakestraAddon } from './vite';

vi.mock('@module-federation/vite', () => ({
  federation: vi.fn(() => [{ name: 'module-federation-stub' }]),
}));

beforeEach(() => {
  vi.mocked(federation).mockClear();
});

/** Calls a hook whether the plugin wrote it as a function or as `{ handler }`. */
function callHook(plugin: Plugin, hook: keyof Plugin, context: object, ...args: unknown[]) {
  const value = plugin[hook] as
    ((...a: unknown[]) => unknown) | { handler: (...a: unknown[]) => unknown } | undefined;
  if (value === undefined) throw new Error(`no ${hook} hook`);
  const handler = typeof value === 'function' ? value : value.handler;
  return handler.call(context, ...args);
}

const addonPlugin = (...args: Parameters<typeof oakestraAddon>) => oakestraAddon(...args)[0]!;

describe('oakestraAddon', () => {
  it('configures Module Federation the way the shell loads addons', () => {
    const plugins = oakestraAddon({ name: 'example', prefix: 'ex' });

    expect(plugins.map((plugin) => plugin.name)).toEqual([
      'oakestra-addon',
      'oakestra-addon:classes',
      'module-federation-stub',
    ]);
    expect(federation).toHaveBeenCalledWith({
      name: 'oakestra_addon_example',
      filename: 'remoteEntry-[hash].js',
      exposes: { './addon': './src/index.tsx' },
      shared: withoutFallback(sharedDeps),
      manifest: { additionalData: expect.any(Function) as unknown },
      dev: { remoteHmr: true },
      publicPath: 'auto',
      dts: false,
    });
  });

  it('names the container so that it cannot replace a browser global', () => {
    oakestraAddon({ name: 'my-history', prefix: 'ex' });
    expect(federation).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'oakestra_addon_my_history' }),
    );
  });

  it('writes the contract into the manifest', () => {
    oakestraAddon({ name: 'my-pools', prefix: 'ex' });
    const { manifest } = vi.mocked(federation).mock.calls[0]![0];
    const { additionalData } = manifest as { additionalData: (args: object) => unknown };
    expect(additionalData({ stats: { id: 'x' } })).toEqual({
      id: 'x',
      oakestra: { contract: 1, sdk: `^${SDK_VERSION}` },
    });
  });

  it('exposes another entry when asked to', () => {
    oakestraAddon({ name: 'insights', prefix: 'ins', entry: './src/addon.tsx' });
    expect(federation).toHaveBeenCalledWith(
      expect.objectContaining({ exposes: { './addon': './src/addon.tsx' } }),
    );
  });

  it('sets the build and server defaults', () => {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex', port: 5175 });
    expect(callHook(plugin, 'config', {}, {}, { command: 'build', mode: 'production' })).toEqual({
      base: './',
      resolve: { dedupe: ['@oakestra/ui'] },
      build: { target: 'esnext' },
      server: { port: 5175, strictPort: true, origin: 'http://localhost:5175', cors: true },
      preview: { port: 5175, strictPort: true, cors: true },
      test: {
        environment: 'jsdom',
        css: false,
        testTimeout: 30_000,
        setupFiles: ['@oakestra/dashboard-sdk/testing/setup'],
        server: {
          deps: { inline: [/@oakestra\/ui/, /@oakestra\/dashboard-sdk/, /@xyflow\/react/] },
        },
      },
    });
    expect(callHook(plugin, 'config', {}, {}, { command: 'serve', mode: 'development' })).toEqual(
      expect.objectContaining({
        base: '/',
        server: expect.objectContaining({ port: 5175 }) as unknown,
      }),
    );
  });

  it('lets the own config win', () => {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex' });
    expect(
      callHook(
        plugin,
        'config',
        {},
        {
          base: '/x/',
          build: { target: 'es2024' },
          server: { port: 6000, cors: false },
          test: {
            environment: 'happy-dom',
            css: true,
            testTimeout: 1_000,
            setupFiles: ['./own-setup.ts'],
          },
        },
        { command: 'build', mode: 'production' },
      ),
    ).toEqual({
      base: '/x/',
      resolve: { dedupe: ['@oakestra/ui'] },
      build: { target: 'es2024' },
      server: { port: 6000, strictPort: true, origin: 'http://localhost:6000', cors: false },
      preview: { port: 6000, strictPort: true, cors: true },
      // No setupFiles: Vite would append ours to the addon's list.
      test: {
        environment: 'happy-dom',
        css: true,
        testTimeout: 1_000,
        server: {
          deps: { inline: [/@oakestra\/ui/, /@oakestra\/dashboard-sdk/, /@xyflow\/react/] },
        },
      },
    });
  });

  it.each([
    ['http://localhost:8000', '/pools?all=1'],
    [
      { target: 'http://localhost:8000', rewrite: (path: string) => `/v1${path}` },
      '/v1/api/pools?all=1',
    ],
  ])('proxies /api/ to the backend %j', (backend, path) => {
    const config = callHook(
      addonPlugin({ name: 'example', prefix: 'ex', backend }),
      'config',
      {},
      {},
      { command: 'serve', mode: 'development' },
    ) as { server: { proxy: Record<string, ProxyOptions> } };
    const proxy = config.server.proxy['/api/']!;
    expect(proxy).toMatchObject({ target: 'http://localhost:8000', changeOrigin: true, ws: true });
    expect(proxy.rewrite?.('/api/pools?all=1')).toBe(path);
  });

  it('derives the port from the name when none is set', () => {
    const port = defaultAddonPort('insights');
    const config = callHook(
      addonPlugin({ name: 'insights', prefix: 'ins' }),
      'config',
      {},
      {},
      { command: 'serve', mode: 'development' },
    );
    expect(config).toMatchObject({ server: { port, origin: `http://localhost:${port}` } });
  });

  it('spreads derived ports stably over 5200 to 5999', () => {
    // Pinned: a changed hash would move the override URL of every addon without a port.
    // tools/create-addon repeats the function and pins the same values.
    expect(defaultAddonPort('insights')).toBe(5880);
    expect(defaultAddonPort('example')).toBe(5969);
    const names = Array.from({ length: 200 }, (_, index) => `addon-${index}`);
    const ports = names.map(defaultAddonPort);
    expect(ports.every((port) => port >= 5200 && port <= 5999)).toBe(true);
    expect(new Set(ports).size).toBeGreaterThan(150);
  });

  it.each([
    [{ name: 'My Addon', prefix: 'ex' }, /name "My Addon" is not a valid addon name/],
    [{ name: '', prefix: 'ex' }, /not a valid addon name/],
    [{ name: 'example', prefix: 'Ex' }, /prefix "Ex" is not a valid Tailwind prefix/],
    [{ name: 'example', prefix: 'ex', port: 0 }, /port 0 is not a valid port/],
  ])('rejects %j', (options, message) => {
    expect(() => oakestraAddon(options)).toThrow(message);
  });
});

describe('ui.sdk of marketplace-definition.json', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  function buildStart(definition: object | undefined, command: 'build' | 'serve' = 'build') {
    const root = mkdtempSync(join(tmpdir(), 'oakestra-addon-'));
    dirs.push(root);
    if (definition) {
      writeFileSync(join(root, 'marketplace-definition.json'), JSON.stringify(definition));
    }
    const plugin = addonPlugin({ name: 'example', prefix: 'ex' });
    callHook(plugin, 'configResolved', {}, { root, command });
    const error = (message: string) => {
      throw new Error(message);
    };
    return () => callHook(plugin, 'buildStart', { error });
  }

  it.each(['^99.0.0', '~99.1.0', '^0.99.0'])('fails the build for %s', (sdk) => {
    expect(buildStart({ ui: { service: 'x', sdk } })).toThrow(`Set it to "^${SDK_VERSION}"`);
    expect(buildStart({ ui: { service: 'x', sdk } }, 'serve')).not.toThrow();
  });

  it.each([
    undefined,
    {},
    { ui: { service: 'x' } },
    { ui: { sdk: '*' } },
    { ui: { sdk: `^${SDK_VERSION}` } },
    // Another patch of the same line, for example while building against a canary version.
    { ui: { sdk: `^${SDK_VERSION.replace(/\d+$/, '0')}` } },
  ])('accepts %j', (definition) => {
    expect(buildStart(definition)).not.toThrow();
  });
});

describe('the prefix check', () => {
  const asset = (fileName: string, source: string | Uint8Array) => ({
    type: 'asset',
    fileName,
    source,
  });

  function generateBundle(bundle: Record<string, object>, allowedClasses?: string[]) {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex', allowedClasses });
    const context = {
      error: (message: string) => {
        throw new Error(message);
      },
    };
    return () => callHook(plugin, 'generateBundle', context, {}, bundle);
  }

  it('fails the build for CSS assets with unprefixed classes', () => {
    const run = generateBundle({
      'assets/ok.css': asset('assets/ok.css', String.raw`.ex\:flex{display:flex}`),
      'assets/bad.css': asset(
        'assets/bad.css',
        new TextEncoder().encode(String.raw`.ex\:flex{display:flex}.hidden{display:none}`),
      ),
      // Not CSS, even though it contains a selector-like string.
      'assets/index.js': {
        type: 'chunk',
        fileName: 'assets/index.js',
        code: '".hidden{"',
        modules: {},
      },
      'assets/notes.txt': asset('assets/notes.txt', '.hidden{display:none}'),
    });
    expect(run).toThrow(
      /^assets\/bad\.css: 1 class selector without the addon prefix "ex:":\n {2}\.hidden\n/,
    );
  });

  it('passes a clean bundle', () => {
    expect(
      generateBundle({ 'a.css': asset('a.css', String.raw`.ex\:flex{display:flex}`) }),
    ).not.toThrow();
  });

  it('passes the stylesheet of a library whose classes are allowed', () => {
    const bundle = { 'a.css': asset('a.css', '.xterm span{color:red}') };
    expect(generateBundle(bundle)).toThrow(/allowedClasses/);
    expect(generateBundle(bundle, ['xterm'])).not.toThrow();
  });

  it('warns in dev, once per version of a stylesheet', () => {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex' });
    callHook(plugin, 'configResolved', {}, { root: '/repo/addons/x', command: 'serve' });
    const warn = vi.fn();
    const transform = (code: string, id = '/repo/addons/x/src/addon.css') =>
      callHook(plugin, 'transform', { warn }, code, id);

    const css = String.raw`.ex\:flex{display:flex}.hidden{display:none}`;
    transform(css);
    transform(css);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^src\/addon\.css: 1 class selector/));

    transform(`${css}.flex{display:flex}`);
    expect(warn).toHaveBeenCalledTimes(2);

    // Fixed and broken again: a new warning.
    transform(String.raw`.ex\:flex{display:flex}`);
    transform(css);
    expect(warn).toHaveBeenCalledTimes(3);

    transform(css, '/repo/addons/x/src/addon.css?raw');
    transform(css, '/repo/addons/x/src/index.tsx');
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('does not check CSS while building, generateBundle does', () => {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex' });
    callHook(plugin, 'configResolved', {}, { root: '/repo', command: 'build' });
    const warn = vi.fn();
    callHook(plugin, 'transform', { warn }, '.hidden{display:none}', '/repo/src/addon.css');
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('the code an addon loads on every page', () => {
  const root = '/repo/addons/x';
  const chunk = (fileName: string, modules: Record<string, number>, imports: string[] = []) => ({
    type: 'chunk',
    fileName,
    imports,
    modules: Object.fromEntries(
      Object.entries(modules).map(([id, renderedLength]) => [id, { renderedLength }]),
    ),
  });

  function warnings(chunks: ReturnType<typeof chunk>[], entry?: string) {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex', entry });
    callHook(plugin, 'configResolved', {}, { root, command: 'build' });
    const warn = vi.fn<(message: string) => void>();
    const bundle = Object.fromEntries(chunks.map((output) => [output.fileName, output]));
    callHook(plugin, 'generateBundle', { warn }, {}, bundle);
    return warn.mock.calls.map(([message]) => message);
  }

  it('names the largest parts of what is imported directly', () => {
    const [message, ...rest] = warnings([
      chunk(
        'index.js',
        { [`${root}/src/index.tsx`]: 2_000, [`${root}/src/pages/JobsPage.tsx`]: 41_000 },
        ['lib.js'],
      ),
      chunk(
        'lib.js',
        {
          '/repo/node_modules/.pnpm/@xterm+xterm@5/node_modules/@xterm/xterm/lib/a.js': 30_000,
          '/repo/node_modules/.pnpm/@xterm+xterm@5/node_modules/@xterm/xterm/lib/b.js': 20_000,
        },
        // Chunks may import each other.
        ['index.js'],
      ),
    ]);
    expect(rest).toEqual([]);
    expect(message).toContain('loads 93 kB of this addon on every page');
    expect(message).toMatch(
      / {2}@xterm\/xterm \(50 kB\)\n {2}src\/pages\/JobsPage\.tsx \(41 kB\)\n/,
    );
    expect(message).toContain("lazy(() => import('./pages/JobsPage'))");
  });

  it('leaves out lazy chunks, the federation runtime and shared packages', () => {
    expect(
      warnings([
        chunk('index.js', { [`${root}/src/index.tsx`]: 2_000 }, ['glue.js', 'external.js']),
        chunk('glue.js', {
          '\0virtual:mf:loadShare': 90_000,
          '/repo/node_modules/@module-federation/runtime/dist/index.js': 90_000,
          '/repo/node_modules/react/cjs/react-jsx-runtime.production.js': 90_000,
        }),
        // Reached with import() only, so no chunk lists it in `imports`.
        chunk('JobsPage.js', { [`${root}/src/pages/JobsPage.tsx`]: 90_000 }),
      ]),
    ).toEqual([]);
  });

  it('starts at the entry the addon exposes', () => {
    const chunks = [chunk('addon.js', { [`${root}/src/addon.tsx`]: 90_000 })];
    expect(warnings(chunks)).toEqual([]);
    expect(warnings(chunks, './src/addon.tsx')).toHaveLength(1);
  });
});

describe('the class checks', () => {
  const css = String.raw`.ex\:flex{display:flex}.ex\:sm\:grid{display:grid}`;

  function setup(options: { strict?: boolean; command?: 'build' | 'serve' } = {}) {
    const plugins = oakestraAddon({ name: 'example', prefix: 'ex', strict: options.strict });
    callHook(
      plugins[0]!,
      'configResolved',
      {},
      {
        root: '/repo/addons/x',
        command: options.command ?? 'build',
      },
    );
    const classes = plugins[1]!;
    const warn = vi.fn();
    const context = {
      warn,
      error: (message: string) => {
        throw new Error(message);
      },
    };
    return {
      warn,
      transform: (code: string, id: string) => callHook(classes, 'transform', context, code, id),
      generateBundle: (bundle: Record<string, object> = {}) =>
        callHook(classes, 'generateBundle', context, {}, bundle),
    };
  }

  const bundle = {
    'assets/src.css': { type: 'asset', fileName: 'assets/src.css', source: css },
    'assets/index.js': { type: 'chunk', fileName: 'assets/index.js', code: '.ex\\:nope{}' },
  };
  const page = 'export const P = () => <div className="ex:flex sm:ex:grid ex:sm:grid ex:flexx" />;';

  it('runs before the JSX transform, so comments and lines are still there', () => {
    const classes = oakestraAddon({ name: 'example', prefix: 'ex' })[1]!;
    expect(classes.enforce).toBe('pre');
    expect(classes.transform).toEqual(expect.objectContaining({ order: 'pre' }));
  });

  it('warns once at the end of the build, with the unused classes', () => {
    const { warn, transform, generateBundle } = setup();
    expect(transform(page, '/repo/addons/x/src/Page.tsx')).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();

    generateBundle(bundle);
    expect(warn).toHaveBeenCalledOnce();
    const message = warn.mock.calls[0]![0] as string;
    expect(message).toMatch(/^2 style issues in the addon's classes \(warnings for now;/);
    expect(message).toContain('  src/Page.tsx:1  sm:ex:grid  [misplaced-prefix]\n');
    expect(message).toContain('Try ex:sm:grid.');
    expect(message).toContain('  src/Page.tsx:1  ex:flexx  [unused-class]\n');
  });

  it('fails the build when strict', () => {
    const { warn, transform, generateBundle } = setup({ strict: true });
    transform(page, '/repo/addons/x/src/Page.tsx');
    expect(() => generateBundle(bundle)).toThrow(/^2 style issues in the addon's classes:\n/);
    expect(warn).not.toHaveBeenCalled();
  });

  it('passes a clean build, also when strict', () => {
    const { warn, transform, generateBundle } = setup({ strict: true });
    transform('const a = "ex:flex ex:sm:grid";', '/repo/addons/x/src/a.ts');
    expect(() => generateBundle(bundle)).not.toThrow();
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps the latest result of a file transformed again', () => {
    const { warn, transform, generateBundle } = setup();
    transform(page, '/repo/addons/x/src/Page.tsx');
    transform('const a = "ex:flex";', '/repo/addons/x/src/Page.tsx');
    generateBundle(bundle);
    expect(warn).not.toHaveBeenCalled();
  });

  it('scans only the addon own script files', () => {
    const { warn, transform, generateBundle } = setup();
    const bad = 'const a = "sm:ex:flex";';
    transform(bad, '/repo/addons/x/node_modules/lib/index.js');
    transform(bad, '/repo/addons/x/src/a.ts?raw');
    transform(bad, '\0virtual:something');
    transform(bad, '/repo/packages/shared/src/a.ts');
    transform(bad, '/repo/addons/x/src/addon.css');
    generateBundle(bundle);
    expect(warn).not.toHaveBeenCalled();

    for (const file of ['a.ts', 'b.tsx', 'c.js', 'd.jsx', 'e.mts']) {
      transform(bad, `/repo/addons/x/src/${file}`);
    }
    generateBundle(bundle);
    expect((warn.mock.calls[0]![0] as string).match(/misplaced-prefix/g)).toHaveLength(5);
  });

  it('warns per file in dev, once per version, and never fails', () => {
    const { warn, transform } = setup({ command: 'serve', strict: true });
    const id = '/repo/addons/x/src/Page.tsx';
    transform(page, id);
    transform(page, id);
    expect(warn).toHaveBeenCalledOnce();
    // Dev cannot rely on the CSS being up to date, so no unused classes there.
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/^1 style issue in the addon's classes \(warnings for now;/),
    );
    expect(warn.mock.calls[0]![0]).toContain('src/Page.tsx:1  sm:ex:grid');

    transform('const a = "ex:flex";', id);
    transform(page, id);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
