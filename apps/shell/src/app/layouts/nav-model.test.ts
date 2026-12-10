import type { CurrentUser, NavItem } from '@oakestra/dashboard-sdk';
import { describe, expect, it } from 'vitest';

import type { AddonEntry } from '../../core/addons/addon-registry';
import type { ContributionSource, ResolvedContribution } from '../../core/extensions/registry';
import {
  arrangeNav,
  buildNavEntries,
  findActiveKey,
  loadingAddonRows,
  orderAddonsGroup,
  type NavRow,
} from './nav-model';

const source = { kind: 'core', id: 'demo', label: 'Demo' } as const;
const resolve = (...items: NavItem[]): ResolvedContribution<'nav.items'>[] =>
  items.map((item) => ({ item, source }));

const alice: CurrentUser = {
  username: 'alice',
  roles: ['Application_Provider'],
  organization: null,
};

describe('buildNavEntries', () => {
  it('drops sub-items the user may not see and sorts the rest', () => {
    const [entry] = buildNavEntries(
      resolve({
        id: 'x',
        label: 'X',
        path: '/x',
        children: [
          { id: 'c', label: 'C', path: '/x/c' },
          { id: 'admin', label: 'Admin', path: '/x/admin', roles: ['Admin'] },
          { id: 'b', label: 'B', path: '/x/b', order: 2 },
          { id: 'a', label: 'A', path: '/x/a', order: 1 },
          { id: 'd', label: 'D', path: '/x/d' },
        ],
      }),
      alice,
    );
    expect(entry?.children.map((child) => child.item.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(entry?.children[0]?.key).toBe('core:demo:x/a');
  });

  it('gives items without children an empty list', () => {
    const [entry] = buildNavEntries(resolve({ id: 'x', label: 'X', path: '/x' }), null);
    expect(entry?.children).toEqual([]);
  });
});

describe('findActiveKey', () => {
  const entries = buildNavEntries(
    resolve(
      { id: 'home', label: 'Home', path: '/' },
      { id: 'flat', label: 'Flat', path: '/addons/x' },
      { id: 'flat-jobs', label: 'Jobs', path: '/addons/x/jobs' },
      {
        id: 'nested',
        label: 'Nested',
        path: '/addons/y',
        children: [
          { id: 'overview', label: 'Overview', path: '/addons/y' },
          { id: 'logs', label: 'Logs', path: '/addons/y/logs' },
        ],
      },
    ),
    null,
  );

  it('picks the longest matching path', () => {
    expect(findActiveKey(entries, '/addons/x/jobs/42')).toBe('core:demo:flat-jobs');
    expect(findActiveKey(entries, '/addons/x/other')).toBe('core:demo:flat');
    expect(findActiveKey(entries, '/addons/y/logs')).toBe('core:demo:nested/logs');
  });

  it('prefers a sub-item over its parent on the same path', () => {
    expect(findActiveKey(entries, '/addons/y')).toBe('core:demo:nested/overview');
    expect(findActiveKey(entries, '/addons/y/details/1')).toBe('core:demo:nested/overview');
  });

  it('matches "/" only exactly and does not match path prefixes of other segments', () => {
    expect(findActiveKey(entries, '/')).toBe('core:demo:home');
    expect(findActiveKey(entries, '/addons/xy')).toBeUndefined();
  });
});

describe('arrangeNav', () => {
  const entries = buildNavEntries(
    resolve(
      { id: 'a', label: 'A', path: '/a', order: 1 },
      {
        id: 'b',
        label: 'B',
        path: '/b',
        order: 2,
        children: [{ id: 'c', label: 'C', path: '/b/c' }],
      },
      { id: 'c', label: 'C', path: '/c' },
      { id: 'd', label: 'D', path: '/d' },
    ),
    null,
  );
  const labels = (list: ReturnType<typeof arrangeNav>) => list.map((e) => e.item.label);

  it('returns the entries untouched without overrides', () => {
    expect(arrangeNav(entries, {})).toEqual(entries);
  });

  it('replaces label, order and group, and keeps the key and the sub-items', () => {
    const result = arrangeNav(entries, {
      'core:demo:b': { label: 'Bee', order: 0, group: 'management' },
      'core:demo:d': { order: 0 },
    });
    // In sidebar order: the main group first, then management.
    expect(labels(result)).toEqual(['D', 'A', 'C', 'Bee']);
    expect(result[3]).toMatchObject({ key: 'core:demo:b', item: { group: 'management' } });
    expect(result[3]?.children.map((child) => child.key)).toEqual(['core:demo:b/c']);
  });

  it('drops hidden entries', () => {
    expect(labels(arrangeNav(entries, { 'core:demo:a': { hidden: true } }))).toEqual([
      'B',
      'C',
      'D',
    ]);
  });

  it('keeps the current position among items with the same order', () => {
    // C and D are unordered and stay in registration order; giving D the same order as A puts it
    // right behind A rather than in front.
    const result = arrangeNav(entries, { 'core:demo:d': { order: 1 } });
    expect(labels(result)).toEqual(['A', 'D', 'B', 'C']);
  });

  it('ignores keys that match nothing', () => {
    expect(labels(arrangeNav(entries, { 'core:demo:nope': { hidden: true } }))).toEqual([
      'A',
      'B',
      'C',
      'D',
    ]);
  });
});

const remote = (id: string, displayName = id): ContributionSource => ({
  kind: 'addon',
  id,
  label: `addon "${id}"`,
  remote: true,
  displayName,
  addon: { addonId: id, version: '1.0.0', basePath: `/addons/${id}` },
});
const linked: ContributionSource = {
  kind: 'addon',
  id: 'help',
  label: 'addon "help"',
  addon: { addonId: 'help', version: '0.1.0', basePath: '/help' },
};
const from = (src: ContributionSource, ...items: NavItem[]) =>
  items.map((item) => ({ item, source: src }));
const keys = (rows: readonly NavRow[]) => rows.map((row) => row.key);

describe('the Addons group', () => {
  // In the order the registry hands them over: by `order` first, so the zebra addon's claim to
  // order 1 would put it at the top of the sidebar.
  const entries = buildNavEntries(
    [
      ...from(remote('zebra'), {
        id: 'main',
        label: 'Zebra',
        path: '/addons/zebra',
        group: 'main',
        order: 1,
      }),
      ...from(source, { id: 'home', label: 'Home', path: '/', group: 'main', order: 10 }),
      ...from(
        remote('flops'),
        { id: 'main', label: 'FLOps', path: '/addons/flops', group: 'management', order: 2 },
        { id: 'alerts', label: 'Alerts', path: '/addons/flops/alerts', order: 3 },
      ),
      ...from(linked, { id: 'help', label: 'Help', path: '/help', group: 'footer' }),
      ...from(source, { id: 'tools', label: 'tools', path: '/tools', group: 'addons', order: 1 }),
      ...from(remote('carbon'), { id: 'main', label: 'carbon', path: '/addons/carbon' }),
    ],
    null,
  );
  const group = (list: ReturnType<typeof arrangeNav>, id: string) =>
    list.filter((entry) => (entry.item.group ?? 'main') === id).map((entry) => entry.key);

  it('forces remote addons into it, whatever group they ask for', () => {
    const result = arrangeNav(entries, {});
    expect(group(result, 'main')).toEqual(['core:demo:home']);
    expect(group(result, 'management')).toEqual([]);
    // Linked packages and core modules keep the group they chose.
    expect(group(result, 'footer')).toEqual(['addon:help:help']);
    expect(group(result, 'addons')).toHaveLength(5);
  });

  it('sorts it A to Z, case-insensitive, keeping the items of one source together', () => {
    expect(group(arrangeNav(entries, {}), 'addons')).toEqual([
      'addon:carbon:main',
      // Block "FLOps" sorts by its first item; Alerts follows it instead of sorting under A.
      'addon:flops:main',
      'addon:flops:alerts',
      // A core module choosing the group joins the same list; its `order` does not count.
      'core:demo:tools',
      'addon:zebra:main',
    ]);
  });

  it('lists the groups in sidebar order', () => {
    expect(arrangeNav(entries, {}).map((entry) => entry.item.group ?? 'main')).toEqual([
      'main',
      'addons',
      'addons',
      'addons',
      'addons',
      'addons',
      'footer',
    ]);
  });

  it('lets a preset group promote a remote item out of it', () => {
    const result = arrangeNav(entries, { 'addon:zebra:main': { group: 'main' } });
    // Promoted, it sorts by its own order among the built-in items.
    expect(group(result, 'main')).toEqual(['addon:zebra:main', 'core:demo:home']);
    expect(group(result, 'addons')).not.toContain('addon:zebra:main');
  });

  it('pins items with a preset order before the alphabetical rest', () => {
    const result = arrangeNav(entries, {
      'addon:zebra:main': { order: 5 },
      'addon:flops:alerts': { order: 1 },
    });
    expect(group(result, 'addons')).toEqual([
      'addon:flops:alerts',
      'addon:zebra:main',
      'addon:carbon:main',
      'addon:flops:main',
      'core:demo:tools',
    ]);
  });

  it('places loading rows by addon name and stays put when sorted again', () => {
    const arranged = arrangeNav(entries, {}).filter((entry) => entry.item.group === 'addons');
    const rows: NavRow[] = [
      ...arranged,
      { key: 'loading:mapper', loading: true, addonId: 'mapper', label: 'mapper' },
      { key: 'loading:alpha', loading: true, addonId: 'alpha', label: 'alpha' },
    ];
    const ordered = orderAddonsGroup(rows, {});
    expect(keys(ordered)).toEqual([
      'loading:alpha',
      'addon:carbon:main',
      'addon:flops:main',
      'addon:flops:alerts',
      'loading:mapper',
      'core:demo:tools',
      'addon:zebra:main',
    ]);
    expect(keys(orderAddonsGroup([...ordered].reverse(), {}))).toEqual(keys(ordered));
  });
});

describe('loadingAddonRows', () => {
  const addon = (
    name: string,
    state: 'loading' | 'failed' | 'incompatible',
    origin: AddonEntry['origin'] = 'manager',
  ) =>
    ({
      name,
      version: '1.0.0',
      sdk: '^0.1.0',
      entry: 'http://x/mf-manifest.json',
      origin,
      basePath: `/addons/${name}`,
      state,
      ...(state === 'loading' ? {} : { error: 'nope' }),
    }) as AddonEntry;
  const entries = buildNavEntries(
    from(remote('flops'), { id: 'main', label: 'FLOps', path: '/addons/flops' }),
    null,
  );

  it('gives a row to remote addons still loading, and none to failed or incompatible ones', () => {
    const rows = loadingAddonRows(
      [addon('carbon', 'loading'), addon('broken', 'failed'), addon('old', 'incompatible')],
      entries,
      {},
    );
    expect(rows).toEqual([
      { key: 'loading:carbon', loading: true, addonId: 'carbon', label: 'carbon' },
    ]);
  });

  it('skips addons that already have entries', () => {
    expect(loadingAddonRows([addon('flops', 'loading')], entries, {})).toEqual([]);
  });

  it('skips addons the preset hides or moves out of the group', () => {
    const addons = [
      addon('carbon', 'loading'),
      addon('mapper', 'loading'),
      addon('other', 'loading'),
    ];
    const rows = loadingAddonRows(addons, entries, {
      'addon:carbon:main': { hidden: true },
      'addon:mapper:main': { group: 'main' },
      'addon:other:main': { group: 'addons', order: 1 },
    });
    expect(keys(rows)).toEqual(['loading:other']);
  });
});
