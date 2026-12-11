export type DateInput = string | number | Date | null | undefined;

export interface FormatDateOptions {
  fallback?: string;
  locale?: string;
  format?: Intl.DateTimeFormatOptions;
}

export interface FormatRelativeDateOptions {
  fallback?: string;
  maxDays?: number;
  locale?: string;
  format?: Intl.DateTimeFormatOptions;
}

function parseDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return '0 B';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export function formatDate(value: DateInput, options: FormatDateOptions = {}): string {
  const date = parseDate(value);
  if (!date) return options.fallback ?? '—';
  if (options.format) {
    return new Intl.DateTimeFormat(options.locale, options.format).format(date);
  }
  return date.toLocaleString(options.locale);
}

export function formatRelativeDate(value: DateInput, options: FormatRelativeDateOptions = {}): string {
  const date = parseDate(value);
  if (!date) return options.fallback ?? 'Unknown';

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (options.maxDays !== undefined && diffDays < options.maxDays) return `${diffDays}d ago`;

  if (options.format) {
    return new Intl.DateTimeFormat(options.locale, options.format).format(date);
  }
  return date.toLocaleDateString(options.locale);
}
