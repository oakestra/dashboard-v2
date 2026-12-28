import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddonOperations, advanceOperation, type AddonOperation } from './operations';
import { CRASH_WATCH_MS, STUCK_AFTER_MS } from './polling';

const install: AddonOperation = { kind: 'install', id: 'a', name: 'flops', since: 1000 };
const disable: AddonOperation = { ...install, kind: 'disable' };

afterEach(() => window.sessionStorage.clear());

describe('advanceOperation', () => {
  it('keeps watching an active install for the crash the monitor reports later', () => {
    const active = advanceOperation(install, 'active', 2000);
    expect(active).toEqual({ ...install, activeAt: 2000 });
    expect(advanceOperation(active!, 'active', 2000 + CRASH_WATCH_MS - 1)).toBe(active);
    expect(advanceOperation(active!, 'active', 2000 + CRASH_WATCH_MS)).toBeNull();
    expect(advanceOperation(active!, 'failed', 3000)).toBeNull();
  });

  it('waits for as long as the backend is working on it', () => {
    const late = 1000 + 10 * STUCK_AFTER_MS;
    expect(advanceOperation(install, 'installing', late)).toBe(install);
    expect(advanceOperation(disable, 'disabling', late)).toBe(disable);
    expect(advanceOperation(disable, 'disabled', 1001)).toBeNull();
  });

  it('ignores a list from before the operation until the operation counts as stuck', () => {
    expect(advanceOperation(install, undefined, 1001)).toBe(install);
    expect(advanceOperation(disable, 'active', 1001)).toBe(disable);
    expect(advanceOperation(disable, 'failed', 1001)).toBe(disable);
    expect(advanceOperation(install, undefined, 1000 + STUCK_AFTER_MS)).toBeNull();
    expect(advanceOperation(disable, 'active', 1000 + STUCK_AFTER_MS)).toBeNull();
  });
});

describe('AddonOperations', () => {
  it('finishes an operation once, so its outcome is announced once', () => {
    const store = new AddonOperations('Admin');
    const listener = vi.fn();
    store.subscribe(listener);

    store.start('review', { id: 'a', name: 'a-addon' }, 1);
    expect(store.snapshot()).toEqual([{ kind: 'review', id: 'a', name: 'a-addon', since: 1 }]);
    expect(store.finish('a')).toBe(true);
    expect(store.finish('a')).toBe(false);
    expect(store.snapshot()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('survives a reload, for the same user only', () => {
    new AddonOperations('Admin').start('install', { id: 'a', name: 'flops' }, 1);
    expect(new AddonOperations('Admin').snapshot()).toHaveLength(1);
    expect(new AddonOperations('alice').snapshot()).toEqual([]);
  });

  it('starts empty when the stored value is invalid', () => {
    window.sessionStorage.setItem('oakestra.addon-operations:Admin', '[{"kind":"other"}]');
    expect(new AddonOperations('Admin').snapshot()).toEqual([]);
  });
});
