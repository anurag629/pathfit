import type { PublicBrief } from "@pathfit/contracts";
import { describe, expect, it } from "vitest";
import { briefFacts } from "./format.ts";

const brief = (rate: PublicBrief["rate"]): PublicBrief =>
  ({ requirements: [], domains: [], remote: "remote", dealBreakers: [], rate }) as PublicBrief;

describe("briefFacts", () => {
  it("names the budget's currency, USD when the brief has none (Q-030)", () => {
    expect(briefFacts(brief({ max: 130000, unit: "year", currency: "EUR" }))).toContain(
      "up to 130,000 EUR a year",
    );
    expect(briefFacts(brief({ min: 85000, max: 105000, unit: "year" }))).toContain(
      "85,000 to 105,000 USD a year",
    );
  });

  it("reads an hourly budget as an hour", () => {
    expect(briefFacts(brief({ max: 80, unit: "hour" }))).toContain("up to 80 USD an hour");
  });
});
