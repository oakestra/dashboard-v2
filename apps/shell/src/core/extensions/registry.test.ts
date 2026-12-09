import type { CurrentUser, Widget } from '@oakestra/dashboard-sdk';
import { describe, expect, it } from 'vitest';

import {
  createContributionRegistry,
  selectContributions,
  sourceKey,
  type ContributionRegistryState,
} from './registry';

const Noop = () => null;
const admin: CurrentUser = { username: 'a', roles: ['Admin'], organization: null };
const provider: CurrentUser = {
  username: 'p',
  roles: ['Application_Provider'],
  organization: null,
};

const widget = (id: string, extra: Partial<Widget> = {}): Widget => ({
  id,
  title: id,
  component: Noop,
  ...extra,
});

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

describe('selectContributions', () => {
  function setup() {
    const registry = createContributionRegistry();
    registry.getState().register(
      { kind: 'core', id: 'core', label: 'core' },
      {
        'home.widgets': [widget('late'), widget('second', { order: 2 })],
      },
    );
    registry.getState().register(
      { kind: 'core', id: 'other', label: 'other' },
      {
        'home.widgets': [
          widget('first', { order: 1 }),
          widget('admin-only', { order: 3, roles: ['Admin'] }),
          widget('hidden', { visible: () => false }),
          widget('broken', {
            visible: () => {
              throw new Error('boom');
            },
          }),
        ],
      },
    );
    return registry.getState().sources;
  }

  it('sorts by order and then by registration', () => {
    const ids = selectContributions(setup(), 'home.widgets', admin).map(({ item }) => item.id);
    expect(ids).toEqual(['first', 'second', 'admin-only', 'late']);
  });

  it('orders tied remote addons by name, whatever order they finished loading in', () => {
    const remote = (id: string, displayName: string) => ({
      kind: 'addon' as const,
      id,
      label: `addon "${id}"`,
      remote: true,
      displayName,
      addon: { addonId: id, version: '1.0.0', basePath: `/addons/${id}` },
    });
    const registry = createContributionRegistry();
    const register: ContributionRegistryState['register'] = (source, contributions) =>
      registry.getState().register(source, contributions);
    register(remote('zeta', 'Zeta'), { 'home.widgets': [widget('zeta-1'), widget('zeta-2')] });
    register(remote('b-alpha', 'alpha'), { 'home.widgets': [widget('alpha')] });
    register(remote('a-alpha', 'Alpha'), { 'home.widgets': [widget('alpha-dup')] });
    register({ ...remote('linked', 'Z'), remote: false }, { 'home.widgets': [widget('linked')] });
    register({ kind: 'core', id: 'core', label: 'core' }, { 'home.widgets': [widget('core')] });
    register(remote('ordered', 'Ordered'), { 'home.widgets': [widget('first', { order: 1 })] });

    const ids = selectContributions(registry.getState().sources, 'home.widgets', admin).map(
      ({ item }) => item.id,
    );
    expect(ids).toEqual(['first', 'linked', 'core', 'alpha-dup', 'alpha', 'zeta-1', 'zeta-2']);
  });

  it('filters by role', () => {
    const ids = selectContributions(setup(), 'home.widgets', provider).map(({ item }) => item.id);
    expect(ids).not.toContain('admin-only');
  });

  it('hides contributions whose visible() is false or throws', () => {
    const ids = selectContributions(setup(), 'home.widgets', admin).map(({ item }) => item.id);
    expect(ids).not.toContain('hidden');
    expect(ids).not.toContain('broken');
  });

  it('passes the slot context to visible()', () => {
    const registry = createContributionRegistry();
    registry.getState().register(
      { kind: 'core', id: 'c', label: 'c' },
      {
        'cluster.widgets': [
          {
            id: 'only-c1',
            title: 't',
            component: Noop,
            visible: ({ clusterId }) => clusterId === 'c1',
          },
        ],
      },
    );
    const sources = registry.getState().sources;
    expect(
      selectContributions(sources, 'cluster.widgets', admin, { clusterId: 'c1' }),
    ).toHaveLength(1);
    expect(
      selectContributions(sources, 'cluster.widgets', admin, { clusterId: 'c2' }),
    ).toHaveLength(0);
  });
});
