// The dates the user has chosen to look at, on any page. They're kept in the
// address (see route.ts), and null means all of them.

import type { Period } from "./period.ts";

/** The part of the whole history in `dates`, or null if they don't meet. */
export function periodIn(whole: Period, dates: Period | null): Period | null {
  if (!dates) return whole;
  const first = dates.first > whole.first ? dates.first : whole.first;
  const last = dates.last < whole.last ? dates.last : whole.last;
  return first <= last ? { first, last } : null;
}

export function calendarYear(year: string): Period {
  return { first: `${year}-01-01`, last: `${year}-12-31` };
}

/** The year `dates` are exactly all of, or null. */
export function yearOf(dates: Period): string | null {
  const year = dates.first.slice(0, 4);
  const { first, last } = calendarYear(year);
  return dates.first === first && dates.last === last ? year : null;
}

/** Every year in the history, newest first. */
export function yearsIn({ first, last }: Period): string[] {
  const years: string[] = [];
  for (let y = Number(last.slice(0, 4)); y >= Number(first.slice(0, 4)); y--) {
    years.push(String(y));
  }
  return years;
}

/** Whether it's a real day, like "2025-02-28" but not "2025-02-30". */
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = Date.parse(`${text}T00:00Z`);
  return !isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
}
