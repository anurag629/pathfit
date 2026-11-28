// P12.T09: how a job post reads on the Jobs pages and the hiring start: pay, when it was posted,
// where and how it's worked, and how a builder's skills reach each must-have.
import type { RequirementMatch, Tier } from "@pathfit/contracts";

export interface Budget {
  min: number | null;
  max: number | null;
  unit: string | null;
  currency: string | null;
}

/**
 * "85,000" to "85k", "2,400,000" to "2.4M" and "1,200,000,000" (VND) to "1.2B" for salaries; hourly rates stay whole below
 * 10,000, so "60" reads as 60 but "590,000" (VND, I-08) reads as "590k".
 */
export function amount(n: number, unit: string | null): string {
  const short = (x: number) => x.toFixed(1).replace(/\.0$/, "");
  if (n >= 1_000_000_000) return `${short(n / 1_000_000_000)}B`;
  if (n >= 1_000_000) return `${short(n / 1_000_000)}M`;
  if (unit === "hour" && n < 10_000) return String(Math.round(n));
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n));
}

/** "85k to 105k EUR a year", "60 to 75 USD an hour", or null without a budget. */
export function payLine(b: Budget): string | null {
  if (b.max === null && b.min === null) return null;
  const currency = b.currency ?? "USD";
  const per = b.unit === "hour" ? "an hour" : "a year";
  if (b.min !== null && b.max !== null && b.min !== b.max) {
    return `${amount(b.min, b.unit)} to ${amount(b.max, b.unit)} ${currency} ${per}`;
  }
  return `${amount((b.max ?? b.min) as number, b.unit)} ${currency} ${per}`;
}

/** Whole days from a YYYY-MM-DD date to today, in UTC. */
export function daysSince(date: string, today: Date = new Date()): number {
  const then = Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.max(0, Math.round((now - then) / 86_400_000));
}

/** "Posted today", "Posted 6 days ago", or the date once it's over two months old. */
export function postedLine(date: string | null, today: Date = new Date()): string | null {
  if (!date) return null;
  const days = daysSince(date, today);
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  if (days <= 60) return `Posted ${days} days ago`;
  const when = new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `Posted ${when}`;
}

export function whereWord(remote: string | null): string | null {
  if (remote === "onsite") return "on site";
  return remote;
}

/** "Wendcrest Learning · New York City, US · remote · senior · full-time" */
export function jobMeta(job: {
  company: string;
  city: string | null;
  country: string | null;
  remote: string | null;
  seniority: string | null;
  engagement: string | null;
}): string {
  const place = job.city ? `${job.city}${job.country ? `, ${job.country}` : ""}` : null;
  return [job.company, place, whereWord(job.remote), job.seniority, job.engagement]
    .filter((x): x is string => Boolean(x))
    .join(" · ");
}

const TIER_COLOR: Record<Tier, string> = {
  direct: "var(--line-direct)",
  alias: "var(--line-direct)",
  implies: "var(--line-implies)",
  near_miss: "var(--line-near)",
  missing: "var(--line-missing)",
};

/** How a builder reaches one requirement, in a few words, with its line colour. */
export function reachOf(req: Pick<RequirementMatch, "tier" | "via">): {
  how: string;
  color: string;
} {
  const color = TIER_COLOR[req.tier];
  switch (req.tier) {
    case "direct":
    case "alias":
      return { how: "direct", color };
    case "implies":
      return { how: req.via ? `through ${req.via.name}` : "implied", color };
    case "near_miss":
      return { how: req.via ? `near miss, has ${req.via.name}` : "near miss", color };
    default:
      return { how: "no route", color };
  }
}

/** "1 post on Pathfit", "3 posts on Pathfit". */
export function postsLine(n: number): string {
  return `${n} ${n === 1 ? "post" : "posts"} on Pathfit`;
}
