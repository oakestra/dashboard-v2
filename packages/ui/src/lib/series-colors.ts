import * as React from 'react';
import { useColorScheme } from './color-scheme';

const CHART_COLOR_COUNT = 8;

/** The CSS variable of the series at `index`, cycling after `CHART_COLOR_COUNT`. */
function seriesColor(index: number): string {
  const n = ((Math.trunc(index) % CHART_COLOR_COUNT) + CHART_COLOR_COUNT) % CHART_COLOR_COUNT;
  return `var(--chart-${n + 1})`;
}

/**
 * Colors by key, assigned in sorted key order: the same key set always yields the same colors,
 * whatever order the data arrives in. A key's color still changes when the set does.
 */
function assignSeriesColors(keys: readonly string[]): Record<string, string> {
  const result: Record<string, string> = {};
  [...new Set(keys)].sort().forEach((key, index) => {
    result[key] = seriesColor(index);
  });
  return result;
}

/**
 * The palette resolved to concrete color strings, for canvas drawing that cannot use `var()`.
 * Recomputed when the theme changes.
 */
function useChartColors(): string[] {
  const scheme = useColorScheme();
  return React.useMemo(() => {
    // `scheme` is the cache key: the values differ per theme.
    void scheme;
    const style = getComputedStyle(document.documentElement);
    return Array.from({ length: CHART_COLOR_COUNT }, (_, i) =>
      style.getPropertyValue(`--chart-${i + 1}`).trim(),
    );
  }, [scheme]);
}

export { assignSeriesColors, CHART_COLOR_COUNT, seriesColor, useChartColors };
