import { describe, expect, it, vi } from 'vitest';

import { createAddonRegistry, setEntry } from '../addons/addon-registry';
import { addonSource, type ResolvedAddon } from '../addons/ui-addons';
import { createContributionHost } from './contribution-host';
import { createContributionRegistry } from './registry';

const flops: ResolvedAddon = {
  name: 'flops',
  version: '1.2.0',
  sdk: '^0.1.0',
  entry: 'http://localhost/addon-assets/flops/mf-manifest.json',
  basePath: '/addons/flops',
  origin: 'manager',
};

function setup() {
  const contributions = createContributionRegistry();
  const addons = createAddonRegistry();
  return { contributions, addons, host: createContributionHost(contributions, addons) };
}

describe('createContributionHost', () => {
  it('is loading until discovery answers and while an addon downloads', () => {
    const { addons, host } = setup();
    expect(host.getSnapshot().loading).toBe(true);

    addons.setState({ availability: 'available' });
    expect(host.getSnapshot().loading).toBe(false);

    setEntry(addons, { ...flops, state: 'loading' });
    expect(host.getSnapshot().loading).toBe(true);
  });

  it('keeps one snapshot per state and notifies on changes of either registry', () => {
    const { contributions, addons, host } = setup();
    const onChange = vi.fn();
    const stop = host.subscribe(onChange);
    const first = host.getSnapshot();
    expect(host.getSnapshot()).toBe(first);

    contributions.getState().register(addonSource(flops, 'Flops'), {
      'application.detail.actions': [{ id: 'x', label: 'X', path: '/addons/flops' }],
    });
    addons.setState({ availability: 'available' });
    expect(onChange).toHaveBeenCalledTimes(2);
    stop();

    const [entry] = host.getSnapshot().select('application.detail.actions', null);
    expect(entry).toMatchObject({
      key: 'addon:flops:x',
      source: { remote: true, displayName: 'Flops', version: '1.2.0' },
      addon: { addonId: 'flops', basePath: '/addons/flops' },
    });
  });
});
