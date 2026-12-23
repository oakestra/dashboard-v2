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
 * whatever order the data arrives in. A key's color still changes when the set does; use
 * `useSeriesColors` where that happens in front of the reader.
 */
function assignSeriesColors(keys: readonly string[]): Record<string, string> {
  const result: Record<string, string> = {};
  [...new Set(keys)].sort().forEach((key, index) => {
    result[key] = seriesColor(index);
  });
  return result;
}

type Slots = ReadonlyMap<string, number>;

/** Gives every key a place in the palette of its own; the same map when nothing has to change. */
function assignSlots(slots: Slots, keys: readonly string[]): Slots {
  const next = new Map(slots);
  const shown = new Set<number>();
  const waiting = [...new Set(keys)].sort().filter((key) => {
    const slot = slots.get(key);
    // Two keys can hold the same slot when one was gone while the other got it.
    if (slot === undefined || shown.has(slot)) return true;
    shown.add(slot);
    return false;
  });
  const held = new Set(slots.values());
  const palette = Array.from({ length: CHART_COLOR_COUNT }, (_, slot) => slot);
  let changed = false;
  for (const key of waiting) {
    // The colour of a key that is gone is taken over only once no other is left.
    let slot =
      palette.find((candidate) => !held.has(candidate)) ??
      palette.find((candidate) => !shown.has(candidate));
    if (slot === undefined) {
      if (slots.has(key)) continue;
      slot = next.size % CHART_COLOR_COUNT;
    }
    next.set(key, slot);
    held.add(slot);
    shown.add(slot);
    changed = true;
  }
  return changed ? next : slots;
}

/**
 * Colors by key that stay the same for as long as the component is mounted: a filter or a refetch
 * that adds, drops or reorders keys repaints none of the others. `other` is the key of a series
 * that sums up the rest; it is neutral, so it does not read as one of them.
 */
function useSeriesColors(
  keys: readonly string[],
  { other }: { other?: string } = {},
): Record<string, string> {
  const named = keys.filter((key) => key !== other);
  const [slots, setSlots] = React.useState<Slots>(() => assignSlots(new Map(), named));
  const current = assignSlots(slots, named);
  if (current !== slots) setSlots(current);
  return Object.fromEntries(
    keys.map((key) => [
      key,
      key === other ? 'var(--muted-foreground)' : seriesColor(current.get(key) ?? 0),
    ]),
  );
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

export { assignSeriesColors, CHART_COLOR_COUNT, seriesColor, useChartColors, useSeriesColors };
