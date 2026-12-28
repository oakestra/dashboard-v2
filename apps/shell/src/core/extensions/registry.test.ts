import type { Widget } from '@oakestra/dashboard-sdk';
import { describe, expect, it } from 'vitest';

import { createContributionRegistry, sourceKey } from './registry';

const Noop = () => null;

const widget = (id: string): Widget => ({ id, title: id, component: Noop });

describe('contribution registry', () => {
  it('registers and unregisters sources', () => {
    const registry = createContributionRegistry();
    registry.getState().register(
      { kind: 'core', id: 'home', label: 'Home' },
      {
        'home.widgets': [widget('a')],
      },
    );
    expect(Object.keys(registry.getState().sources)).toEqual(['core:home']);

    registry.getState().unregister('core:home');
    expect(registry.getState().sources).toEqual({});
  });

  it('keeps core and addon sources with the same id apart', () => {
    const registry = createContributionRegistry();
    registry.getState().register({ kind: 'core', id: 'x', label: 'x' }, {});
    registry.getState().register(
      {
        kind: 'addon',
        id: 'x',
        label: 'x',
        addon: { addonId: 'x', version: '1', basePath: '/addons/x' },
      },
      {},
    );
    expect(Object.keys(registry.getState().sources).sort()).toEqual(['addon:x', 'core:x']);
    expect(sourceKey({ kind: 'addon', id: 'x' })).toBe('addon:x');
  });

  it('does not emit a change when unregistering an unknown source', () => {
    const registry = createContributionRegistry();
    const before = registry.getState().sources;
    registry.getState().unregister('core:nope');
    expect(registry.getState().sources).toBe(before);
  });
});
