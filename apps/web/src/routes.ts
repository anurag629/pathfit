// From the ranker's results (packages/pathfit) to the map's props. The ranker's path runs from
// the builder through the skill they hold to the requirement, so the stations on a route are
// every skill on the path except the last one, which is the requirement itself.
import type { MatchResult, RequirementMatch } from "@pathfit/contracts";
import type { StripItem } from "./ds/parts.tsx";
import type { RouteProps } from "./ds/route.tsx";

export function routeOf(req: RequirementMatch, match: Pick<MatchResult, "nearMisses">): RouteProps {
  const skills = req.path.flatMap((step) =>
    "node" in step && step.node === "Skill" ? [step.name] : [],
  );
  const sentence =
    req.tier === "near_miss"
      ? (match.nearMisses.find((n) => n.missing.key === req.key)?.text ?? null)
      : null;
  return {
    requirement: { name: req.name, must: req.must, minLevel: req.minLevel, weight: req.weight },
    tier: req.tier,
    via: req.via ? { name: req.via.name } : null,
    steps: skills.slice(0, -1),
    claim: req.claim ? { level: req.claim.level, years: req.claim.years } : null,
    evidence: req.evidence.map((e) => ({
      id: e.id,
      kind: e.kind,
      title: e.title,
      from: e.from,
      to: e.to,
      src: e.src,
    })),
    sentence,
    note: req.note,
  };
}

/** Every requirement of a match as routes, must-haves first; evidence only under must-haves. */
export function routesOf(match: MatchResult): RouteProps[] {
  return [...match.requirements]
    .sort((a, b) => Number(b.must) - Number(a.must))
    .map((r) => {
      const route = routeOf(r, match);
      return r.must ? route : { ...route, evidence: [] };
    });
}

/** The must-haves as the match row's strip. */
export function stripOf(match: MatchResult): StripItem[] {
  return match.requirements
    .filter((r) => r.must)
    .map((r) => ({ name: r.name, tier: r.tier, via: r.via?.name ?? null }));
}

/** "1st", "2nd", "102nd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix =
    tens >= 11 && tens <= 13
      ? "th"
      : (({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th");
  return `${n}${suffix}`;
}
