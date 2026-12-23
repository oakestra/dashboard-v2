import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  joinAddonPath,
  resolveAddonContributions,
  selectContributions,
  type RegisteredContributions,
} from './addon-contributions';
import type { Contributions, Widget } from './extension-points';
import type { SlotSource } from './slot';
import type { CurrentUser } from './types';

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

/** Registers the sources in the order given. */
const register = (...entries: [SlotSource, Contributions][]) =>
  Object.fromEntries(
    entries.map(([source, contributions], sequence): [string, RegisteredContributions] => [
      `${source.kind}:${source.id}`,
      { source, contributions, sequence },
    ]),
  );

const core = (id: string): SlotSource => ({ kind: 'core', id, label: id });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('joinAddonPath', () => {
  it.each([
    ['', '/addons/flops'],
    ['./', '/addons/flops'],
    ['jobs', '/addons/flops/jobs'],
    ['./jobs/7', '/addons/flops/jobs/7'],
    ['settings?tab=limits', '/addons/flops/settings?tab=limits'],
    ['?new=1', '/addons/flops?new=1'],
  ])('joins %j', (path, expected) => {
    expect(joinAddonPath('/addons/flops', path)).toBe(expected);
  });
});

describe('resolveAddonContributions', () => {
  const run = () => undefined;

  it('resolves action paths of an addon without nav items', () => {
    const contributions = resolveAddonContributions(
      {
        contributions: {
          'command.actions': [
            { id: 'index', label: 'Index', path: '' },
            { id: 'jobs', label: 'Jobs', path: 'jobs' },
            { id: 'run', label: 'Run', run },
          ],
        },
      },
      '/addons/flops',
    );
    expect(contributions['command.actions']?.map((action) => action.path)).toEqual([
      '/addons/flops',
      '/addons/flops/jobs',
      undefined,
    ]);
    expect(contributions['command.actions']?.[2]?.run).toBe(run);
  });

  it('keeps a query on the index route directly behind the base path', () => {
    const contributions = resolveAddonContributions(
      {
        contributions: {
          'command.actions': [
            { id: 'index', label: 'Index', path: '?only=failed' },
            { id: 'sub', label: 'Sub', path: 'jobs?state=failed' },
          ],
        },
      },
      '/reports',
    );
    expect(contributions['command.actions']?.map((action) => action.path)).toEqual([
      '/reports?only=failed',
      '/reports/jobs?state=failed',
    ]);
  });

  it('resolves the paths of detail actions and keeps their run', () => {
    const contributions = resolveAddonContributions(
      {
        contributions: {
          'application.detail.actions': [{ id: 'jobs', label: 'Jobs', path: 'jobs' }],
          'service.detail.actions': [{ id: 'run', label: 'Run', run }],
          'cluster.detail.actions': [{ id: 'index', label: 'Index', path: '?cluster=1' }],
        },
      },
      '/addons/flops',
    );
    expect(contributions['application.detail.actions']?.[0]?.path).toBe('/addons/flops/jobs');
    expect(contributions['service.detail.actions']?.[0]?.run).toBe(run);
    expect(contributions['cluster.detail.actions']?.[0]?.path).toBe('/addons/flops?cluster=1');
  });

  it('leaves points it has nothing to resolve in alone', () => {
    expect(resolveAddonContributions({}, '/addons/flops')).toEqual({});
  });
});

describe('selectContributions', () => {
  const sources = register(
    [core('core'), { 'home.widgets': [widget('late'), widget('second', { order: 2 })] }],
    [
      core('other'),
      {
        'home.widgets': [
          widget('first', { order: 1 }),
          widget('admin-only', { order: 3, roles: ['Admin'] }),
          widget('hidden', { visible: () => false }),
        ],
      },
    ],
  );
  const ids = (from: typeof sources, user: CurrentUser) =>
    selectContributions(from, 'home.widgets', user).map(({ item }) => item.id);

  it('sorts by order and then by registration, and hides what visible() rejects', () => {
    expect(ids(sources, admin)).toEqual(['first', 'second', 'admin-only', 'late']);
  });

  it('filters by role', () => {
    expect(ids(sources, provider)).toEqual(['first', 'second', 'late']);
  });

  it('hides a contribution whose visible() throws, and only that one', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = widget('broken', {
      visible: () => {
        throw new Error('boom');
      },
    });
    expect(ids(register([core('a'), { 'home.widgets': [broken, widget('ok')] }]), admin)).toEqual([
      'ok',
    ]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('broken'), expect.any(Error));
  });

  it('orders tied remote addons by name, whatever order they finished loading in', () => {
    const remote = (id: string, displayName: string): SlotSource => ({
      kind: 'addon',
      id,
      label: `addon "${id}"`,
      remote: true,
      displayName,
    });
    const tied = register(
      [remote('zeta', 'Zeta'), { 'home.widgets': [widget('zeta-1'), widget('zeta-2')] }],
      [remote('b-alpha', 'alpha'), { 'home.widgets': [widget('alpha')] }],
      [remote('a-alpha', 'Alpha'), { 'home.widgets': [widget('alpha-dup')] }],
      [{ ...remote('linked', 'Z'), remote: false }, { 'home.widgets': [widget('linked')] }],
      [core('core'), { 'home.widgets': [widget('core')] }],
      [remote('ordered', 'Ordered'), { 'home.widgets': [widget('first', { order: 1 })] }],
    );
    expect(ids(tied, admin)).toEqual([
      'first',
      'linked',
      'core',
      'alpha-dup',
      'alpha',
      'zeta-1',
      'zeta-2',
    ]);
  });

  it('passes the slot context to visible()', () => {
    const onlyC1 = {
      id: 'only-c1',
      title: 't',
      component: Noop,
      visible: ({ clusterId }: { clusterId: string }) => clusterId === 'c1',
    };
    const one = register([core('c'), { 'cluster.widgets': [onlyC1] }]);
    expect(selectContributions(one, 'cluster.widgets', admin, { clusterId: 'c1' })).toHaveLength(1);
    expect(selectContributions(one, 'cluster.widgets', admin, { clusterId: 'c2' })).toHaveLength(0);
  });
});
