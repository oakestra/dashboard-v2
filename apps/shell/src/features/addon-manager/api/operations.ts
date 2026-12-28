import { useCurrentUser } from '@oakestra/dashboard-sdk';
import type { InstalledAddonStatus } from '@oakestra/api';
import { useEffect, useSyncExternalStore } from 'react';
import { z } from 'zod';

import { useAddonsAdminApi, type AddonsAdminApi } from '../../../core/addons/addons-admin';
import { CRASH_WATCH_MS, OPERATION_MAX_AGE_MS, STUCK_AFTER_MS } from './polling';

const operationSchema = z.object({
  kind: z.enum(['install', 'disable', 'review']),
  /** Of the installed addon, or of the marketplace definition for a review. */
  id: z.string(),
  name: z.string(),
  since: z.number(),
  /** When an install was first seen `active`. */
  activeAt: z.number().optional(),
});

/** Something this user started that the backend finishes later, and that is announced then. */
export type AddonOperation = z.infer<typeof operationSchema>;

/** The status a running operation left its addon in, as far as was announced. */
export function lastStatus(operation: AddonOperation): InstalledAddonStatus {
  if (operation.kind === 'disable') return 'disabling';
  return operation.activeAt === undefined ? 'installing' : 'active';
}

/**
 * The operation after its addon was seen in `status` (undefined: not in the list), or null once
 * nothing more is expected of it. A status that does not fit comes from a list that was requested
 * before the operation started, so it is ignored for a while.
 */
export function advanceOperation(
  operation: AddonOperation,
  status: InstalledAddonStatus | undefined,
  now = Date.now(),
): AddonOperation | null {
  const { kind } = operation;
  if (kind === 'install' && status === 'active') {
    const activeAt = operation.activeAt ?? now;
    if (now - activeAt >= CRASH_WATCH_MS) return null;
    return operation.activeAt === undefined ? { ...operation, activeAt } : operation;
  }
  if (status === (kind === 'install' ? 'installing' : 'disabling')) return operation;
  const ended =
    kind === 'install' ? status !== undefined && status !== 'unknown' : status === 'disabled';
  return ended || now - operation.since >= STUCK_AFTER_MS ? null : operation;
}

const storageKey = (username: string) => `oakestra.addon-operations:${username}`;

// Storage can throw (private windows, blocked site data). The operations then only last until the
// next page load.
function read(key: string): readonly AddonOperation[] {
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(key) ?? '[]');
    return z.array(operationSchema).catch([]).parse(stored);
  } catch {
    return [];
  }
}

function write(key: string, items: readonly AddonOperation[]): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(items));
  } catch {
    // See read.
  }
}

/**
 * The open operations of one user. Outside React because the dialogs that add them unmount at
 * once, and in sessionStorage because an install easily outlasts a reload.
 */
export class AddonOperations {
  private items: readonly AddonOperation[];
  private readonly listeners = new Set<() => void>();
  private readonly key: string;

  constructor(username: string) {
    this.key = storageKey(username);
    this.items = read(this.key);
  }

  /** Replaces what was open for the same addon: disabling it ends the wait for its install. */
  start(kind: AddonOperation['kind'], target: { id: string; name: string }, now = Date.now()) {
    const { id, name } = target;
    this.set([...this.items.filter((item) => item.id !== id), { kind, id, name, since: now }]);
  }

  /**
   * False if it was not open. Callers only toast when this is true, so an effect that runs twice
   * (StrictMode, or a render before the store update lands) can't toast twice.
   */
  finish(id: string): boolean {
    if (!this.items.some((item) => item.id === id)) return false;
    this.set(this.items.filter((item) => item.id !== id));
    return true;
  }

  /** Moves the installs and disables on after the installed list was read. */
  observe(statuses: ReadonlyMap<string, InstalledAddonStatus>, now = Date.now()): void {
    const next = this.items.flatMap((item) => {
      if (item.kind === 'review') return [item];
      return advanceOperation(item, statuses.get(item.id), now) ?? [];
    });
    const changed =
      next.length !== this.items.length || next.some((item, index) => item !== this.items[index]);
    if (changed) this.set(next);
  }

  /** Gives up on what has been open for too long, whether or not the backend ever answered. */
  expire(now = Date.now()): void {
    const next = this.items.filter((item) => now - item.since < OPERATION_MAX_AGE_MS);
    if (next.length !== this.items.length) this.set(next);
  }

  readonly snapshot = (): readonly AddonOperation[] => this.items;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private set(items: readonly AddonOperation[]): void {
    this.items = items;
    write(this.key, items);
    for (const listener of this.listeners) listener();
  }
}

// One per API and user, like the transition trackers: everything that starts or watches an
// operation has to see the same ones.
const stores = new WeakMap<AddonsAdminApi, Map<string, AddonOperations>>();

export function useAddonOperationStore(): AddonOperations {
  const api = useAddonsAdminApi();
  const username = useCurrentUser()?.username ?? '';
  let users = stores.get(api);
  if (!users) stores.set(api, (users = new Map<string, AddonOperations>()));
  let store = users.get(username);
  if (!store) users.set(username, (store = new AddonOperations(username)));
  return store;
}

export function useAddonOperations(): readonly AddonOperation[] {
  const store = useAddonOperationStore();
  return useSyncExternalStore(store.subscribe, store.snapshot);
}

/** Expires operations on time, without a list or an answer from the backend. */
export function useExpireAddonOperations(): void {
  const store = useAddonOperationStore();
  const operations = useAddonOperations();
  useEffect(() => {
    if (operations.length === 0) return;
    const oldest = Math.min(...operations.map((operation) => operation.since));
    const timer = setTimeout(() => store.expire(), oldest + OPERATION_MAX_AGE_MS - Date.now() + 5);
    return () => clearTimeout(timer);
  }, [store, operations]);
}
