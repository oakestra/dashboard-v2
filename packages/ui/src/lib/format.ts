const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

/**
 * Formats a byte count with binary steps (1 KB = 1024 B), the way the backend's memory figures
 * are meant to be read. Non-finite or negative input renders as "-".
 */
export function formatBytes(bytes: number | null | undefined, fractionDigits = 1): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), BYTE_UNITS.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${trimTrailingZeros(value.toFixed(fractionDigits))} ${BYTE_UNITS[exponent]}`;
}

export const BYTES_PER_MB = 1024 * 1024;

/** `formatBytes` for the megabyte figures the backend uses for memory requirements and VRAM. */
export function formatMegabytes(mb: number | null | undefined, fractionDigits = 1): string {
  return formatBytes(mb === null || mb === undefined ? mb : mb * BYTES_PER_MB, fractionDigits);
}

/** "1 service", "3 services". */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** Formats a value that is already a percentage (`42.5` becomes `42.5%`), not a 0..1 ratio. */
export function formatPercent(value: number | null | undefined, fractionDigits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return `${trimTrailingZeros(value.toFixed(fractionDigits))}%`;
}

const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

const relativeFormat = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "5 minutes ago", "in 2 hours", "now". `now` is injectable so tests do not depend on the clock. */
export function formatRelativeTime(
  date: Date | string | number | null | undefined,
  now: Date | number = Date.now(),
): string {
  if (date === null || date === undefined) return '-';
  const time = new Date(date).getTime();
  if (Number.isNaN(time)) return '-';
  const seconds = Math.round((time - new Date(now).getTime()) / 1000);
  if (Math.abs(seconds) < 10) return 'now';
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.round(seconds / size), unit);
  }
  return relativeFormat.format(seconds, 'second');
}

/** Two letters for an avatar: of the first two words of a name, or of its only word. */
export function initials(name: string): string {
  const [first = '', second] = name.split(/[\s._-]+/).filter(Boolean);
  return (second ? first.charAt(0) + second.charAt(0) : first.slice(0, 2)).toUpperCase();
}

const LEGACY_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * Parses the date strings the backend stores for users: `dd/mm/yyyy hh:mm` (with or without a
 * comma, written by the old and the new dashboard) or ISO 8601. `new Date()` would read the
 * legacy form as month-first, so it has to be matched by hand. Returns undefined for anything else.
 */
export function parseLegacyDate(value: string | null | undefined): Date | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  const legacy = LEGACY_DATE.exec(text);
  if (legacy) {
    const [day = 0, month = 0, year = 0, hour = 0, minute = 0, second = 0] = legacy
      .slice(1)
      .map((part) => Number(part ?? 0));
    const date = new Date(year, month - 1, day, hour, minute, second);
    // Date rolls 31/02 over to March; treat that as invalid input instead.
    return date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
  }
  if (!/^\d{4}-\d{2}-\d{2}/.test(text)) return undefined;
  const iso = new Date(text);
  return Number.isNaN(iso.getTime()) ? undefined : iso;
}

/**
 * Writes the `dd/mm/yyyy hh:mm` form `parseLegacyDate` reads. The backend stores user creation
 * dates that way and other tools parse it, so new users keep it.
 */
export function formatLegacyDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const dayTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** "Nov 1, 2026" in the viewer's locale. */
export function formatDate(date: Date): string {
  return dayFormat.format(date);
}

/** "Nov 1, 2026, 4:34 PM", for tooltips next to a `formatDate` cell. */
export function formatDateTime(date: Date): string {
  return dayTimeFormat.format(date);
}

function trimTrailingZeros(text: string): string {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

const compactFormat = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** "1.2K", "3.4M". */
export function formatCount(count: number | null | undefined): string {
  if (count === null || count === undefined || !Number.isFinite(count)) return '-';
  return compactFormat.format(count);
}

const DURATION_UNITS = [
  ['d', 86_400_000],
  ['h', 3_600_000],
  ['min', 60_000],
  ['s', 1000],
] as const;

/** "850 ms", "12 s", "3 min 20 s", "2 h 5 min", "3 d 4 h": the two largest non-zero units. */
export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return '-';
  // Rounded first, so 999.6 is "1 s" and never "1000 ms".
  const whole = Math.round(ms);
  if (whole < 1000) return `${whole} ms`;
  let rest = whole;
  const parts: string[] = [];
  for (const [unit, size] of DURATION_UNITS) {
    const amount = Math.floor(rest / size);
    rest -= amount * size;
    if (amount > 0) parts.push(`${amount} ${unit}`);
    else if (parts.length > 0) break;
    if (parts.length === 2) break;
  }
  return parts.join(' ');
}

/** "5 min", "2 h", "3 d": how old something is, without "ago". Under a minute is "<1 min". */
export function formatAge(
  date: Date | string | number | null | undefined,
  now: Date | number = Date.now(),
): string {
  if (date === null || date === undefined) return '-';
  const time = new Date(date).getTime();
  if (Number.isNaN(time)) return '-';
  const minutes = Math.floor(Math.max(0, new Date(now).getTime() - time) / 60_000);
  if (minutes < 1) return '<1 min';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}
