import { addDays, format, parseISO, subYears } from "date-fns";

/**
 * The local calendar day `days` after today as "YYYY-MM-DD" — the format of
 * `<input type="date">` and of the API's date fields.
 *
 * Call it when the value is needed, never at module scope: a module constant
 * is evaluated once per server process and once per page load, so a tab (or
 * the server) that lives past midnight keeps handing out yesterday's date.
 */
export function isoDateFromToday(days = 0, now: Date = new Date()): string {
  return format(addDays(now, days), "yyyy-MM-dd");
}

/**
 * The dashboard's date ranges as local calendar days. Not toISOString(): that is
 * the UTC day, which in Germany is still yesterday until 01:00 (02:00 in summer)
 * — today's payments were missing, and on 1 January "this year" ended before it
 * began, which the API answers with a 400.
 */
export function statsRange(
  range: string,
  now: Date = new Date()
): { from?: string; to?: string } {
  const to = isoDateFromToday(0, now);
  switch (range) {
    case "30d":
      return { from: isoDateFromToday(-30, now), to };
    case "ytd":
      return { from: `${to.slice(0, 4)}-01-01`, to };
    case "12m":
      return { from: isoDateFromToday(0, subYears(now, 1)), to };
    default:
      return {};
  }
}

/** Whether an API value is a calendar day ("2026-12-08") rather than a timestamp. */
export function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * An API date for display. `new Date("2026-12-08")` is UTC midnight, so west of
 * UTC it prints as the day before; a calendar day has to be read as a local one.
 */
export function parseApiDate(value: Date | string): Date {
  return typeof value === "string" && isDateOnly(value)
    ? parseISO(value)
    : new Date(value);
}
