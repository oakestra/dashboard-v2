import { useEffect, useState } from 'react';

import { formatDateTime, formatRelativeTime } from '../lib/format';

interface RelativeTimeProps {
  value: Date | string | number | null | undefined;
  /** Rendered for a missing or invalid value. */
  fallback?: string;
  className?: string;
}

const REFRESH_MS = 30_000;

function RelativeTime({ value, fallback = '-', className }: RelativeTimeProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  const date = value === null || value === undefined ? null : new Date(value);
  if (!date || Number.isNaN(date.getTime())) return <>{fallback}</>;
  return (
    <time dateTime={date.toISOString()} title={formatDateTime(date)} className={className}>
      {formatRelativeTime(date, now)}
    </time>
  );
}

export { RelativeTime };
export type { RelativeTimeProps };
