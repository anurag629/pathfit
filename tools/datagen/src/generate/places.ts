// Real cities and countries from the derived GeoNames subset (data/sources/cities.json).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SOURCES } from "../paths.ts";
import type { Rng } from "./random.ts";

export interface City {
  id: number;
  name: string;
  country: string;
  lat: number;
  lon: number;
  tz: string;
  population: number;
  hub?: number;
}

export interface Country {
  name: string;
  currency: string;
  languages: string[];
}

export interface Places {
  cities: City[];
  hubs: City[];
  countries: Record<string, Country>;
  byId: Map<number, City>;
  /** The broad region, from the time zone ("Europe", "America", "Asia", ...). */
  region(city: City): string;
  pickHub(rng: Rng): City;
}

export function loadPlaces(): Places {
  const raw = JSON.parse(readFileSync(join(SOURCES, "cities.json"), "utf8")) as {
    countries: Record<string, Country>;
    cities: City[];
  };
  const hubs = raw.cities.filter((c) => c.hub);
  return {
    cities: raw.cities,
    hubs,
    countries: raw.countries,
    byId: new Map(raw.cities.map((c) => [c.id, c])),
    region: (city) => city.tz.split("/")[0] ?? "Etc",
    pickHub: (rng) => rng.weighted(hubs, (c) => c.hub ?? 0),
  };
}

/** faker locale for a country, Latin-script only so names stay searchable; English otherwise. */
const LOCALES: Record<string, string> = {
  PT: "pt_PT",
  BR: "pt_BR",
  DE: "de",
  AT: "de_AT",
  CH: "de_CH",
  FR: "fr",
  ES: "es",
  MX: "es_MX",
  AR: "es",
  CO: "es",
  CL: "es",
  UY: "es",
  IT: "it",
  NL: "nl",
  PL: "pl",
  RO: "ro",
  CZ: "cs_CZ",
  SE: "sv",
  DK: "da",
  FI: "fi",
  NO: "nb_NO",
  HU: "hu",
  TR: "tr",
  RS: "sr_RS_latin",
  ID: "id_ID",
  VN: "vi",
  NG: "en_NG",
  ZA: "en_ZA",
  IE: "en_IE",
  GB: "en_GB",
  US: "en_US",
  CA: "en_CA",
  AU: "en_AU",
  NZ: "en_AU",
  IN: "en_IN",
  KE: "en",
  SG: "en",
};

export function localeFor(country: string): string {
  return LOCALES[country] ?? "en";
}

/** Rough cost-of-hire factor by region, for rates and budgets (USD). */
export function rateFactor(region: string, country: string): number {
  if (["US", "CH", "NO", "DK"].includes(country)) return 1;
  if (["GB", "IE", "DE", "NL", "SE", "AU", "CA", "IL", "SG", "FI", "AT"].includes(country))
    return 0.8;
  if (region === "Europe") return 0.6;
  if (region === "America") return 0.5;
  return 0.45;
}
