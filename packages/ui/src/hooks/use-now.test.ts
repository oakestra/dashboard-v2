import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useNow } from './use-now';

const START = new Date('2026-01-10T12:00:00Z').getTime();
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });
  afterEach(() => vi.useRealTimers());

  it('ticks at the interval', () => {
    const { result } = renderHook(() => useNow(1_000));
    expect(result.current).toBe(START);
    advance(999);
    expect(result.current).toBe(START);
    advance(2_001);
    expect(result.current).toBe(START + 3_000);
  });

  it('stands still with null and catches up when it runs again', () => {
    const { result, rerender } = renderHook<number, { ms: number | null }>(({ ms }) => useNow(ms), {
      initialProps: { ms: 1_000 },
    });
    advance(1_000);
    rerender({ ms: null });
    advance(60_000);
    expect(result.current).toBe(START + 1_000);
    expect(vi.getTimerCount()).toBe(0);

    rerender({ ms: 1_000 });
    advance(0);
    expect(result.current).toBe(START + 61_000);
  });

  it('stops when unmounted', () => {
    const { unmount } = renderHook(() => useNow(1_000));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
