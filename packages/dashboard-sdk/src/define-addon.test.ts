import { describe, expect, expectTypeOf, it } from 'vitest';

import { defineAddon, type AddonDefinition } from './define-addon';

const Page = () => null;

describe('defineAddon', () => {
  it('returns the definition as it is', () => {
    const definition: AddonDefinition = { label: 'FLOps', routes: [{ index: true }] };
    expect(defineAddon(definition)).toBe(definition);
    expectTypeOf(defineAddon({})).toEqualTypeOf<AddonDefinition>();
  });

  it('reports unknown and misspelled keys at every level', () => {
    // @ts-expect-error the shell names the addon, not its build
    defineAddon({ id: 'flops' });
    // @ts-expect-error label
    defineAddon({ lable: 'FLOps' });
    // @ts-expect-error settings
    defineAddon({ settngs: { path: 'settings' } });
    // @ts-expect-error `roles`: with this typo everyone could open the page
    defineAddon({ routes: [{ path: 'a', Component: Page, role: ['Admin'] }] });
    // @ts-expect-error addon routes have no loaders
    defineAddon({ routes: [{ path: 'a', Component: Page, loader: () => null }] });
    // @ts-expect-error `Component: React.lazy(...)` instead
    defineAddon({ routes: [{ path: 'a', lazy: () => Promise.resolve({ Component: Page }) }] });
    // @ts-expect-error nav.items
    defineAddon({ contributions: { 'nav.item': [] } });
    defineAddon({
      // @ts-expect-error `roles` on a nav item
      contributions: { 'nav.items': [{ id: 'n', label: 'N', path: '', role: ['Admin'] }] },
    });
    defineAddon({
      // @ts-expect-error `size` on a widget
      contributions: { 'home.widgets': [{ id: 'w', title: 'W', component: Page, sise: 'stat' }] },
    });
  });
});
