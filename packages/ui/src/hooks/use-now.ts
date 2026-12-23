import { useEffect, useState } from 'react';

/**
 * The current time in milliseconds, refreshed every `intervalMs`. `null` stops the clock at its
 * last value.
 *
 * Every tick renders the component, so call it in a small one of its own, not in the page:
 *
 * ```tsx
 * function RunningFor({ since }: { since: number }) {
 *   return <>{formatDuration(useNow(1_000) - since)}</>;
 * }
 * ```
 */
export function useNow(intervalMs: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (intervalMs === null) return;
    // Catches up after a stop. Right after mounting the time is fresh, so nothing renders twice.
    const catchUp = setTimeout(
      () => setNow((last) => (Date.now() - last < intervalMs ? last : Date.now())),
      0,
    );
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => {
      clearTimeout(catchUp);
      clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}
