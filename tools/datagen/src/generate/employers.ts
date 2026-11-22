// P12.T05: the real places in a fictional career (D-056). A builder's school is a real university
// in their country (Hipo's list, MIT), and one earlier role may be at a real large company from the
// CC0 job dataset's company list. Both are named only as places; nothing about anyone real is
// attached to them, and a real company never posts a job (it carries `real: true`, and the server
// refuses it as a hiring subject).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SOURCES } from "../paths.ts";
import type { Employer } from "./posts.ts";
import type { Rng } from "./random.ts";

/** "Technische Universität München" to "technische-universitat-munchen". */
export function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// ---------- universities ----------

/** Schools a software engineer is unlikely to come from. */
const NOT_A_FIT =
  /\b(arts?|music|musik|theater|theatre|film|fernsehen|seminary|bible|divinity|christian|catholic|katholische?|nursing|dental|police|military|bundeswehr|beauty|culinary|fashion|teachers?|dance|drama|sports?)\b|theolog|philosoph|medic|pharmac|veterin|agricultur|pedagog|conservator/i;

export interface Universities {
  byCountry: Record<string, string[]>;
}

export function loadUniversities(path = join(SOURCES, "universities.json")): Universities {
  return JSON.parse(readFileSync(path, "utf8")) as Universities;
}

export function schoolId(country: string, name: string): string {
  return `s-${country.toLowerCase()}-${slug(name)}`;
}

/** A real university in the country, more often one in the builder's own city. */
export function pickSchool(
  rng: Rng,
  universities: Universities,
  country: string,
  city: string,
): string | null {
  const names = (universities.byCountry[country] ?? []).filter((n) => !NOT_A_FIT.test(n));
  if (names.length === 0) return null;
  const local = slug(city);
  return rng.weighted(names, (n) => (slug(n).includes(local) ? 12 : 1));
}

// ---------- real past employers ----------

/**
 * A company's sector in the dataset to one of our industries, first match wins. Sectors with no
 * close match (insurance, mining, chemicals and so on) are left out, so a real company only ever
 * replaces a fictional one in the same industry, and a builder's domain experience is unchanged.
 */
const SECTOR_INDUSTRY: [RegExp, string][] = [
  [/security/i, "Security"],
  [/health|pharma|medical|biotech/i, "Healthtech"],
  [/streaming|media|entertainment|publishing/i, "Media"],
  [/gaming|gambling/i, "Gaming"],
  [/education/i, "Education"],
  [
    /payments|financial technology|bank|financial services|^financials$|remittance|asset management|investment/i,
    "Fintech",
  ],
  [/e-commerce|online marketplace|^retail|wholesale & retail/i, "E-commerce"],
  [/airline|airport|aviation|travel|cruise|hotel|hospitality/i, "Travel"],
  [/ridesharing|rental cars|^automotive$|^automotive\//i, "Mobility"],
  [/logistic|shipping|postal|^transportation$|rail/i, "Logistics"],
  [/renewable|utilities|^energy|natural gas/i, "Energy"],
  [/advertising|marketing|data and analytics|online job search/i, "Marketing tech"],
  [
    /software|internet|search|information technology|it services|it consulting|^technology$/i,
    "Developer tools",
  ],
];

export function industryForSector(sector: string): string | null {
  for (const [re, industry] of SECTOR_INDUSTRY) if (re.test(sector)) return industry;
  return null;
}

export interface RealEmployer {
  id: string;
  name: string;
  sector: string;
  industry: string;
}

/** The dataset's companies that map to one of our industries, grouped by that industry. */
export function realEmployers(
  employers: Employer[],
  taken: Set<string>,
): Map<string, RealEmployer[]> {
  const out = new Map<string, RealEmployer[]>();
  for (const e of employers) {
    const industry = industryForSector(e.sector);
    if (!industry || taken.has(e.name)) continue;
    const list = out.get(industry) ?? [];
    list.push({ id: `c-e-${slug(e.name)}`, name: e.name, sector: e.sector, industry });
    out.set(industry, list);
  }
  return out;
}

export function employerSummary(e: RealEmployer): string {
  return `${e.name} is a large company in ${e.sector.toLowerCase().replace(/\s*\/\s*/g, " and ")}.`;
}
