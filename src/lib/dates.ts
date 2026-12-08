import { addDays, format } from "date-fns";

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
