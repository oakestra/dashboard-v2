import {
  AddonDefinitionError,
  parseAddonDefinition,
  resolveAddonContributions,
} from '@oakestra/dashboard-sdk/host';

import { isChunkLoadError } from '../extensions/chunk-load-error';
import type { ContributionRegistry } from '../extensions/registry';
import { sourceKey } from '../extensions/registry';
import {
  deleteEntries,
  getEntry,
  setEntry,
  type AddonEntry,
  type AddonFailureReason,
  type AddonRegistry,
} from './addon-registry';
import type { AddonModuleRuntime } from './federation-runtime';
import { AddonLoadError, type AddonManifest } from './manifest';
import { checkSdkCompatibility } from './sdk-compat';
import { addonSource, type ResolvedAddon } from './ui-addons';

export interface AddonLoaderDeps {
  sdkVersion: string;
  runtime: AddonModuleRuntime;
  fetchManifest: (url: string, signal: AbortSignal) => Promise<AddonManifest>;
  addons: AddonRegistry;
  contributions: ContributionRegistry;
  /** Wait before the first automatic retry (the poll interval). It doubles with every failure. */
  retryDelayMs: number;
  /** Called once per new version whose code this page cannot run without a reload. */
  onUpgradeAvailable: (runningVersion: string, next: ResolvedAddon) => void;
  /** Called when the reload `onUpgradeAvailable` asked for is no longer needed. */
  onUpgradeSettled: (name: string) => void;
}

export interface AddonLoader {
  /** Reconciles the registry with the latest /ui-addons list. Resolves when all loads settle. */
  sync(addons: readonly ResolvedAddon[]): Promise<void>;
  /** Loads a failed addon again now. Does nothing for an addon in any other state. */
  retry(name: string): Promise<void>;
}

/** Covers the manifest and the code together. nginx only gives up on a stalled container later. */
export const LOAD_TIMEOUT_MS = 20_000;

const MAX_RETRY_DELAY_MS = 5 * 60_000;

/** Version of the `oakestra` manifest block and the `./addon` module this shell understands. */
const ADDON_CONTRACT = 1;

/** The latest load of an addon that is not running. */
interface Attempt {
  addon: ResolvedAddon;
  startedAt: number;
  /** Failed loads of this build in a row. */
  failures: number;
  /** Set while the load is in flight. */
  controller: AbortController | undefined;
}

/** The code of an addon this page asked the browser for, which runs a module URL only once. */
interface RequestedCode {
  version: string;
  url: string;
  /** Set once the code turned out to be broken: importing it again gives the same result. */
  failure?: { reason: AddonFailureReason; error: string };
}

export function createAddonLoader(deps: AddonLoaderDeps): AddonLoader {
  const { addons, contributions, runtime } = deps;

  // A result is only applied while its attempt is still the current one, so a load that finishes
  // after the addon was removed (or listed with another build) cannot resurrect stale state.
  const attempts = new Map<string, Attempt>();
  // Outlives the registry entry: disabling an addon does not make the browser forget its modules.
  const requestedCode = new Map<string, RequestedCode>();
  const offeredVersions = new Map<string, string>();

  const unregisterContributions = (name: string) =>
    contributions.getState().unregister(sourceKey({ kind: 'addon', id: name }));

  function offerUpgrade(runningVersion: string, next: ResolvedAddon): void {
    if (offeredVersions.get(next.name) === next.version) return;
    offeredVersions.set(next.name, next.version);
    deps.onUpgradeAvailable(runningVersion, next);
  }

  function settleUpgrade(name: string): void {
    if (offeredVersions.delete(name)) deps.onUpgradeSettled(name);
  }

  function sdkProblem(range: string): string | null {
    const compatibility = checkSdkCompatibility(deps.sdkVersion, range);
    return compatibility.compatible ? null : compatibility.reason;
  }

  function buildProblem(build: NonNullable<AddonManifest['build']>): string | null {
    return build.contract === ADDON_CONTRACT
      ? sdkProblem(build.sdk)
      : `Addon was built for addon contract ${build.contract}, this dashboard supports ${ADDON_CONTRACT}`;
  }

  async function load(addon: ResolvedAddon, failures = 0): Promise<void> {
    const { name } = addon;
    attempts.get(name)?.controller?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    const attempt: Attempt = { addon, startedAt: Date.now(), failures, controller };
    attempts.set(name, attempt);
    const isCurrent = () => attempts.get(name) === attempt;

    // An automatic retry keeps showing the last error until it either succeeds or fails again, so
    // a page that shows the failure does not flicker to a loading state.
    if (failures === 0) setEntry(addons, { ...addon, state: 'loading' });

    const timer = setTimeout(() => {
      const seconds = LOAD_TIMEOUT_MS / 1000;
      controller.abort(
        new AddonLoadError('timeout', `The addon did not load within ${seconds} seconds`),
      );
    }, LOAD_TIMEOUT_MS);
    const known = requestedCode.get(name);
    let codeRequested = false;

    try {
      const { codeUrl, build } = await untilAborted(
        deps.fetchManifest(addon.entry, signal),
        signal,
      );
      if (!isCurrent()) return;

      const resolved: ResolvedAddon = { ...addon, sdk: build?.sdk ?? addon.sdk };
      const problem = build ? buildProblem(build) : null;
      if (!build) {
        console.warn(`[addons] the manifest of "${name}" names no SDK range, loading it unchecked`);
      } else if (problem && addon.origin === 'dev') {
        console.warn(`[addons] loading "${name}" from its dev server anyway: ${problem}`);
      } else if (problem) {
        setEntry(addons, { ...resolved, state: 'incompatible', error: problem });
        return;
      }

      codeRequested = true;
      let version = addon.version;
      if (known?.url === codeUrl) {
        // This page gets the module it already imported. oakestraAddon() puts a hash in the file
        // name, so there it is the listed version's code too (a release that only changed the
        // backend). Without the block the file may have been replaced. A dev server is exempt, its
        // version is whatever the list happens to report.
        if (!build && addon.origin !== 'dev') version = known.version;
        if (version !== addon.version) offerUpgrade(version, addon);
        if (known.failure) throw new AddonLoadError(known.failure.reason, known.failure.error);
      } else {
        requestedCode.set(name, { version, url: codeUrl });
      }

      runtime.register(name, addon.entry);
      const module = await untilAborted(runtime.load(name), signal);
      if (!isCurrent()) return;
      const definition = parseAddonDefinition(module, name);

      const loaded: AddonEntry = { ...resolved, version, state: 'loaded', definition };
      const source = addonSource(loaded, definition.label);
      contributions
        .getState()
        .register(source, resolveAddonContributions(definition, source.addon.basePath));
      setEntry(addons, loaded);
      attempts.delete(name);
    } catch (error) {
      if (!isCurrent()) return;
      const reason = failureReason(error);
      const failed: FailedEntry = {
        ...addon,
        state: 'failed',
        reason,
        error: errorMessage(error),
        // Broken code cannot run again, and an import that hangs is joined by the next one.
        reloadRequired: codeRequested && reason !== 'unreachable',
      };
      if (codeRequested) rememberOutcome(name, failed, known);
      attempt.failures += 1;
      // Writing an identical entry would still hand out a new `entries` object on every retry and
      // re-render everything that selects it.
      if (!sameFailure(getEntry(addons.getState(), name), failed)) {
        console.error(`[addons] failed to load "${name}"`, error);
        setEntry(addons, failed);
      }
    } finally {
      clearTimeout(timer);
      attempt.controller = undefined;
    }
  }

  function rememberOutcome(
    name: string,
    { reason, error }: FailedEntry,
    before: RequestedCode | undefined,
  ): void {
    const code = requestedCode.get(name);
    if (!code) return;
    if (reason === 'invalid' || reason === 'crashed') {
      requestedCode.set(name, { ...code, failure: { reason, error } });
    } else if (reason === 'unreachable' && code !== before) {
      // Never arrived, so its URL is still free for whatever build is served there next.
      requestedCode.delete(name);
    }
  }

  /**
   * Whether a listed addon that is not running should be loaded now. The delay counts from the
   * start of the last load, minus half an interval because polls do not tick exactly.
   *
   * Broken code is checked at the same pace, but only its manifest: see `load`.
   */
  function isDue(addon: ResolvedAddon, attempt: Attempt | undefined): boolean {
    if (!attempt || !sameBuild(attempt.addon, addon)) return true;
    if (attempt.controller) return false;
    if (attempt.failures === 0) return false; // Incompatible, which only another build changes.
    const delay = Math.min(deps.retryDelayMs * 2 ** (attempt.failures - 1), MAX_RETRY_DELAY_MS);
    return Date.now() - attempt.startedAt >= delay - deps.retryDelayMs / 2;
  }

  function sync(list: readonly ResolvedAddon[]): Promise<void> {
    const pending: Promise<void>[] = [];
    const listed = new Set<string>();

    for (const addon of list) {
      listed.add(addon.name);
      const existing = getEntry(addons.getState(), addon.name);

      // Compiled into the shell and registered at startup (registerLinkedAddons). A preset that
      // wants another build under that name replaces the linked addon before it is registered, so
      // a list entry here is the manager or a dev override, and neither can swap shell code.
      if (existing?.origin === 'linked') {
        warnShadowedByLinked(addon.name);
        continue;
      }

      if (existing?.state === 'loaded') {
        // A loaded federation module cannot be swapped out of a running React tree, so a new
        // version only takes effect after a reload. A dev override has no version of its own (the
        // early sync before /ui-addons answers uses a placeholder), and its server always serves
        // the latest build, so it never has an upgrade to offer.
        if (addon.origin === 'dev') continue;
        if (existing.version === addon.version) settleUpgrade(addon.name);
        else offerUpgrade(existing.version, addon);
        continue;
      }

      const attempt = attempts.get(addon.name);
      if (!isDue(addon, attempt)) continue;

      // The listed range is a hint that saves the download, the manifest has the final say.
      const problem = addon.sdk === undefined ? null : sdkProblem(addon.sdk);
      if (problem) {
        attempt?.controller?.abort();
        attempts.set(addon.name, {
          addon,
          startedAt: Date.now(),
          failures: 0,
          controller: undefined,
        });
        setEntry(addons, { ...addon, state: 'incompatible', error: problem });
        continue;
      }
      pending.push(load(addon, attempt && sameBuild(attempt.addon, addon) ? attempt.failures : 0));
    }

    removeMissing(listed);
    return Promise.all(pending).then(() => undefined);
  }

  function removeMissing(listed: ReadonlySet<string>): void {
    // Linked addons are never in the list: they exist for the whole page load.
    const missing = Object.entries(addons.getState().entries)
      .filter(([name, entry]) => !listed.has(name) && entry.origin !== 'linked')
      .map(([name]) => name);
    for (const name of missing) {
      attempts.get(name)?.controller?.abort();
      attempts.delete(name);
      unregisterContributions(name);
      // Nothing of the old version runs anymore, and the next load decides again.
      settleUpgrade(name);
    }
    deleteEntries(addons, missing);
  }

  async function retry(name: string): Promise<void> {
    const attempt = attempts.get(name);
    if (attempt && getEntry(addons.getState(), name)?.state === 'failed') await load(attempt.addon);
  }

  return { sync, retry };
}

/**
 * `work`, or the abort reason once `signal` fires. The federation runtime takes no signal, and the
 * browser cannot cancel an import, so the result of an abandoned load is only ignored.
 */
function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
    work.then(resolve, reject);
  });
}

/** Whether loading `b` would fetch the same thing as loading `a` did. */
function sameBuild(a: ResolvedAddon, b: ResolvedAddon): boolean {
  return a.version === b.version && a.sdk === b.sdk && a.entry === b.entry;
}

function failureReason(error: unknown): AddonFailureReason {
  if (error instanceof AddonLoadError) return error.reason;
  if (error instanceof AddonDefinitionError) return 'invalid';
  return isChunkLoadError(error) ? 'unreachable' : 'crashed';
}

const reportedShadowed = new Set<string>();

/** Once per name and page load: the list is synced on every poll. */
function warnShadowedByLinked(name: string): void {
  if (reportedShadowed.has(name)) return;
  reportedShadowed.add(name);
  console.warn(`[addons] ignoring "${name}" from /ui-addons or a dev override: it is linked`);
}

type FailedEntry = Extract<AddonEntry, { state: 'failed' }>;

function sameFailure(current: AddonEntry | undefined, next: FailedEntry): boolean {
  return (
    current?.state === 'failed' &&
    sameBuild(current, next) &&
    current.reason === next.reason &&
    current.error === next.error &&
    current.reloadRequired === next.reloadRequired
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
