import type { CurrentUser, Role } from '@oakestra/dashboard-sdk';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { createStore } from 'zustand/vanilla';

import { AuthSessionContext } from '../auth/auth-context';
import type { AuthSession } from '../auth/session';
import { createAddonRegistry, setEntry, type AddonRegistry } from './addon-registry';
import { AddonRegistryContext } from './addon-registry-context';
import { addonSettingsLink, useAddonSettingsLinks } from './addon-settings';

const base = {
  version: '1.0.0',
  sdk: '^0.1.0',
  entry: 'http://x/mf-manifest.json',
  origin: 'manager' as const,
};

function add(
  registry: AddonRegistry,
  name: string,
  settings?: { path: string; label?: string; roles?: Role[] },
  label?: string,
  origin: 'manager' | 'linked' = 'manager',
) {
  setEntry(registry, {
    ...base,
    name,
    origin,
    basePath: `/addons/${name}`,
    state: 'loaded',
    definition: { ...(label ? { label } : {}), ...(settings ? { settings } : {}) },
  });
}

const admin: CurrentUser = { username: 'Admin', roles: ['Admin'], organization: null };
const alice: CurrentUser = {
  username: 'alice',
  roles: ['Application_Provider'],
  organization: null,
};

function wrapper(registry: AddonRegistry, user: CurrentUser | null) {
  const session = { store: createStore(() => ({ user })) } as unknown as AuthSession;
  return ({ children }: { children: ReactNode }) => (
    <AuthSessionContext.Provider value={session}>
      <AddonRegistryContext.Provider value={registry}>{children}</AddonRegistryContext.Provider>
    </AuthSessionContext.Provider>
  );
}

describe('useAddonSettingsLinks', () => {
  it('sorts by label, builds hrefs and includes linked packages', () => {
    const registry = createAddonRegistry();
    add(registry, 'zeta', { path: 'settings' }, 'Zeta');
    add(registry, 'alpha', { path: 'prefs/general', label: 'Beta tuning' }, 'Alpha', 'linked');
    add(registry, 'none');
    setEntry(registry, {
      ...base,
      name: 'broken',
      basePath: '/addons/broken',
      state: 'failed',
      reason: 'crashed',
      error: 'x',
    });

    const { result } = renderHook(() => useAddonSettingsLinks(), {
      wrapper: wrapper(registry, admin),
    });

    expect(result.current.map((link) => [link.label, link.href])).toEqual([
      ['Beta tuning', '/addons/alpha/prefs/general'],
      ['Zeta', '/addons/zeta/settings'],
    ]);
    expect(result.current[0]?.source.remote).toBe(false);
    expect(result.current[1]?.source.remote).toBe(true);
  });

  it('keeps a query on the settings path, for settings that are one tab of a page', () => {
    const registry = createAddonRegistry();
    add(registry, 'tabbed', { path: 'settings?tab=limits' });
    add(registry, 'index', { path: '' });
    const href = (name: string) =>
      addonSettingsLink(registry.getState().entries[name]!, admin)?.href;
    expect(href('tabbed')).toBe('/addons/tabbed/settings?tab=limits');
    expect(href('index')).toBe('/addons/index');
  });

  it('hides links the user lacks the roles for', () => {
    const registry = createAddonRegistry();
    add(registry, 'open', { path: 's' });
    add(registry, 'locked', { path: 's', roles: ['Admin'] });

    const asAlice = renderHook(() => useAddonSettingsLinks(), {
      wrapper: wrapper(registry, alice),
    });
    expect(asAlice.result.current.map((link) => link.addonId)).toEqual(['open']);
    const asAdmin = renderHook(() => useAddonSettingsLinks(), {
      wrapper: wrapper(registry, admin),
    });
    expect(asAdmin.result.current.map((link) => link.addonId)).toEqual(['locked', 'open']);
  });

  it('follows the registry without re-rendering on its own', () => {
    const registry = createAddonRegistry();
    let renders = 0;
    const { result } = renderHook(
      () => {
        renders += 1;
        return useAddonSettingsLinks();
      },
      { wrapper: wrapper(registry, admin) },
    );
    expect(result.current).toEqual([]);
    const before = renders;
    act(() => add(registry, 'late', { path: 'settings' }));
    expect(result.current).toHaveLength(1);
    expect(renders - before).toBeLessThan(3);
  });
});

describe('addonSettingsLink', () => {
  it('is null for an addon that is not loaded or has no settings', () => {
    const registry = createAddonRegistry();
    add(registry, 'plain');
    expect(addonSettingsLink(registry.getState().entries.plain!, admin)).toBeNull();
    setEntry(registry, { ...base, name: 'busy', basePath: '/addons/busy', state: 'loading' });
    expect(addonSettingsLink(registry.getState().entries.busy!, admin)).toBeNull();
  });
});
