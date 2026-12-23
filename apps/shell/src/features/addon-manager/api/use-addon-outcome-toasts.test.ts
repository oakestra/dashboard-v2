import { describe, expect, it } from 'vitest';

import { addonOutcome } from './use-addon-outcome-toasts';

describe('addonOutcome', () => {
  it('announces how an install ended', () => {
    expect(addonOutcome('installing', 'active')).toBe('active');
    expect(addonOutcome('installing', 'failed')).toBe('failed');
    expect(addonOutcome('installing', 'partially_active')).toBe('partially_active');
  });

  it('announces a crash the monitor finds after the install looked fine', () => {
    expect(addonOutcome('active', 'failed')).toBe('failed');
    expect(addonOutcome('active', 'partially_active')).toBe('partially_active');
  });

  it('announces that disabling finished', () => {
    expect(addonOutcome('disabling', 'disabled')).toBe('disabled');
  });

  it('stays quiet for everything else', () => {
    expect(addonOutcome(undefined, 'failed')).toBeNull();
    expect(addonOutcome('active', 'active')).toBeNull();
    expect(addonOutcome('installing', 'disabling')).toBeNull();
    expect(addonOutcome('disabling', 'failed')).toBeNull();
    expect(addonOutcome('failed', 'active')).toBeNull();
  });
});
