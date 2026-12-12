import { describe, expect, it } from 'vitest';

import { createToneMap, humanizeState } from './tone';

describe('createToneMap', () => {
  const toneOf = createToneMap({ RUNNING: 'success', FAILED: 'destructive' });

  it('maps known states and falls back for the rest', () => {
    expect(toneOf('RUNNING')).toBe('success');
    expect(toneOf('SOMETHING_NEW')).toBe('neutral');
    expect(toneOf(null)).toBe('neutral');
    expect(toneOf(undefined)).toBe('neutral');
  });

  it('does not read inherited object keys as states', () => {
    expect(toneOf('toString')).toBe('neutral');
  });

  it('uses a custom fallback', () => {
    expect(createToneMap({ ok: 'success' }, 'warning')('?')).toBe('warning');
  });
});

describe('humanizeState', () => {
  it.each([
    ['NO_WORKER_CAPACITY', 'No worker capacity'],
    ['partially_active', 'Partially active'],
    ['under-review', 'Under review'],
    ['', 'Unknown'],
    [null, 'Unknown'],
    [undefined, 'Unknown'],
  ])('turns %s into %s', (input, expected) => {
    expect(humanizeState(input)).toBe(expected);
  });
});
