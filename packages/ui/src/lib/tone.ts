import type { StatusTone } from '../components/status-badge';

/**
 * Builds the one place a feature maps backend states onto tones. Backends add states over time,
 * so an unknown or missing one gets the fallback instead of failing.
 */
export function createToneMap<S extends string>(
  map: Record<S, StatusTone>,
  fallback: StatusTone = 'neutral',
): (state: string | null | undefined) => StatusTone {
  return (state) =>
    state !== null && state !== undefined && Object.hasOwn(map, state) ? map[state as S] : fallback;
}

/** "NO_WORKER_CAPACITY" becomes "No worker capacity"; a missing state is "Unknown". */
export function humanizeState(state: string | null | undefined): string {
  const words = state
    ?.trim()
    .replace(/[_\s-]+/g, ' ')
    .toLowerCase();
  if (!words) return 'Unknown';
  return words.charAt(0).toUpperCase() + words.slice(1);
}
