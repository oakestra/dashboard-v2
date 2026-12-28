import { afterEach, describe, expect, it, vi } from 'vitest';

import { addonEntryUrl } from './addons/ui-addons';
import { routerBasename, sitePath, withoutBasename } from './base-path';

afterEach(() => vi.unstubAllEnvs());

describe('base path', () => {
  it('changes nothing at the root', () => {
    expect(sitePath('/config.json')).toBe('/config.json');
    expect(routerBasename()).toBeUndefined();
    expect(withoutBasename('/profile')).toBe('/profile');
    expect(addonEntryUrl('example', 'https://dash.test')).toBe(
      'https://dash.test/addon-assets/example/mf-manifest.json',
    );
  });

  it('prefixes site files and the router below a subpath', () => {
    vi.stubEnv('BASE_URL', '/dashboard-v2/');
    expect(sitePath('/config.json')).toBe('/dashboard-v2/config.json');
    expect(sitePath('brand/logo.png')).toBe('/dashboard-v2/brand/logo.png');
    expect(routerBasename()).toBe('/dashboard-v2');
    expect(withoutBasename('/dashboard-v2/login')).toBe('/login');
    expect(withoutBasename('/dashboard-v2')).toBe('/');
    expect(withoutBasename('/dashboard-v20/x')).toBe('/dashboard-v20/x');
    expect(addonEntryUrl('carbon', 'https://org.github.io')).toBe(
      'https://org.github.io/dashboard-v2/addon-assets/carbon/mf-manifest.json',
    );
  });
});
