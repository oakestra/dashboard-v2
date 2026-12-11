import { memo } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { AddonDefinitionError, parseAddonDefinition } from './definition';

const Page = () => null;

describe('parseAddonDefinition', () => {
  it('accepts a module with a valid default export', () => {
    const definition = {
      id: 'flops',
      routes: [
        { index: true, Component: Page },
        { path: 'jobs/:id', Component: memo(Page) },
      ],
      contributions: {
        'nav.items': [{ id: 'nav', label: 'Flops', path: '' }],
        'home.widgets': [{ id: 'w', title: 'W', component: Page, visible: () => true }],
      },
    };
    const parsed = parseAddonDefinition({ default: definition }, 'flops');
    expect(parsed.id).toBe('flops');
    expect(parsed.routes?.[0]?.Component).toBe(Page);
    expect(parsed.contributions?.['home.widgets']?.[0]?.component).toBe(Page);
  });

  it('keeps a known widget size and renders an unknown one as a card', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const parsed = parseAddonDefinition(
      {
        default: {
          id: 'flops',
          contributions: {
            'home.widgets': [
              { id: 'stat', title: 'S', component: Page, size: 'stat' },
              { id: 'huge', title: 'H', component: Page, size: 'huge' },
              { id: 'plain', title: 'P', component: Page },
            ],
          },
        },
      },
      'flops',
    );
    expect(parsed.contributions?.['home.widgets']?.map((widget) => widget.size)).toEqual([
      'stat',
      undefined,
      undefined,
    ]);
  });

  it('rejects a module without a definition', () => {
    expect(() => parseAddonDefinition({ default: undefined }, 'flops')).toThrow(
      AddonDefinitionError,
    );
    expect(() => parseAddonDefinition(null, 'flops')).toThrow(AddonDefinitionError);
  });

  it('rejects an id that does not match the addon name', () => {
    expect(() => parseAddonDefinition({ default: { id: 'other' } }, 'flops')).toThrow(
      /does not match the addon name "flops"/,
    );
  });

  it('rejects contributions without a component', () => {
    const module = {
      default: { id: 'flops', contributions: { 'home.widgets': [{ id: 'w', title: 'W' }] } },
    };
    expect(() => parseAddonDefinition(module, 'flops')).toThrow(/component/);
  });

  it('rejects duplicate contribution ids within a point', () => {
    const widget = { id: 'w', title: 'W', component: Page };
    const module = {
      default: { id: 'flops', contributions: { 'home.widgets': [widget, widget] } },
    };
    expect(() => parseAddonDefinition(module, 'flops')).toThrow(/duplicate id "w"/);
  });

  it('rejects absolute nav paths and route paths', () => {
    expect(() =>
      parseAddonDefinition(
        {
          default: {
            id: 'flops',
            contributions: { 'nav.items': [{ id: 'n', label: 'N', path: '/admin' }] },
          },
        },
        'flops',
      ),
    ).toThrow(/relative to the addon base path/);
    expect(() =>
      parseAddonDefinition(
        { default: { id: 'flops', routes: [{ path: '/x', Component: Page }] } },
        'flops',
      ),
    ).toThrow(/relative to the addon base path/);
  });

  it('accepts nav sub-items and validates them like top-level items', () => {
    const withChildren = (children: unknown[]) => ({
      default: {
        id: 'flops',
        contributions: {
          'nav.items': [{ id: 'main', label: 'Flops', path: '', children }],
        },
      },
    });

    const parsed = parseAddonDefinition(
      withChildren([
        { id: 'jobs', label: 'Jobs', path: 'jobs', roles: ['Admin'] },
        // Only one level is rendered; a nested `children` key is dropped, not passed on.
        { id: 'logs', label: 'Logs', path: 'logs', children: [{ id: 'x', label: 'X', path: 'x' }] },
      ]),
      'flops',
    );
    expect(parsed.contributions?.['nav.items']?.[0]?.children).toEqual([
      { id: 'jobs', label: 'Jobs', path: 'jobs', roles: ['Admin'] },
      { id: 'logs', label: 'Logs', path: 'logs' },
    ]);

    expect(() =>
      parseAddonDefinition(withChildren([{ id: 'a', label: 'A', path: '/admin' }]), 'flops'),
    ).toThrow(/relative to the addon base path/);
    expect(() =>
      parseAddonDefinition(
        withChildren([{ id: 'a', label: 'A', path: 'https://x.test' }]),
        'flops',
      ),
    ).toThrow(/relative to the addon base path/);
    expect(() =>
      parseAddonDefinition(
        withChildren([
          { id: 'a', label: 'A', path: 'a' },
          { id: 'a', label: 'B', path: 'b' },
        ]),
        'flops',
      ),
    ).toThrow(/duplicate id "a"/);
    expect(() => parseAddonDefinition(withChildren([{ id: 'a', path: 'a' }]), 'flops')).toThrow(
      /label/,
    );
  });

  it('keeps nav badges on items and sub-items and rejects ones that are not components', () => {
    const withBadges = (badge: unknown) => ({
      default: {
        id: 'flops',
        contributions: {
          'nav.items': [
            {
              id: 'main',
              label: 'Flops',
              path: '',
              badge,
              children: [{ id: 'jobs', label: 'Jobs', path: 'jobs', badge }],
            },
          ],
        },
      },
    });

    const parsed = parseAddonDefinition(withBadges(Page), 'flops');
    const item = parsed.contributions?.['nav.items']?.[0];
    expect(item?.badge).toBe(Page);
    expect(item?.children?.[0]?.badge).toBe(Page);

    expect(() => parseAddonDefinition(withBadges('3'), 'flops')).toThrow(
      /must be a React component/,
    );
  });

  it('validates nested routes', () => {
    const module = {
      default: {
        id: 'flops',
        routes: [{ path: 'a', children: [{ path: 'b', Component: 'not a component' }] }],
      },
    };
    expect(() => parseAddonDefinition(module, 'flops')).toThrow(/React component/);
  });

  it('keeps the label, route roles, crumbs and widths', () => {
    const parsed = parseAddonDefinition(
      {
        default: {
          id: 'flops',
          label: 'FLOps',
          routes: [
            {
              path: 'admin',
              roles: ['Admin'],
              crumb: 'Admin',
              children: [{ path: 'jobs', crumb: 'Jobs', Component: Page }],
            },
          ],
        },
      },
      'flops',
    );
    expect(parsed.label).toBe('FLOps');
    expect(parsed.routes?.[0]).toMatchObject({ roles: ['Admin'], crumb: 'Admin' });
    expect(parsed.routes?.[0]?.children?.[0]?.crumb).toBe('Jobs');
  });

  it('accepts a component as crumb', () => {
    const Crumb = () => 'B';
    const parsed = parseAddonDefinition(
      {
        default: { id: 'flops', routes: [{ path: 'a', children: [{ path: 'b', crumb: Crumb }] }] },
      },
      'flops',
    );
    expect(parsed.routes?.[0]?.children?.[0]?.crumb).toBe(Crumb);
  });

  it.each([
    ['an empty label', { label: '' }, /label/],
    ['a label that is not a string', { label: 42 }, /label/],
    ['roles that are not a list', { routes: [{ path: 'a', roles: 'Admin' }] }, /roles/],
    ['an empty crumb', { routes: [{ path: 'a', crumb: '' }] }, /crumb/],
    [
      'a crumb that is neither text nor a component',
      { routes: [{ path: 'a', crumb: 42 }] },
      /crumb/,
    ],
  ])('rejects %s', (_case, fields, message) => {
    expect(() => parseAddonDefinition({ default: { id: 'flops', ...fields } }, 'flops')).toThrow(
      message,
    );
  });

  it('loads an addon that still contributes the removed settings.panels point', () => {
    // Addon settings moved to the addon's own page; old builds keep loading without the panel.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const parsed = parseAddonDefinition(
      {
        default: {
          id: 'flops',
          contributions: {
            'nav.items': [{ id: 'nav', label: 'Flops', path: '' }],
            'settings.panels': [{ id: 's', title: 'S', component: Page }],
          },
        },
      },
      'flops',
    );
    expect(Object.keys(parsed.contributions ?? {})).toEqual(['nav.items']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('flops'), ['settings.panels']);
  });

  describe('commands', () => {
    const parseActions = (actions: unknown[]) =>
      parseAddonDefinition(
        { default: { id: 'flops', contributions: { 'command.actions': actions } } },
        'flops',
      );

    it('accepts actions with a relative path or a run function, and sources', () => {
      const run = () => undefined;
      const search = () => Promise.resolve([]);
      const parsed = parseAddonDefinition(
        {
          default: {
            id: 'flops',
            contributions: {
              'command.actions': [
                { id: 'open', label: 'Open', path: 'jobs?state=failed', keywords: ['history'] },
                { id: 'index', label: 'Index', path: '', icon: Page },
                { id: 'run', label: 'Run', run },
              ],
              'command.sources': [{ id: 'jobs', label: 'Jobs', minQueryLength: 3, search }],
            },
          },
        },
        'flops',
      );
      expect(parsed.contributions?.['command.actions']?.[2]?.run).toBe(run);
      expect(parsed.contributions?.['command.sources']?.[0]?.search).toBe(search);
    });

    it.each([
      ['both', { id: 'a', label: 'A', path: 'x', run: () => undefined }],
      ['neither', { id: 'a', label: 'A' }],
    ])('rejects an action with %s of path and run', (_name, action) => {
      expect(() => parseActions([action])).toThrow(/either `path` or `run`/);
    });

    it.each(['/jobs', 'https://example.com', 'javascript:alert(1)'])(
      'rejects the path %s, which is not relative',
      (path) => {
        expect(() => parseActions([{ id: 'a', label: 'A', path }])).toThrow(AddonDefinitionError);
      },
    );

    it.each(['..', '../users', 'a/../../users', '%2e%2E/users', '..\\users', '..?x=1'])(
      'rejects the path %s, which leaves the addon',
      (path) => {
        expect(() => parseActions([{ id: 'a', label: 'A', path }])).toThrow(/must not leave/);
      },
    );

    it('allows dots that do not go anywhere', () => {
      expect(() =>
        parseActions([{ id: 'a', label: 'A', path: 'v1..2/a..b?from=../x' }]),
      ).not.toThrow();
    });

    it('rejects duplicate ids', () => {
      const action = { id: 'a', label: 'A', path: '' };
      expect(() => parseActions([action, action])).toThrow(/duplicate id/);
    });

    it.each([
      ['no search function', { id: 's', label: 'S', search: 'nope' }],
      ['a zero minimum', { id: 's', label: 'S', search: () => [], minQueryLength: 0 }],
    ])('rejects a source with %s', (_name, source) => {
      expect(() =>
        parseAddonDefinition(
          { default: { id: 'flops', contributions: { 'command.sources': [source] } } },
          'flops',
        ),
      ).toThrow(AddonDefinitionError);
    });
  });

  describe.each(['application.detail.actions', 'service.detail.actions', 'cluster.detail.actions'])(
    '%s',
    (point) => {
      const parseActions = (actions: unknown[]) =>
        parseAddonDefinition(
          { default: { id: 'flops', contributions: { [point]: actions } } },
          'flops',
        );

      it('accepts entries with a relative path or a run function', () => {
        const run = () => undefined;
        const parsed = parseActions([
          { id: 'open', label: 'Open', path: 'jobs?state=failed', icon: Page },
          { id: 'run', label: 'Run', run, destructive: true, roles: ['Admin'], order: 5 },
        ]);
        const actions = parsed.contributions?.[point as 'service.detail.actions'];
        expect(actions?.[0]?.path).toBe('jobs?state=failed');
        expect(actions?.[1]).toMatchObject({ run, destructive: true, roles: ['Admin'], order: 5 });
      });

      it.each([
        ['both', { id: 'a', label: 'A', path: 'x', run: () => undefined }],
        ['neither', { id: 'a', label: 'A' }],
      ])('rejects an entry with %s of path and run', (_name, action) => {
        expect(() => parseActions([action])).toThrow(/either `path` or `run`/);
      });

      it.each(['/jobs', 'https://example.com', '../users', '%2e%2E/users'])(
        'rejects the path %s',
        (path) => {
          expect(() => parseActions([{ id: 'a', label: 'A', path }])).toThrow(AddonDefinitionError);
        },
      );

      it.each([
        ['no label', { id: 'a', path: '' }],
        ['an icon that is not a component', { id: 'a', label: 'A', path: '', icon: 'trash' }],
        [
          'a destructive flag that is not a boolean',
          { id: 'a', label: 'A', path: '', destructive: 'yes' },
        ],
      ])('rejects an entry with %s', (_name, action) => {
        expect(() => parseActions([action])).toThrow(AddonDefinitionError);
      });

      it('rejects duplicate ids', () => {
        const action = { id: 'a', label: 'A', path: '' };
        expect(() => parseActions([action, action])).toThrow(/duplicate id/);
      });
    },
  );

  it('keeps a declared settings page and rejects a path that leaves the addon', () => {
    const settings = { path: 'settings', label: 'FLOps', roles: ['Admin'] };
    expect(parseAddonDefinition({ id: 'flops', settings }, 'flops').settings).toEqual(settings);
    for (const path of ['/settings', '../settings', 'a/../../b']) {
      expect(() => parseAddonDefinition({ id: 'flops', settings: { path } }, 'flops')).toThrow(
        AddonDefinitionError,
      );
    }
  });

  it('drops extension points this shell does not know', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const parsed = parseAddonDefinition(
      { default: { id: 'flops', contributions: { 'future.point': [{ id: 'x' }] } } },
      'flops',
    );
    expect(parsed.contributions).toEqual({});
    expect(warn).toHaveBeenCalled();
  });
});
