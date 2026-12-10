import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useColorScheme } from './color-scheme';
import {
  assignSeriesColors,
  CHART_COLOR_COUNT,
  seriesColor,
  useChartColors,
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
