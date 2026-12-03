/** French pilot calendar for a service contract, Europe/Paris.
 * L221-19: exclude conclusion day; extend a weekend/holiday/non-working last
 * day; start deferred service only after the last hour of the resulting day.
 * Live consumers require operator validation of the territory and additional
 * non-working dates. This is not a general international-law calculator.
 */
const DAY = 86_400_000;
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
type CivilTime = { year: number; month: number; day: number; hour: number; minute: number; second: number; millisecond: number };

function parisParts(instant: Date): CivilTime {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(instant);
  const value = (kind: string) => Number(parts.find(part => part.type === kind)!.value);
  return { year: value("year"), month: value("month"), day: value("day"), hour: value("hour"), minute: value("minute"), second: value("second"), millisecond: instant.getUTCMilliseconds() };
}
const civilStamp = (p: CivilTime) => Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond);

function parisInstant(civil: CivilTime): string {
  const target = civilStamp(civil);
  // Sample both sides of a possible DST transition. For an ambiguous repeated
  // hour choose the later instant; for a nonexistent hour advance over the gap.
  const offsets = new Set([-2, 0, 2].map(days => {
    const instant = new Date(target + days * DAY);
    return civilStamp(parisParts(instant)) - instant.getTime();
  }));
  const candidates = [...offsets].map(offset => target - offset);
  const exact = candidates.filter(stamp => civilStamp(parisParts(new Date(stamp))) === target);
  const stamp = exact.length ? Math.max(...exact) : Math.min(...candidates.filter(stamp => civilStamp(parisParts(new Date(stamp))) > target));
  if (!Number.isFinite(stamp)) throw new Error("Unable to resolve Paris calendar time");
  return new Date(stamp).toISOString();
}

export function parisCalendarDate(value: string): string {
  const p = parisParts(new Date(value));
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function plusParisCalendarMonth(value: string): string {
  const p = parisParts(new Date(value));
  const first = new Date(Date.UTC(p.year, p.month, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return parisInstant({ ...p, year: first.getUTCFullYear(), month: first.getUTCMonth() + 1, day: Math.min(p.day, lastDay) });
}

function easterSunday(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = (h + l - 7 * m + 114) % 31 + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function frenchNationalHolidays(year: number): Set<string> {
  const easter = easterSunday(year).getTime();
  return new Set([
    ...["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"].map(day => `${year}-${day}`),
    ...[1, 39, 50].map(offset => dateKey(new Date(easter + offset * DAY))),
  ]);
}

function parisMidnight(date: Date): string {
  return parisInstant({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), hour: 0, minute: 0, second: 0, millisecond: 0 });
}

export function deferredConsumerDates(concludedAt: string, additionalNonWorkingDates: string[] = []) {
  const instant = new Date(concludedAt);
  if (!Number.isFinite(instant.getTime())) throw new Error("Invalid contract conclusion timestamp");
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const value = (kind: string) => Number(parts.find(part => part.type === kind)!.value);
  let deadline = new Date(Date.UTC(value("year"), value("month") - 1, value("day")) + 14 * DAY);
  const other = new Set(additionalNonWorkingDates);
  // The operator calendar is bounded. Refuse impossible schedules rather than
  // silently starting service while every date remains marked non-working.
  let skipped = 0;
  while ([0, 6].includes(deadline.getUTCDay()) || frenchNationalHolidays(deadline.getUTCFullYear()).has(dateKey(deadline)) || other.has(dateKey(deadline))) {
    if (++skipped > 370) throw new Error("Consumer calendar has no available working day");
    deadline = new Date(deadline.getTime() + DAY);
  }
  const startsAt = parisMidnight(new Date(deadline.getTime() + DAY));
  return { withdrawalDeadlineAt: new Date(Date.parse(startsAt) - 1).toISOString(), serviceStartsAt: startsAt };
}
