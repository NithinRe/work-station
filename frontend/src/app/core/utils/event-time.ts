// D17's history-entry editor lets the owner correct when something actually
// happened. The form shows a local date + local time (what the owner reads and
// types); the API stores UTC ISO 8601 with a "Z" suffix (docs/api-contract.md).

/** Splits a stored UTC ISO timestamp into the local date/time an <input type="date">
 *  and <input type="time"> can show, in the browser's own timezone. */
export function utcIsoToLocalParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { date, time };
}

/** Combines a local date ("YYYY-MM-DD") and local time ("HH:mm") — read as the
 *  browser's own timezone, exactly what the two inputs show — into the UTC ISO
 *  8601 string with a "Z" suffix the API expects. Returns null for an incomplete
 *  or unparseable date, so the caller can leave event_at out of the request
 *  rather than send a bad value. */
export function localDateTimeToUtcIso(date: string, time: string): string | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!dateMatch) return null;
  const timeValue = time.trim() || '00:00';
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeValue);
  if (!timeMatch) return null;

  const [, year, month, day] = dateMatch;
  const [, hour, minute] = timeMatch;
  const local = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    0,
    0,
  );
  if (Number.isNaN(local.getTime())) return null;
  // Guard against JS's date rollover (e.g. "2026-02-30" silently becoming March 2)
  // masking a typo — reject anything that didn't round-trip to the same day.
  if (local.getFullYear() !== Number(year) || local.getMonth() !== Number(month) - 1 || local.getDate() !== Number(day)) {
    return null;
  }
  return local.toISOString();
}
