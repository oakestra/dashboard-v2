import { describe, expect, it } from 'vitest';

import { canOpenApplication } from './access.ts';

describe('canOpenApplication', () => {
  it('is true for the owner only', () => {
    expect(canOpenApplication({ userId: 'alice' }, { username: 'alice' })).toBe(true);
    expect(canOpenApplication({ userId: 'alice' }, { username: 'Admin' })).toBe(false);
    expect(canOpenApplication({ userId: undefined }, { username: 'Admin' })).toBe(false);
    expect(canOpenApplication({ userId: 'alice' }, null)).toBe(false);
  });
});
