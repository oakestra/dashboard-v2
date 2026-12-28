import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useColorScheme } from './color-scheme';
import {
  assignSeriesColors,
  CHART_COLOR_COUNT,
  seriesColor,
  useChartColors,
  useSeriesColors,
} from './series-colors';

afterEach(() => {
  document.documentElement.className = '';
  document.documentElement.removeAttribute('style');
});

describe('seriesColor', () => {
  it('cycles through the palette, also for negative indexes', () => {
    expect(seriesColor(0)).toBe('var(--chart-1)');
    expect(seriesColor(7)).toBe('var(--chart-8)');
    expect(seriesColor(CHART_COLOR_COUNT)).toBe('var(--chart-1)');
    expect(seriesColor(-1)).toBe('var(--chart-8)');
  });
});

describe('assignSeriesColors', () => {
  it('gives the same colors whatever the key order', () => {
    expect(assignSeriesColors(['b', 'a', 'c'])).toEqual(assignSeriesColors(['c', 'b', 'a']));
    expect(assignSeriesColors(['b', 'a'])).toEqual({ a: 'var(--chart-1)', b: 'var(--chart-2)' });
  });

  it('ignores duplicate keys', () => {
    expect(Object.keys(assignSeriesColors(['a', 'a', 'b']))).toEqual(['a', 'b']);
  });
});

describe('useSeriesColors', () => {
  const setup = (keys: string[], other?: string) =>
    renderHook((props: { keys: string[] }) => useSeriesColors(props.keys, { other }), {
      initialProps: { keys },
    });

  it('starts like assignSeriesColors and keeps every color when keys come, go and move', () => {
    const { result, rerender } = setup(['c', 'a', 'b']);
    const first = result.current;
    expect(first).toEqual(assignSeriesColors(['a', 'b', 'c']));
    rerender({ keys: ['c'] });
    expect(result.current).toEqual({ c: first.c });
    rerender({ keys: ['0', 'c', 'b', 'a'] });
    expect(result.current).toEqual({ ...first, '0': 'var(--chart-4)' });
  });

  it('paints the rest neutral, without using up a color', () => {
    const { result } = setup(['a', 'rest', 'z'], 'rest');
    expect(result.current).toEqual({
      a: 'var(--chart-1)',
      rest: 'var(--muted-foreground)',
      z: 'var(--chart-2)',
    });
  });

  it('gives the color of a key that is gone away only when no other is left', () => {
    const all = Array.from({ length: CHART_COLOR_COUNT }, (_, index) => `k${index}`);
    const { result, rerender } = setup(all);
    const first = result.current;
    rerender({ keys: [...all.slice(1), 'new'] });
    expect(result.current.new).toBe(first.k0);
    // Back again, and the two never share a color while another one is free.
    rerender({ keys: ['k0', 'new', 'k5'] });
    expect(new Set(Object.values(result.current)).size).toBe(3);
    expect(result.current.k5).toBe(first.k5);
  });

  it('repeats colors with more keys than colors', () => {
    const { result } = setup(Array.from({ length: 11 }, (_, index) => `k${index}`));
    expect(new Set(Object.values(result.current)).size).toBe(CHART_COLOR_COUNT);
  });
});

describe('useColorScheme', () => {
  it('follows the dark class on html', async () => {
    const { result } = renderHook(() => useColorScheme());
    expect(result.current).toBe('light');
    await act(async () => {
      document.documentElement.classList.add('dark');
      await Promise.resolve();
    });
    expect(result.current).toBe('dark');
  });
});

describe('useChartColors', () => {
  it('resolves the eight variables again when the theme changes', async () => {
    document.documentElement.style.setProperty('--chart-1', 'red');
    const { result } = renderHook(() => useChartColors());
    expect(result.current).toHaveLength(8);
    expect(result.current[0]).toBe('red');
    await act(async () => {
      document.documentElement.style.setProperty('--chart-1', 'blue');
      document.documentElement.classList.add('dark');
      await Promise.resolve();
    });
    expect(result.current[0]).toBe('blue');
  });
});
