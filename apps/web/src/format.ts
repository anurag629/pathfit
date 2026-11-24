// Plain words for briefs and matches, in the design system's voice: numbers carry their unit,
// places read "Lisbon, PT", and nothing is invented where the data has nothing.
import type { MatchResult, PublicBrief } from "@pathfit/contracts";

const REMOTE: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "Onsite" };

/** "Remote · at least 4 h overlap with Berlin, 9 to 17 · 5 to 9 years · 85,000 to 105,000 a year · full-time" */
export function briefFacts(brief: PublicBrief): string {
  const parts: string[] = [REMOTE[brief.remote] ?? brief.remote];
  if (brief.location && brief.remote !== "remote") {
    parts.push(`in ${brief.location.city}, ${brief.location.country}`);
  }
  if (brief.timezone) {
    const where = brief.location?.city ?? brief.timezone.tz;
    const [from, to] = brief.timezone.window;
    parts.push(
      `at least ${brief.timezone.minOverlapHours} h overlap with ${where}, ${from} to ${to}`,
    );
  }
  if (brief.experience) {
    const { min, max } = brief.experience;
    parts.push(max !== undefined ? `${min} to ${max} years` : `${min}+ years`);
  }
  if (brief.rate) {
    const { min, max, unit, currency } = brief.rate;
    const n = (v: number) => v.toLocaleString("en-US");
    const per = unit === "hour" ? "an hour" : "a year";
    parts.push(
      `${min !== undefined ? `${n(min)} to ` : "up to "}${n(max)} ${currency ?? "USD"} ${per}`,
    );
  }
  if (brief.engagement) parts.push(brief.engagement);
  return parts.join(" · ");
}

/** The eyebrow over a brief's title: who posted it and how it's worked. */
export function briefEyebrow(brief: PublicBrief): string {
  const where =
    brief.timezone && brief.location
      ? `${brief.timezone.minOverlapHours} h overlap with ${brief.location.city}`
      : brief.location
        ? `${brief.location.city}, ${brief.location.country}`
        : null;
  return [brief.company ?? "Your brief", REMOTE[brief.remote]?.toLowerCase(), where]
    .filter(Boolean)
    .join(" · ");
}

/** The ranker's weights (packages/pathfit/src/match/score.ts), for the score breakdown. */
export const PARTS = [
  { key: "skills", label: "Skills", weight: 60 },
  { key: "experience", label: "Years", weight: 15 },
  { key: "place", label: "Place", weight: 15 },
  { key: "domain", label: "Domain", weight: 5 },
  { key: "logistics", label: "Terms", weight: 5 },
] as const;

/** One part's points, to a tenth: 0.993 of 60 is 59.6. */
export function points(fraction: number, weight: number): string {
  const p = Math.round(fraction * weight * 10) / 10;
  return Number.isInteger(p) ? String(p) : p.toFixed(1);
}

/** "Amsterdam, NL · 578 km from Berlin · 8 h overlap with the role's working hours · 8.5 y, senior · available in 3 months" */
export function placeLine(match: MatchResult, brief: PublicBrief): string {
  const b = match.builder;
  const parts = [`${b.city}, ${b.country}`];
  if (match.place.distanceKm !== null && brief.location) {
    parts.push(
      `${Math.round(match.place.distanceKm).toLocaleString("en-US")} km from ${brief.location.city}`,
    );
  }
  if (match.place.overlapHours !== null) {
    parts.push(`${match.place.overlapHours} h overlap with the role's working hours`);
  }
  parts.push(`${b.years} y, ${b.seniority}`);
  if (b.availability) {
    parts.push(b.availability === "now" ? "available now" : `available in ${b.availability}`);
  }
  return parts.join(" · ");
}
