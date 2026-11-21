// P12.T04: real universities by country, from Hipo's university-domains-list (MIT). The generator
// gives each builder a school in their own country, preferring one in their city, so education
// reads like a real profile instead of "University of <city>". Only the name and the country code
// are kept.

export interface UniversitiesFile {
  source: string;
  /** Country code to university names, sorted. */
  byCountry: Record<string, string[]>;
}

interface HipoEntry {
  name?: unknown;
  alpha_two_code?: unknown;
}

export function deriveUniversities(
  raw: string,
  countries: Set<string>,
  allows: (name: string) => boolean = () => true,
): UniversitiesFile {
  const entries = JSON.parse(raw) as HipoEntry[];
  const byCountry: Record<string, Set<string>> = {};
  for (const e of entries) {
    if (typeof e.name !== "string" || typeof e.alpha_two_code !== "string") continue;
    const cc = e.alpha_two_code.toUpperCase();
    const name = e.name.replace(/\s+/g, " ").trim();
    if (!countries.has(cc) || name.length < 4 || !allows(name)) continue;
    byCountry[cc] ??= new Set();
    byCountry[cc].add(name);
  }
  return {
    source:
      "university-domains-list by Hipo (github.com/Hipo/university-domains-list), MIT License. Reduced to name and country.",
    byCountry: Object.fromEntries(
      Object.keys(byCountry)
        .sort()
        .map((cc) => [cc, [...(byCountry[cc] as Set<string>)].sort((a, b) => a.localeCompare(b))]),
    ),
  };
}
