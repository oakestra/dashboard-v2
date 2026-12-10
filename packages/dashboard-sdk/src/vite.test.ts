// @vitest-environment node
import { federation } from '@module-federation/vite';
import type { Plugin } from 'vite';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sharedDeps, withoutFallback } from './federation';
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
      name: 'example',
      filename: 'remoteEntry.js',
      exposes: { './addon': './src/index.tsx' },
      shared: withoutFallback(sharedDeps),
      manifest: true,
      publicPath: 'auto',
      dts: false,
    });
  });

  it('exposes another entry when asked to', () => {
    oakestraAddon({ name: 'insights', prefix: 'ins', entry: './src/addon.tsx' });
    expect(federation).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'insights', exposes: { './addon': './src/addon.tsx' } }),
    );
  });

  it('sets the build and server defaults', () => {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex', port: 5175 });
    expect(callHook(plugin, 'config', {}, {}, { command: 'build', mode: 'production' })).toEqual({
      base: './',
      build: { target: 'esnext' },
      server: { port: 5175, strictPort: true, origin: 'http://localhost:5175', cors: true },
      preview: { port: 5175, strictPort: true, cors: true },
      test: {
        environment: 'jsdom',
        css: false,
        setupFiles: ['@oakestra/dashboard-sdk/testing/setup'],
        server: { deps: { inline: [/@oakestra\/ui/, /@xyflow\/react/] } },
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
          test: { environment: 'happy-dom', css: true, setupFiles: ['./own-setup.ts'] },
        },
        { command: 'build', mode: 'production' },
      ),
    ).toEqual({
      base: '/x/',
      build: { target: 'es2024' },
      server: { port: 6000, strictPort: true, origin: 'http://localhost:6000', cors: false },
      preview: { port: 6000, strictPort: true, cors: true },
      // No setupFiles: Vite would append ours to the addon's list.
      test: {
        environment: 'happy-dom',
        css: true,
        server: { deps: { inline: [/@oakestra\/ui/, /@xyflow\/react/] } },
      },
    });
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

  it('provides the addon name as ADDON_ID', () => {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex' });
    const resolved = callHook(plugin, 'resolveId', {}, 'virtual:oakestra-addon');
    expect(resolved).toBe('\0virtual:oakestra-addon');
    expect(callHook(plugin, 'load', {}, resolved)).toBe('export const ADDON_ID = "example";\n');
    expect(callHook(plugin, 'resolveId', {}, './other')).toBeUndefined();
    expect(callHook(plugin, 'load', {}, '/src/index.tsx')).toBeUndefined();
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

describe('the prefix check', () => {
  const asset = (fileName: string, source: string | Uint8Array) => ({
    type: 'asset',
    fileName,
    source,
  });

  function generateBundle(bundle: Record<string, object>) {
    const plugin = addonPlugin({ name: 'example', prefix: 'ex' });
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
      'assets/index.js': { type: 'chunk', fileName: 'assets/index.js', code: '".hidden{"' },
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
    transform(bad, '\0virtual:oakestra-addon');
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
