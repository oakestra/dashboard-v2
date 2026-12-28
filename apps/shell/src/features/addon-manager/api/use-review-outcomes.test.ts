import { describe, expect, it } from 'vitest';

import { reviewOutcome } from './use-review-outcomes';

describe('reviewOutcome', () => {
  it('reports a finished review and waits otherwise', () => {
    expect(reviewOutcome('approved')).toBe('approved');
    expect(reviewOutcome('verification_failed')).toBe('verification_failed');
    expect(reviewOutcome('under_review')).toBeNull();
    expect(reviewOutcome(undefined)).toBeNull();
  });
});
