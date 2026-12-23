import type { AddonDefinition } from '@oakestra/dashboard-sdk';
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { ResolvedAddon } from './ui-addons';

export type AddonState = 'loading' | 'loaded' | 'failed' | 'incompatible';

/**
 * Why an addon failed. `unreachable` and `timeout` can go away on their own and are retried.
 * `invalid` (manifest or definition) and `crashed` (its code threw) need another build.
 */
export type AddonFailureReason = 'unreachable' | 'timeout' | 'invalid' | 'crashed';

export type AddonEntry =
  | (ResolvedAddon & { state: 'loading' })
  | (ResolvedAddon & {
      state: 'loaded';
      definition: AddonDefinition;
    })
  | (ResolvedAddon & {
      state: 'failed';
      reason: AddonFailureReason;
      error: string;
      /** This page cannot run the addon's code (again), only a reloaded one can. */
      reloadRequired?: boolean;
    })
  | (ResolvedAddon & { state: 'incompatible'; error: string });

/**
 * - `pending`: the first /ui-addons request has not completed yet.
 * - `available`: the last request succeeded.
 * - `unavailable`: the addons manager is not reachable (or not installed). Existing entries are
 *   kept, because a short outage should not rip addon pages out from under the user.
 * - `disabled`: the preset turned discovery off, so only preset addons and dev overrides exist and
 *   an unknown addon does not exist.
 */
export type AddonsAvailability = 'pending' | 'available' | 'unavailable' | 'disabled';

export interface AddonRegistryState {
  entries: Readonly<Record<string, AddonEntry>>;
  /** Addons that were present earlier in this session and have since disappeared. */
  removed: Readonly<Record<string, true>>;
  availability: AddonsAvailability;
}

export type AddonRegistry = StoreApi<AddonRegistryState>;

/** The addon's name for users: the label its UI declares once loaded, its name until then. */
export function addonLabel(entry: AddonEntry): string {
  return (entry.state === 'loaded' ? entry.definition.label : undefined) ?? entry.name;
}

export function createAddonRegistry(): AddonRegistry {
  return createStore<AddonRegistryState>()(() => ({
    entries: {},
    removed: {},
    availability: 'pending',
  }));
}

/**
 * The entry of one addon. The name can come from the URL, and `entries.constructor` would be a
 * function of Object.prototype rather than undefined.
 */
export function getEntry(
  { entries }: Pick<AddonRegistryState, 'entries'>,
  name: string,
): AddonEntry | undefined {
  return Object.hasOwn(entries, name) ? entries[name] : undefined;
}

export function setEntry(registry: AddonRegistry, entry: AddonEntry): void {
  registry.setState((state) => {
    const { [entry.name]: _wasRemoved, ...removed } = state.removed;
    return { entries: { ...state.entries, [entry.name]: entry }, removed };
  });
}

export function deleteEntries(registry: AddonRegistry, names: readonly string[]): void {
  if (names.length === 0) return;
  registry.setState((state) => {
    const entries = { ...state.entries };
    const removed = { ...state.removed };
    for (const name of names) {
      delete entries[name];
      removed[name] = true;
    }
    return { entries, removed };
  });
}
