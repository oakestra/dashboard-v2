import type { AddonDefinition } from '@oakestra/dashboard-sdk';
import { selectContributions } from '@oakestra/dashboard-sdk/host';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createContributionRegistry } from '../extensions/registry';
import { createAddonRegistry } from './addon-registry';
import type { AddonModuleRuntime } from './federation-runtime';
import { createAddonLoader, LOAD_TIMEOUT_MS } from './loader';
import { AddonLoadError, type AddonManifest } from './manifest';
import type { ResolvedAddon } from './ui-addons';

const Widget = () => null;

const definition = (id: string): AddonDefinition => ({
  routes: [{ index: true, Component: Widget }],
  contributions: {
    'nav.items': [
      { id: 'nav', label: id, path: '' },
      {
        id: 'jobs',
        label: 'Jobs',
        path: 'jobs',
        children: [
          { id: 'all', label: 'All', path: 'jobs' },
          { id: 'failed', label: 'Failed', path: './jobs/failed' },
        ],
      },
    ],
    'home.widgets': [{ id: 'w', title: 'W', component: Widget }],
  },
});

const addon = (name: string, version = '1.0.0', sdk = '^0.1.0'): ResolvedAddon => ({
  name,
  version,
  sdk,
  entry: `http://shell/addon-assets/${name}/mf-manifest.json`,
  origin: 'manager',
  basePath: `/addons/${name}`,
});

const unreachable = (message: string) => new AddonLoadError('unreachable', message);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const manifest = (file = 'remoteEntry-1.js', sdk = '^0.1.0', contract = 1): AddonManifest => ({
  codeUrl: `http://shell/${file}`,
  build: { contract, sdk },
});

/** Of a build made without oakestraAddon(), whose entry file keeps its name in every version. */
const unhashedManifest: AddonManifest = {
  codeUrl: 'http://shell/remoteEntry.js',
  build: undefined,
};

function setup(
  load: (name: string) => Promise<unknown> = (name) =>
    Promise.resolve({ default: definition(name) }),
  // No delay by default, so every sync may retry.
  { retryDelayMs = 0 } = {},
) {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const runtime = { register: vi.fn(), load: vi.fn(load) } satisfies AddonModuleRuntime;
  const addons = createAddonRegistry();
  const contributions = createContributionRegistry();
  const onUpgradeAvailable = vi.fn();
  const onUpgradeSettled = vi.fn();
  const fetchManifest = vi.fn<(url: string, signal: AbortSignal) => Promise<AddonManifest>>(() =>
    Promise.resolve(manifest()),
  );
  const loader = createAddonLoader({
    sdkVersion: '0.1.0',
    runtime,
    fetchManifest,
    retryDelayMs,
    addons,
    contributions,
    onUpgradeAvailable,
    onUpgradeSettled,
  });
  const entry = (name: string) => addons.getState().entries[name];
  const navPaths = () =>
    selectContributions(contributions.getState().sources, 'nav.items', null).map(
      ({ item }) => item.path,
    );
  return {
    runtime,
    fetchManifest,
    addons,
    contributions,
    loader,
    onUpgradeAvailable,
    onUpgradeSettled,
    entry,
    navPaths,
  };
}

describe('addon loader', () => {
  it('registers, loads and registers contributions of a new addon', async () => {
    const { runtime, loader, entry, navPaths, contributions } = setup();
    await loader.sync([addon('flops')]);

    expect(runtime.register).toHaveBeenCalledWith('flops', addon('flops').entry);
    expect(runtime.load).toHaveBeenCalledWith('flops');
    expect(entry('flops')).toMatchObject({ state: 'loaded', version: '1.0.0' });
    expect(navPaths()).toEqual(['/addons/flops', '/addons/flops/jobs']);
    const [nav, jobs] = selectContributions(contributions.getState().sources, 'nav.items', null);
    expect(nav?.item.group).toBe('addons');
    expect(jobs?.item.children?.map((child) => child.path)).toEqual([
      '/addons/flops/jobs',
      '/addons/flops/jobs/failed',
    ]);
    expect(nav?.source).toMatchObject({
      kind: 'addon',
      remote: true,
      displayName: 'flops',
      version: '1.0.0',
      addon: { basePath: '/addons/flops' },
    });
  });

  it('resolves nav paths and the source against a mounted base path', async () => {
    const { loader, navPaths, contributions } = setup();
    await loader.sync([{ ...addon('flops'), origin: 'preset', basePath: '/ml/flops' }]);

    expect(navPaths()).toEqual(['/ml/flops', '/ml/flops/jobs']);
    const [nav] = selectContributions(contributions.getState().sources, 'nav.items', null);
    expect(nav?.source).toMatchObject({ addon: { basePath: '/ml/flops' } });
  });

  it('marks the addon as loading while the remote is fetched', async () => {
    const pending = deferred<unknown>();
    const { loader, entry } = setup(() => pending.promise);
    const done = loader.sync([addon('flops')]);
    expect(entry('flops')?.state).toBe('loading');
    pending.resolve({ default: definition('flops') });
    await done;
    expect(entry('flops')?.state).toBe('loaded');
  });

  it('does not load the same addon twice', async () => {
    const { runtime, loader } = setup();
    await loader.sync([addon('flops')]);
    await loader.sync([addon('flops')]);
    expect(runtime.load).toHaveBeenCalledTimes(1);
  });

  it('marks an addon with an unsatisfied SDK range as incompatible without loading it', async () => {
    const { runtime, fetchManifest, addons, loader, entry } = setup();
    await loader.sync([addon('flops', '1.0.0', '^1.0.0')]);
    const { entries } = addons.getState();
    await loader.sync([addon('flops', '1.0.0', '^1.0.0')]);
    expect(addons.getState().entries).toBe(entries);
    expect(fetchManifest).not.toHaveBeenCalled();
    expect(runtime.register).not.toHaveBeenCalled();
    expect(entry('flops')).toMatchObject({ state: 'incompatible' });
    expect(entry('flops')?.state === 'incompatible' && entry('flops')).toMatchObject({
      error: expect.stringContaining('^1.0.0'),
    });
  });

  it('re-checks an incompatible addon once it publishes a new version', async () => {
    const { runtime, loader, entry } = setup();
    await loader.sync([addon('flops', '1.0.0', '^1.0.0')]);
    await loader.sync([addon('flops', '1.0.1', '^0.1.0')]);
    expect(runtime.load).toHaveBeenCalledTimes(1);
    expect(entry('flops')?.state).toBe('loaded');
  });

  it('marks a failed load and retries it on the next sync', async () => {
    let attempts = 0;
    const { runtime, loader, entry } = setup((name) => {
      attempts += 1;
      if (attempts === 1) return Promise.reject(unreachable('502 Bad Gateway'));
      return Promise.resolve({ default: definition(name) });
    });

    await loader.sync([addon('flops')]);
    expect(entry('flops')).toMatchObject({ state: 'failed', error: '502 Bad Gateway' });

    await loader.sync([addon('flops')]);
    expect(runtime.register).toHaveBeenCalledTimes(2);
    expect(entry('flops')?.state).toBe('loaded');
  });

  it('leaves the registry untouched when a retry fails the same way', async () => {
    let attempts = 0;
    const { addons, loader, entry } = setup(() => {
      attempts += 1;
      return Promise.reject(unreachable(attempts < 3 ? '502 Bad Gateway' : '504 Gateway Timeout'));
    });

    await loader.sync([addon('flops')]);
    const entries = addons.getState().entries;
    await loader.sync([addon('flops')]);
    expect(addons.getState().entries).toBe(entries);

    await loader.sync([addon('flops')]);
    expect(entry('flops')).toMatchObject({ state: 'failed', error: '504 Gateway Timeout' });
  });

  it('keeps showing the previous failure while a retry is in flight', async () => {
    const retry = deferred<unknown>();
    let attempts = 0;
    const { runtime, loader, entry } = setup(() => {
      attempts += 1;
      return attempts === 1 ? Promise.reject(unreachable('502 Bad Gateway')) : retry.promise;
    });

    await loader.sync([addon('flops')]);
    const retrying = loader.sync([addon('flops')]);
    expect(entry('flops')).toMatchObject({ state: 'failed', error: '502 Bad Gateway' });

    // A poll that arrives while the retry is still running must not start a second load.
    await loader.sync([addon('flops')]);
    expect(runtime.load).toHaveBeenCalledTimes(2);

    retry.resolve({ default: definition('flops') });
    await retrying;
    expect(entry('flops')?.state).toBe('loaded');
  });

  it('fails addons whose definition does not validate', async () => {
    const { loader, entry, navPaths } = setup(() =>
      Promise.resolve({ default: { routes: [{ path: '/absolute' }] } }),
    );
    await loader.sync([addon('flops')]);
    expect(entry('flops')).toMatchObject({
      state: 'failed',
      reason: 'invalid',
      error: expect.stringContaining('relative to the addon base path'),
    });
    expect(navPaths()).toEqual([]);
  });

  it('removes addons that are no longer listed, together with their contributions', async () => {
    const { loader, addons, entry, navPaths } = setup();
    await loader.sync([addon('flops'), addon('other')]);
    await loader.sync([addon('other')]);

    expect(entry('flops')).toBeUndefined();
    expect(addons.getState().removed).toEqual({ flops: true });
    expect(navPaths()).toEqual(['/addons/other', '/addons/other/jobs']);
  });

  it('forgets the removal once the addon comes back', async () => {
    const { loader, addons, entry } = setup();
    await loader.sync([addon('flops')]);
    await loader.sync([]);
    await loader.sync([addon('flops')]);
    expect(entry('flops')?.state).toBe('loaded');
    expect(addons.getState().removed).toEqual({});
  });

  it('ignores a load that finishes after the addon was removed', async () => {
    const pending = deferred<unknown>();
    const { loader, entry, navPaths } = setup(() => pending.promise);
    const first = loader.sync([addon('flops')]);
    await loader.sync([]);
    pending.resolve({ default: definition('flops') });
    await first;

    expect(entry('flops')).toBeUndefined();
    expect(navPaths()).toEqual([]);
  });

  it('asks for a reload once per new version instead of swapping a loaded addon', async () => {
    const { runtime, loader, entry, onUpgradeAvailable } = setup();
    await loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([addon('flops', '1.1.0')]);
    await loader.sync([addon('flops', '1.1.0')]);

    expect(runtime.load).toHaveBeenCalledTimes(1);
    expect(onUpgradeAvailable).toHaveBeenCalledTimes(1);
    expect(onUpgradeAvailable).toHaveBeenCalledWith(
      '1.0.0',
      expect.objectContaining({ version: '1.1.0' }),
    );
    expect(entry('flops')).toMatchObject({ state: 'loaded', version: '1.0.0' });

    await loader.sync([addon('flops', '1.2.0')]);
    expect(onUpgradeAvailable).toHaveBeenCalledTimes(2);
  });

  it('withdraws the offer once the addon is removed, and switches when it comes back', async () => {
    const { fetchManifest, loader, entry, onUpgradeAvailable, onUpgradeSettled } = setup();
    await loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([addon('flops', '2.0.0')]);
    expect(onUpgradeSettled).not.toHaveBeenCalled();

    await loader.sync([]);
    fetchManifest.mockResolvedValue(manifest('remoteEntry-2.js'));
    await loader.sync([addon('flops', '2.0.0')]);

    expect(onUpgradeSettled.mock.calls).toEqual([['flops']]);
    expect(onUpgradeAvailable).toHaveBeenCalledTimes(1);
    expect(entry('flops')).toMatchObject({ state: 'loaded', version: '2.0.0' });
  });

  it('withdraws the offer when the list goes back to the running version', async () => {
    const { loader, onUpgradeAvailable, onUpgradeSettled } = setup();
    await loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([addon('flops', '2.0.0')]);
    await loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([addon('flops', '1.0.0')]);
    expect(onUpgradeSettled.mock.calls).toEqual([['flops']]);

    await loader.sync([addon('flops', '2.0.0')]);
    expect(onUpgradeAvailable).toHaveBeenCalledTimes(2);
  });

  it('never offers an upgrade for a dev override, whatever version the list reports later', async () => {
    const { loader, entry, onUpgradeAvailable } = setup();
    const dev = (version: string): ResolvedAddon => ({ ...addon('flops', version), origin: 'dev' });
    await loader.sync([dev('0.0.0-dev')]);
    await loader.sync([dev('1.4.0')]);

    expect(onUpgradeAvailable).not.toHaveBeenCalled();
    expect(entry('flops')).toMatchObject({ state: 'loaded', version: '0.0.0-dev' });
  });
});

describe('identity', () => {
  it('runs an addon under the name it is listed under, whatever the build is called', async () => {
    const { runtime, loader, entry, navPaths } = setup(() =>
      Promise.resolve({ default: { id: 'example', ...definition('example') } }),
    );
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await loader.sync([addon('local--example')]);
    expect(runtime.load).toHaveBeenCalledWith('local--example');
    expect(entry('local--example')?.state).toBe('loaded');
    expect(navPaths()[0]).toBe('/addons/local--example');
  });

  it('loads an addon named like a property of Object.prototype', async () => {
    const { loader, entry } = setup();
    await loader.sync([addon('constructor')]);
    expect(entry('constructor')).toMatchObject({ state: 'loaded' });
  });
});

describe('manifest check', () => {
  it('rejects a build for another SDK before any of its code runs, whatever the list says', async () => {
    const { runtime, fetchManifest, loader, entry } = setup();
    fetchManifest.mockResolvedValue(manifest('remoteEntry-1.js', '^0.2.0'));
    await loader.sync([addon('flops', '1.0.0', '^0.1.0')]);
    await loader.sync([addon('flops', '1.0.0', '^0.1.0')]);

    expect(runtime.register).not.toHaveBeenCalled();
    expect(fetchManifest).toHaveBeenCalledTimes(1);
    expect(entry('flops')).toMatchObject({
      state: 'incompatible',
      sdk: '^0.2.0',
      error: expect.stringContaining('^0.2.0'),
    });
  });

  it('rejects a build for another addon contract', async () => {
    const { runtime, fetchManifest, loader, entry } = setup();
    fetchManifest.mockResolvedValue(manifest('remoteEntry-1.js', '^0.1.0', 2));
    await loader.sync([addon('flops')]);
    expect(entry('flops')?.state).toBe('incompatible');
    expect(runtime.load).not.toHaveBeenCalled();
  });

  it('needs no range in the list', async () => {
    const { loader, entry } = setup();
    await loader.sync([{ ...addon('flops'), sdk: undefined }]);
    expect(entry('flops')).toMatchObject({ state: 'loaded', sdk: '^0.1.0' });
  });

  it('only warns about a build without the block and about a dev build', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { fetchManifest, loader, entry } = setup();
    fetchManifest.mockResolvedValueOnce({ codeUrl: 'http://shell/a.js', build: undefined });
    fetchManifest.mockResolvedValueOnce(manifest('b.js', '^9.0.0'));
    await loader.sync([addon('old'), { ...addon('dev'), sdk: undefined, origin: 'dev' }]);

    expect(entry('old')?.state).toBe('loaded');
    expect(entry('dev')?.state).toBe('loaded');
    expect(warn.mock.calls.map(([message]) => String(message))).toEqual([
      expect.stringContaining('"old"'),
      expect.stringContaining('^9.0.0'),
    ]);
  });
});

describe('code the page already ran', () => {
  it('runs a version with an unchanged UI build as that version, without a reload', async () => {
    const { loader, entry, onUpgradeAvailable } = setup();
    await loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([]);
    await loader.sync([addon('flops', '1.0.1')]);

    expect(entry('flops')).toMatchObject({ state: 'loaded', version: '1.0.1' });
    expect(onUpgradeAvailable).not.toHaveBeenCalled();
  });

  it('reports the old version and asks for a reload when a new one reuses an unhashed file', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { fetchManifest, loader, entry, onUpgradeAvailable } = setup();
    fetchManifest.mockResolvedValue(unhashedManifest);
    await loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([]);
    await loader.sync([addon('flops', '2.0.0')]);
    await loader.sync([addon('flops', '2.0.0')]);

    expect(entry('flops')).toMatchObject({ state: 'loaded', version: '1.0.0' });
    expect(onUpgradeAvailable).toHaveBeenCalledTimes(1);
    expect(onUpgradeAvailable).toHaveBeenCalledWith(
      '1.0.0',
      expect.objectContaining({ version: '2.0.0' }),
    );
  });

  it('switches to a new version installed while the addon was disabled', async () => {
    const { fetchManifest, loader, entry, onUpgradeAvailable } = setup();
    await loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([]);
    fetchManifest.mockResolvedValue(manifest('remoteEntry-2.js'));
    await loader.sync([addon('flops', '2.0.0')]);

    expect(entry('flops')).toMatchObject({ state: 'loaded', version: '2.0.0' });
    expect(onUpgradeAvailable).not.toHaveBeenCalled();
  });

  it.each([
    ['crashed', () => Promise.reject(new Error('kaputt'))],
    ['invalid', () => Promise.resolve({ default: { label: 42 } })],
  ])('does not run %s code again until its entry file changes', async (reason, load) => {
    const { runtime, fetchManifest, loader, entry } = setup(load);
    await loader.sync([addon('flops')]);
    expect(entry('flops')).toMatchObject({ state: 'failed', reason, reloadRequired: true });
    await loader.sync([addon('flops')]);
    expect(runtime.load).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledTimes(1);

    // An image rebuilt under the same version.
    runtime.load.mockResolvedValue({ default: definition('flops') });
    fetchManifest.mockResolvedValue(manifest('remoteEntry-2.js'));
    await loader.sync([addon('flops')]);
    expect(entry('flops')?.state).toBe('loaded');
  });

  it('asks for a reload when the fixed version of broken code reuses an unhashed file', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { runtime, fetchManifest, loader, entry, onUpgradeAvailable } = setup(() =>
      Promise.reject(new Error('kaputt')),
    );
    fetchManifest.mockResolvedValue(unhashedManifest);
    await loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([addon('flops', '1.0.1')]);
    await loader.sync([addon('flops', '1.0.1')]);
    expect(runtime.load).toHaveBeenCalledTimes(1);
    expect(entry('flops')).toMatchObject({ state: 'failed', reloadRequired: true });
    expect(onUpgradeAvailable).toHaveBeenCalledTimes(1);
  });
});

describe('failures', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    'Failed to fetch dynamically imported module: http://shell/x.js',
    '[Module Federation] Failed to load CSS asset: http://shell/x.css',
  ])('treats "%s" as unreachable, not as broken code', async (message) => {
    let attempts = 0;
    const { loader, entry } = setup((name) => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(new TypeError(message))
        : Promise.resolve({ default: definition(name) });
    });
    await loader.sync([addon('flops')]);
    expect(entry('flops')).toMatchObject({ reason: 'unreachable', reloadRequired: false });
    await loader.sync([addon('flops')]);
    expect(entry('flops')?.state).toBe('loaded');
  });

  it('gives up on a manifest that never answers, and tries again', async () => {
    const { fetchManifest, loader, entry } = setup();
    fetchManifest.mockReturnValueOnce(new Promise(() => {}));
    const hanging = loader.sync([addon('flops')]);
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS);
    await hanging;
    expect(entry('flops')).toMatchObject({
      state: 'failed',
      reason: 'timeout',
      reloadRequired: false,
    });
    expect(fetchManifest.mock.calls[0]![1].aborted).toBe(true);

    await loader.sync([addon('flops')]);
    expect(entry('flops')?.state).toBe('loaded');
  });

  it('gives up on code that never settles and says that a reload may help', async () => {
    const { loader, entry } = setup(() => new Promise(() => {}));
    void loader.sync([addon('flops')]);
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS);
    expect(entry('flops')).toMatchObject({ reason: 'timeout', reloadRequired: true });
  });

  it('replaces a load in flight when the list names another version', async () => {
    const old = deferred<AddonManifest>();
    const { runtime, fetchManifest, loader, entry } = setup();
    fetchManifest.mockReturnValueOnce(old.promise);
    const first = loader.sync([addon('flops', '1.0.0')]);
    await loader.sync([addon('flops', '1.1.0')]);
    old.resolve(manifest());
    await first;
    expect(runtime.load).toHaveBeenCalledTimes(1);
    expect(entry('flops')).toMatchObject({ state: 'loaded', version: '1.1.0' });
  });

  it('retries less and less often, up to every five minutes', async () => {
    const { fetchManifest, loader } = setup(undefined, { retryDelayMs: 15_000 });
    fetchManifest.mockRejectedValue(unreachable('502'));
    const seconds: number[] = [];
    for (let elapsed = 0; elapsed <= 1200; elapsed += 15) {
      const before = fetchManifest.mock.calls.length;
      await loader.sync([addon('flops')]);
      if (fetchManifest.mock.calls.length > before) seconds.push(elapsed);
      await vi.advanceTimersByTimeAsync(15_000);
    }
    expect(seconds).toEqual([0, 15, 45, 105, 225, 465, 765, 1065]);

    // Another version starts over at once.
    const before = fetchManifest.mock.calls.length;
    await loader.sync([addon('flops', '1.0.1')]);
    expect(fetchManifest).toHaveBeenCalledTimes(before + 1);
  });

  it('retries on request without waiting, showing that it does', async () => {
    const { fetchManifest, loader, entry } = setup(undefined, { retryDelayMs: 15_000 });
    fetchManifest.mockRejectedValueOnce(unreachable('502'));
    await loader.sync([addon('flops')]);
    const retried = loader.retry('flops');
    expect(entry('flops')?.state).toBe('loading');
    await retried;
    expect(entry('flops')?.state).toBe('loaded');

    await loader.retry('flops');
    await loader.retry('nobody');
    expect(fetchManifest).toHaveBeenCalledTimes(2);
  });
});
