// P07.T05: overlap of working days across time zones, at the data's as-of month.
import { describe, expect, test } from "vitest";
import { isTimeZone, overlapHours, utcOffset } from "./time.ts";

describe("time zones", () => {
  test("offsets are taken in the as-of month", () => {
    expect(utcOffset("Europe/Berlin", "2026-11")).toBe(1);
    expect(utcOffset("Europe/Berlin", "2026-07")).toBe(2);
    expect(utcOffset("Asia/Kolkata", "2026-11")).toBe(5.5);
    expect(utcOffset("America/Los_Angeles", "2026-11")).toBe(-8);
  });

  test("overlap of two 9 to 5 days", () => {
    expect(overlapHours("Europe/Berlin", "Europe/Berlin", "2026-11")).toBe(8);
    expect(overlapHours("Europe/Lisbon", "Europe/Berlin", "2026-11")).toBe(7);
    expect(overlapHours("America/New_York", "Europe/Lisbon", "2026-11")).toBe(3);
    expect(overlapHours("America/Los_Angeles", "Europe/Berlin", "2026-11")).toBe(0);
    expect(overlapHours("Asia/Kolkata", "America/New_York", "2026-11")).toBe(0);
  });

  test("windows that cross midnight in UTC still overlap", () => {
    // 9 to 5 in San Francisco is 17:00 to 01:00 UTC; in Tokyo it's 00:00 to 08:00 UTC.
    expect(overlapHours("America/Los_Angeles", "Asia/Tokyo", "2026-11")).toBe(1);
    expect(overlapHours("Asia/Tokyo", "America/Los_Angeles", "2026-11")).toBe(1);
  });

  test("a job's own window", () => {
    expect(overlapHours("Europe/Lisbon", "America/New_York", "2026-11", [9, 17], [8, 16])).toBe(4);
  });

  test("time zone names", () => {
    expect(isTimeZone("Europe/Berlin")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
  });
});
