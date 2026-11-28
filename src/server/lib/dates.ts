/* Calendar helpers. Business dates are India Standard Time; Postgres DATE columns are read and written as UTC midnight. */

const IST_OFFSET_MS = 5.5 * 3_600_000;

/** "YYYY-MM-DD" for the IST calendar day of an instant. */
export function istDate(instant: Date = new Date()) {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** A DATE column value (UTC midnight) for "YYYY-MM-DD". */
export const dateOnly = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** "YYYY-MM-DD" from a DATE column value. */
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(iso: string, days: number) {
  const d = dateOnly(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return isoDay(d);
}

export const isWeekend = (iso: string) => [0, 6].includes(dateOnly(iso).getUTCDay());

/** Every day from `from` to `to`, inclusive. */
export function eachDay(from: string, to: string) {
  const days: string[] = [];
  for (let d = from; d <= to && days.length < 400; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Leave days: weekdays in the range that aren't holidays. */
export function workingDays(from: string, to: string, holidays: Set<string>) {
  return eachDay(from, to).filter(d => !isWeekend(d) && !holidays.has(d)).length;
}

/** Monday (IST) of the week containing `iso`. */
export function weekStart(iso: string) {
  const dow = dateOnly(iso).getUTCDay();
  return addDays(iso, dow === 0 ? -6 : 1 - dow);
}

/** "09:05" in IST for an instant. */
export function istTime(instant: Date) {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(11, 16);
}

/** An instant for an IST date and "HH:MM". */
export const istInstant = (iso: string, hhmm: string) => new Date(new Date(`${iso}T${hhmm}:00.000Z`).getTime() - IST_OFFSET_MS);

/** Great-circle distance in metres. */
export function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6_371_000;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

/** Next occurrence (today or later) of a birthday, from a "YYYY-MM-DD" date of birth. 29 Feb falls on 28 Feb outside leap years. */
export function nextBirthday(dateOfBirth: string, today: string) {
  const md = dateOfBirth.slice(5);
  const on = (y: number) => (md === '02-29' && new Date(Date.UTC(y, 1, 29)).getUTCMonth() !== 1 ? `${y}-02-28` : `${y}-${md}`);
  const year = Number(today.slice(0, 4));
  return on(year) < today ? on(year + 1) : on(year);
}
