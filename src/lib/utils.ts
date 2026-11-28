/* Formatting helpers shared across features. Dates are shown in India Standard Time. */

export const inr = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
export const lakh = (amount: number) => `₹${(amount / 100000).toLocaleString('en-IN', { maximumFractionDigits: 1 })}L`;
export const shortDate = (date: string) => date ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(date + 'T12:00:00+05:30')) : '—';

export const dateText = (date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'Asia/Kolkata' }).format(new Date(date + 'T12:00:00+05:30'));
export const timeText = (stamp: number) =>
  new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(stamp).toUpperCase();
export const minutesText = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
/** "2026-11-27 10:42" in IST, used for audit entries. */
export const nowStamp = () => new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(Date.now());
/** Joins truthy class names. */
export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');
/** Today's date in India Standard Time, as "YYYY-MM-DD" (for date inputs and comparisons). */
export const todayIST = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
/** "09:05" (24-hour) → "9:05 AM". */
export const clockText = (hhmm: string | null) => {
  if (!hhmm) return '—';
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
