import { DEFAULT_LOCALE, getActiveLocale } from '@/i18n';

export { DEFAULT_LOCALE };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

/**
 * Resolves the active system IANA timezone (e.g., "Asia/Shanghai", "America/New_York").
 */
export function getSystemTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Returns a canonical ISO 8601 UTC timestamp string for storage and auditability.
 */
export function nowIsoTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Parses an ISO timestamp into epoch milliseconds for reliable chronological sorting.
 */
export function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Formats an ISO timestamp using Intl.DateTimeFormat with full date, time to seconds,
 * and an unambiguous system timezone offset (e.g., "Dec 18, 2026, 09:42:15 GMT+8").
 * Pass `locale` when switching application language in the future.
 */
export function formatDateTimeWithTz(
  iso: string | null | undefined,
  locale: string = getActiveLocale(),
  timeZone: string = getSystemTimeZone()
): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return ISO_DATE_RE.test(iso) ? iso : String(iso);
  }

  try {
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone,
      timeZoneName: 'shortOffset',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

/**
 * Formats a detailed localized date-time string including weekday, offset, and IANA timezone
 * for tooltips and provenance inspection.
 */
export function formatDateTimeTooltip(
  iso: string | null | undefined,
  locale: string = getActiveLocale(),
  timeZone: string = getSystemTimeZone()
): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);

  try {
    const formatted = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone,
      timeZoneName: 'shortOffset',
    }).format(date);
    return `${formatted} (${timeZone})`;
  } catch {
    return `${date.toISOString()} (${timeZone})`;
  }
}
