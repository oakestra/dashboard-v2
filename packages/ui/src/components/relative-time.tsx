import { useEffect, useState } from 'react';

import { formatDateTime, formatRelativeTime } from '../lib/format';

interface RelativeTimeProps {
  value: Date | string | number | null | undefined;
  /** Rendered for a missing or invalid value. */
  fallback?: string;
  /**
   * The value may lie ahead, such as the next run of a schedule. Otherwise a time up to a minute
   * ahead reads "now".
   */
  allowFuture?: boolean;
  className?: string;
}

const REFRESH_MS = 30_000;
// `now` is up to one refresh old when a newer value arrives, and server clocks run slightly ahead.
const FUTURE_TOLERANCE_MS = 60_000;

function RelativeTime({
  value,
  fallback = '-',
  allowFuture = false,
  className,
}: RelativeTimeProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  const date = value === null || value === undefined ? null : new Date(value);
  if (!date || Number.isNaN(date.getTime())) return <>{fallback}</>;
  const ahead = date.getTime() - now;
  const shown = !allowFuture && ahead > 0 && ahead <= FUTURE_TOLERANCE_MS ? now : date;
  return (
    <time dateTime={date.toISOString()} title={formatDateTime(date)} className={className}>
      {formatRelativeTime(shown, now)}
    </time>
  );
}

export { RelativeTime };
export type { RelativeTimeProps };
