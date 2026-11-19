// P07.T05: time zone overlap. A working window is [start, end] in local hours of its own zone.
// Offsets are taken in the middle of the data's as-of month, not today, so a search gives the
// same answer every time it runs on the same store (D-038).

export type Window = readonly [number, number];

/** The working day assumed for a builder: nobody's hours are stored yet. */
export const WORKDAY: Window = [9, 17];

const offsets = new Map<string, number>();

/** Hours from UTC in an IANA time zone at noon UTC on the 15th of `asOf` ("2026-11"). */
export function utcOffset(tz: string, asOf: string): number {
  const cacheKey = `${tz}|${asOf}`;
  const cached = offsets.get(cacheKey);
  if (cached !== undefined) return cached;
  const at = new Date(`${asOf}-15T12:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
  );
  const hours = (local - at.getTime()) / 3_600_000;
  offsets.set(cacheKey, hours);
  return hours;
}

/** True for a time zone name Intl knows ("Europe/Berlin"). */
export function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Hours two working windows overlap on a typical day. In UTC a window can cross midnight
 * (San Francisco's 9 to 5 is 17:00 to 01:00), so the second window is also tried a day earlier
 * and a day later.
 */
export function overlapHours(
  a: string,
  b: string,
  asOf: string,
  aWindow: Window = WORKDAY,
  bWindow: Window = aWindow,
): number {
  const oa = utcOffset(a, asOf);
  const ob = utcOffset(b, asOf);
  const [a0, a1] = [aWindow[0] - oa, aWindow[1] - oa];
  let best = 0;
  for (const shift of [-24, 0, 24]) {
    const [b0, b1] = [bWindow[0] - ob + shift, bWindow[1] - ob + shift];
    best = Math.max(best, Math.min(a1, b1) - Math.max(a0, b0));
  }
  return best;
}
