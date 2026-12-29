export function formatCurrency(amount: string | number | null | undefined, currency = 'UGX'): string {
  const code = (currency || 'UGX').toUpperCase();
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return `${code} 0`;
  const isUgx = code === 'UGX';
  const hasFraction = !Number.isInteger(num);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: isUgx ? (hasFraction ? 2 : 0) : 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `${code} ${formatted}`;
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export const DAYS_OF_WEEK = [
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
];

export function dayName(day: number): string {
  return DAYS_OF_WEEK.find((d) => d.value === day)?.label ?? `Day ${day}`;
}
