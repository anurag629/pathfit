// P12.T07: a pasted job description read without a model. It finds the skills (through the same
// matcher the data import uses), which of them sit under "requirements" or "nice to have", the
// years, the level, remote or office, the city, the engagement and the pay. The result carries a
// draft brief that the brief form fills in and the hiring lane's model starts from. Nothing here
// guesses beyond what the text says: a field the text doesn't state stays null.
import type { Store } from "@pathfit/relate-kit";
import { num } from "@pathfit/relate-kit";
import type { BriefInput, Engagement, Remote, Seniority } from "./brief.ts";
import { type Mention, SkillMatcher } from "./mentions.ts";
import { Q, str, strings } from "./queries.ts";

export type SkillSection = "required" | "nice" | "unknown";

export interface ParsedSkill extends Mention {
  section: SkillSection;
}

export interface CityRef {
  id: number;
  name: string;
  country: string;
  population: number;
  hub: number;
}

export interface ParsedJob {
  title: string | null;
  skills: ParsedSkill[];
  seniority: Seniority | null;
  experience: { min?: number; max?: number } | null;
  remote: Remote | null;
  engagement: Engagement | null;
  city: { id: number; name: string; country: string } | null;
  pay: { min?: number; max: number; unit: "hour" | "year"; currency: string | null } | null;
  /** A starting brief: required skills become must-haves (at most three), the rest weigh less. */
  brief: BriefInput;
}

const MAX_MUSTS = 3;
const MAX_REQUIREMENTS = 15;
const ROLE_WORD =
  /\b(engineer|developer|scientist|architect|administrator|designer|analyst|programmer|sre|devops|lead)\b/i;

// Headings and phrases that say what the next skills are.
const NICE =
  /nice[- ]to[- ]have|bonus|preferred|is a plus|are a plus|good to have|desirable|extra credit/i;
const REQUIRED =
  /requirements?|required|must[- ]have|what you('ll)? (need|bring)|you have|qualifications|skills|experience with/i;
const OTHER_HEADING =
  /^(about|responsibilities|what you('ll)? do|the role|benefits|perks|why|who we are)/i;

// City names that are also ordinary English words.
const CITY_WORDS = new Set(["Mobile", "Reading", "Nice", "Split", "Bath", "Of", "Male", "Most"]);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function sectionsByLine(lines: string[]): SkillSection[] {
  let current: SkillSection = "unknown";
  return lines.map((line) => {
    const t = line.trim();
    const heading = t.length > 0 && t.length <= 60 && !/[.!?]$/.test(t);
    if (heading && NICE.test(t)) current = "nice";
    else if (heading && OTHER_HEADING.test(t)) current = "unknown";
    else if (heading && REQUIRED.test(t)) current = "required";
    // A line that says "is a plus" is nice to have whatever section it sits in.
    if (NICE.test(t)) return "nice";
    return current;
  });
}

export function titleOf(text: string): string | null {
  const first = text
    .split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  if (first) {
    const cleaned = first
      .replace(/^(job title|title|role|position)\s*:\s*/i, "")
      .replace(/[#*]/g, "")
      .trim();
    const role = ROLE_WORD.exec(cleaned);
    if (role && cleaned.length <= 80 && !/[.!?]$/.test(cleaned)) {
      // "Staff Platform Engineer at a fintech in Amsterdam": the title ends where the company starts.
      const end = role.index + role[0].length;
      const cut = /\s+(?:at|@|\||–)\s+/i.exec(cleaned.slice(end));
      return cut ? cleaned.slice(0, end + cut.index).trim() : cleaned;
    }
  }
  const hiring = text.match(
    /(?:hiring|looking for|seeking)\s+an?\s+([A-Z][\w+#./ -]{3,60}?(?:engineer|developer|scientist|architect|administrator|lead))\b/i,
  );
  return hiring?.[1]?.trim() ?? null;
}

export function seniorityOf(text: string): Seniority | null {
  if (/\bprincipal\b/i.test(text)) return "principal";
  if (/\bstaff\b/i.test(text)) return "staff";
  if (/\b(senior|sr\.?|lead)\b/i.test(text)) return "senior";
  if (/\b(junior|jr\.?|graduate|entry[- ]level|intern(ship)?)\b/i.test(text)) return "junior";
  if (/\b(mid[- ]level|intermediate)\b/i.test(text)) return "mid";
  return null;
}

export function experienceOf(text: string): { min?: number; max?: number } | null {
  const range = text.match(/(\d{1,2})\s*\+?\s*(?:-|–|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i);
  if (range) {
    const [min, max] = [Number(range[1]), Number(range[2])];
    if (min <= max) return { min, max };
  }
  const atLeast = text.match(
    /(?:(\d{1,2})\s*\+\s*(?:years?|yrs?))|(?:at least|minimum of|min\.?)\s*(\d{1,2})\s*(?:years?|yrs?)/i,
  );
  if (atLeast) return { min: Number(atLeast[1] ?? atLeast[2]) };
  const plain = text.match(
    /(\d{1,2})\s*(?:years?|yrs?)\s*(?:of\s+)?(?:professional\s+|relevant\s+|hands-on\s+)?experience/i,
  );
  return plain ? { min: Number(plain[1]) } : null;
}

export function remoteOf(text: string): Remote | null {
  if (/\bhybrid\b/i.test(text)) return "hybrid";
  if (/\b(on[- ]?site|in[- ]office|in the office|office[- ]based)\b/i.test(text)) return "onsite";
  if (/\bremote\b/i.test(text)) return "remote";
  return null;
}

export function engagementOf(text: string): Engagement | null {
  if (/\bfull[- ]time\b/i.test(text)) return "full-time";
  if (/\bpart[- ]time\b/i.test(text)) return "part-time";
  if (/\b(contract|contractor|freelance)\b/i.test(text)) return "contract";
  return null;
}

const CURRENCY: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP", "₹": "INR" };
const AMOUNT = String.raw`(\d{1,3}(?:[,.]\d{3})+|\d+(?:\.\d+)?)\s?([kK])?`;
const PAY = new RegExp(
  String.raw`([$€£₹])?\s?${AMOUNT}\s*(?:-|–|to)\s*([$€£₹])?\s?${AMOUNT}\s*(USD|EUR|GBP|INR|CHF|PLN|CAD|AUD)?(?!\s*(?:years?|yrs?))`,
  "g",
);

// One figure, as in "Up to 130,000 EUR a year" or "Compensation: €95k". It counts as pay only
// with a currency or a "k", and then only with a pay word before it or a period after it, unless
// it has both ("€95k"). So "a $20M round", "10k users" and "5 years" are left alone.
const ONE_PAY = new RegExp(
  String.raw`([$€£₹])?\s?${AMOUNT}\s*(USD|EUR|GBP|INR|CHF|PLN|CAD|AUD)?(?![\d,.]|\s*(?:years?|yrs?|m\b|mn\b|million|bn\b|billion|%))`,
  "g",
);
const PAY_WORD =
  /\b(salary|pay|compensation|comp|up to|budget|rate|base|ote|package)\b[^.\n]{0,24}$/i;
const PAY_PERIOD =
  /^\s*(?:\/\s*(?:year|yr|annum|hour|hr|h)\b|(?:a|an|per)\s+(?:year|annum|hour)\b|annually|yearly|hourly|p\.?\s?a\.?(?!\w)|gross)/i;

function amount(digits: string, k: string | undefined): number {
  const n = Number(digits.replace(/[,.](?=\d{3}\b)/g, ""));
  return k ? n * 1000 : n;
}

export function payOf(text: string): ParsedJob["pay"] {
  for (const m of text.matchAll(PAY)) {
    const [, sym1, a, k1, sym2, b, k2, code] = m;
    const currency = code ?? CURRENCY[sym1 ?? sym2 ?? ""] ?? null;
    // A bare range like "3-5" is years or a count, not pay.
    if (!currency && !k1 && !k2) continue;
    const min = amount(a as string, k1 ?? k2);
    const max = amount(b as string, k2 ?? k1);
    if (!(max > 0) || min > max) continue;
    const after = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 24);
    const unit = /hour|hr\b|\/h\b/i.test(after) || max < 1000 ? "hour" : "year";
    return { min, max, unit, currency };
  }
  for (const m of text.matchAll(ONE_PAY)) {
    const [, sym, digits, k, code] = m;
    const currency = code ?? CURRENCY[sym ?? ""] ?? null;
    if (!currency && !k) continue;
    const start = m.index ?? 0;
    const before = text.slice(Math.max(0, start - 40), start);
    const after = text.slice(start + m[0].length, start + m[0].length + 24);
    // "€95k" reads as pay on its own; "10k users" and "$400" need a pay word or a period.
    if (!(k && currency) && !PAY_WORD.test(before) && !PAY_PERIOD.test(after)) continue;
    const max = amount(digits as string, k);
    if (!(max > 0)) continue;
    const unit = /hour|hr\b|\/h\b/i.test(after) || max < 1000 ? "hour" : "year";
    return { max, unit, currency };
  }
  return null;
}

export function cityOf(text: string, cities: CityRef[]): ParsedJob["city"] {
  let best: { city: CityRef; index: number } | null = null;
  for (const city of cities) {
    if (CITY_WORDS.has(city.name)) continue;
    const m = new RegExp(`(?<![\\p{L}])${escapeRe(city.name)}(?![\\p{L}])`, "u").exec(text);
    if (!m) continue;
    const better =
      !best ||
      m.index < best.index ||
      (m.index === best.index &&
        (city.hub - best.city.hub || city.population - best.city.population) > 0);
    if (better) best = { city, index: m.index };
  }
  return best ? { id: best.city.id, name: best.city.name, country: best.city.country } : null;
}

export function parseJobDescription(
  text: string,
  matcher: SkillMatcher,
  cities: CityRef[],
): ParsedJob {
  const lines = text.split("\n");
  const sections = sectionsByLine(lines);
  const lineStarts: number[] = [];
  let at = 0;
  for (const line of lines) {
    lineStarts.push(at);
    at += line.length + 1;
  }
  const lineOf = (index: number) => {
    let i = 0;
    while (i + 1 < lineStarts.length && (lineStarts[i + 1] as number) <= index) i++;
    return i;
  };
  // A skill's section is the strongest place it's mentioned: required, then plain, then nice.
  const rank: Record<SkillSection, number> = { required: 2, unknown: 1, nice: 0 };
  const strongest = new Map<string, SkillSection>();
  for (const m of matcher.all(text)) {
    const section = sections[lineOf(m.index)] ?? "unknown";
    const prior = strongest.get(m.key);
    if (!prior || rank[section] > rank[prior]) strongest.set(m.key, section);
  }
  const skills: ParsedSkill[] = matcher
    .find(text)
    .map((m) => ({ ...m, section: strongest.get(m.key) ?? "unknown" }));

  const title = titleOf(text);
  const seniority = (title && seniorityOf(title)) || seniorityOf(text);
  const experience = experienceOf(text);
  const remote = remoteOf(text);
  const engagement = engagementOf(text);
  const city = cityOf(text, cities);
  const pay = payOf(text);

  // Required skills become must-haves; with no requirements section, the first two mentioned do.
  const hasRequired = skills.some((s) => s.section === "required");
  let musts = 0;
  const requirements = skills.slice(0, MAX_REQUIREMENTS).map((s, i) => {
    const required = hasRequired ? s.section === "required" : s.section !== "nice" && i < 2;
    const must = required && musts < MAX_MUSTS;
    if (must) musts++;
    return {
      skill: s.name,
      must,
      weight: must ? 3 : s.section === "nice" ? 1 : 2,
      minLevel: must ? 2 : 1,
    };
  });

  const brief: BriefInput = {
    ...(title ? { title } : {}),
    summary: text.trim().slice(0, 4000),
    requirements,
    ...(seniority ? { seniority: [seniority] } : {}),
    ...(experience ? { experience } : {}),
    ...(remote ? { remote } : {}),
    ...(city ? { location: { city: `${city.name}, ${city.country}` } } : {}),
    ...(engagement ? { engagement } : {}),
    ...(pay
      ? {
          rate: {
            ...(pay.min !== undefined ? { min: pay.min } : {}),
            max: pay.max,
            unit: pay.unit,
            ...(pay.currency ? { currency: pay.currency } : {}),
          },
        }
      : {}),
  };
  return { title, skills, seniority, experience, remote, engagement, city, pay, brief };
}

/** A parser over this store's skills and cities, loaded once. */
export async function loadJobParser(store: Store): Promise<(text: string) => ParsedJob> {
  const vocab = (await store.run(Q.skill_vocab, {})).rows.map((row) => ({
    key: str(row.key),
    name: str(row.name),
    names: strings(row.names),
  }));
  const cities = (await store.run(Q.parse_cities, {})).rows.map((row) => ({
    id: num(row.id),
    name: str(row.name),
    country: str(row.country),
    population: num(row.population),
    hub: num(row.hub),
  }));
  const matcher = new SkillMatcher(vocab);
  return (text: string) => parseJobDescription(text, matcher, cities);
}
