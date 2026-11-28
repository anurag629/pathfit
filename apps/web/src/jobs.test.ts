// I-08: posts pay in their own currency, so amounts run from 46 CAD an hour to 60M KRW a year.
import { describe, expect, test } from "vitest";
import { amount, payLine } from "./jobs.ts";

describe("pay as a post states it", () => {
  test("salaries read in thousands or millions", () => {
    expect(payLine({ min: 85000, max: 105000, unit: "year", currency: "EUR" })).toBe(
      "85k to 105k EUR a year",
    );
    expect(payLine({ min: 2_400_000, max: 3_000_000, unit: "year", currency: "INR" })).toBe(
      "2.4M to 3M INR a year",
    );
    expect(amount(60_000_000, "year")).toBe("60M");
    expect(payLine({ min: 1_200_000_000, max: 1_500_000_000, unit: "year", currency: "VND" })).toBe(
      "1.2B to 1.5B VND a year",
    );
  });

  test("hourly rates stay whole until they run to five figures", () => {
    expect(payLine({ min: 46, max: 58, unit: "hour", currency: "CAD" })).toBe(
      "46 to 58 CAD an hour",
    );
    expect(payLine({ min: 590_000, max: 750_000, unit: "hour", currency: "VND" })).toBe(
      "590k to 750k VND an hour",
    );
    expect(payLine({ min: null, max: 4700, unit: "hour", currency: "JPY" })).toBe(
      "4700 JPY an hour",
    );
  });

  test("no budget, no line; no currency reads as USD", () => {
    expect(payLine({ min: null, max: null, unit: null, currency: null })).toBeNull();
    expect(payLine({ min: 90000, max: 90000, unit: "year", currency: null })).toBe(
      "90k USD a year",
    );
  });
});
