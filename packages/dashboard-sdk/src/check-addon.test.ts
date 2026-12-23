import { describe, expect, it } from 'vitest';

import { checkAddon } from './check-addon';
import type { AddonDefinition } from './define-addon';

const Page = () => null;

const valid: AddonDefinition = {
  label: 'Pools',
  routes: [
    { index: true, Component: Page },
    { path: 'pools/:poolId', Component: Page },
    {
      path: 'admin',
      roles: ['Admin'],
      children: [
        { index: true, Component: Page },
        { path: 'limits', Component: Page },
      ],
    },
  ],
  contributions: {
    'nav.items': [
      {
        id: 'main',
        label: 'Pools',
        path: '',
        children: [{ id: 'admin', label: 'Admin', path: './admin' }],
      },
    ],
    'command.actions': [
      { id: 'new', label: 'New pool', path: '?new=1' },
      { id: 'refresh', label: 'Refresh', run: () => undefined },
    ],
    'cluster.detail.actions': [{ id: 'open', label: 'Open pool', path: 'pools/7#nodes' }],
  },
  settings: { path: 'admin/limits?tab=cpu' },
};

const problemsOf = (definition: object): string => {
  try {
    checkAddon(definition);
  } catch (error) {
    return (error as Error).message;
  }
  return '';
};

describe('checkAddon', () => {
  it('accepts a definition whose links all lead to a page', () => {
    expect(() => checkAddon(valid)).not.toThrow();
    expect(() => checkAddon({})).not.toThrow();
  });

  it('reports what the dashboard would reject the addon for', () => {
    const message = problemsOf({
      routes: [{ path: '/x', Component: Page }],
      contributions: { 'home.widgets': [{ id: 'w', title: 'W' }] },
    });
    expect(message).toContain('must be relative to the addon base path');
    expect(message).toContain('must be a React component');
    expect(message).toContain('contributions["home.widgets"][0].component');
  });

  it('lists unknown fields and dead links of every kind in one error', () => {
    const message = problemsOf({
      ...valid,
      routes: [...(valid.routes ?? []), { path: 'x', Component: Page, role: ['Admin'] }],
      contributions: {
        'nav.items': [
          {
            id: 'main',
            label: 'Pools',
            path: 'poolz',
            group: 'labs',
            children: [{ id: 'c', label: 'C', path: 'admin/nope' }],
          },
        ],
        'command.actions': [{ id: 'a', label: 'A', path: 'pools' }],
        'application.detail.actions': [{ id: 'a', label: 'A', path: 'report' }],
        'service.detail.actions': [{ id: 'a', label: 'A', path: 'report' }],
        'cluster.detail.actions': [{ id: 'a', label: 'A', path: 'report?x=1' }],
      },
      settings: { path: 'settings' },
    });
    expect(message.split('\n')).toEqual([
      'Problems in the addon definition:',
      '- routes[3].role: unknown to this SDK, the dashboard ignores it',
      '- contributions["nav.items"][0].group: unknown to this SDK, the dashboard ignores it',
      `- contributions["nav.items"][0].path: "poolz" matches none of the addon's routes`,
      `- contributions["nav.items"][0].children[0].path: "admin/nope" matches none of the addon's routes`,
      `- contributions["command.actions"][0].path: "pools" matches none of the addon's routes`,
      `- contributions["application.detail.actions"][0].path: "report" matches none of the addon's routes`,
      `- contributions["service.detail.actions"][0].path: "report" matches none of the addon's routes`,
      `- contributions["cluster.detail.actions"][0].path: "report?x=1" matches none of the addon's routes`,
      `- settings.path: "settings" matches none of the addon's routes`,
    ]);
  });

  it('reports a link to a route that only groups others', () => {
    expect(
      problemsOf({
        routes: [{ path: 'admin', children: [{ path: 'limits', Component: Page }] }],
        settings: { path: 'admin' },
      }),
    ).toContain('settings.path: "admin" leads to a route without a Component');
  });
});
