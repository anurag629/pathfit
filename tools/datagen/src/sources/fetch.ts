// P04.T02, T03: fetch the raw public datasets and derive the small files the generator reads.
//
//   node tools/datagen/src/sources/fetch.ts            check pins, derive
//   node tools/datagen/src/sources/fetch.ts --update   accept new upstream files and re-pin
//
// Raw files go to data/sources/raw/ (gitignored). Each one's SHA-256 is pinned in
// data/sources/sources.json, so a changed upstream file is noticed, not silently used. The
// derived files (cities.json, onet-tech.json) are committed: the build never needs the network.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAW, SOURCES } from "../paths.ts";

const update = process.argv.includes("--update");

const DOWNLOADS = {
  "onet-software-skills": {
    url: "https://www.onetcenter.org/dl_files/database/db_31_0_csv/software_skills.csv",
    file: "software_skills.csv",
    dataset: "O*NET 31.0 Database, Software Skills (CC BY 4.0)",
  },
  "geonames-cities15000": {
    url: "https://download.geonames.org/export/dump/cities15000.zip",
    file: "cities15000.zip",
    dataset: "GeoNames cities15000 (CC BY 4.0)",
  },
  "geonames-countryinfo": {
    url: "https://download.geonames.org/export/dump/countryInfo.txt",
    file: "countryInfo.txt",
    dataset: "GeoNames countryInfo (CC BY 4.0)",
  },
} as const;

type Pin = { url: string; dataset: string; sha256: string; bytes: number; retrieved: string };
const pinsPath = join(SOURCES, "sources.json");
const pins: { note: string; files: Record<string, Pin> } = JSON.parse(
  readFileSync(pinsPath, "utf8"),
);

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

async function fetchPinned(key: keyof typeof DOWNLOADS): Promise<Buffer> {
  const spec = DOWNLOADS[key];
  const target = join(RAW, spec.file);
  const pin = pins.files[key];
  if (existsSync(target) && pin && sha256(readFileSync(target)) === pin.sha256) {
    return readFileSync(target);
  }
  const response = await fetch(spec.url, { signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`${spec.url}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  const hash = sha256(data);
  if (pin && pin.sha256 !== hash && !update) {
    throw new Error(
      `${spec.url} changed upstream (SHA-256 ${hash}, pinned ${pin.sha256}). Rerun with --update to accept it, then rebuild and review the diff.`,
    );
  }
  mkdirSync(RAW, { recursive: true });
  writeFileSync(target, data);
  pins.files[key] = {
    url: spec.url,
    dataset: spec.dataset,
    sha256: hash,
    bytes: data.length,
    retrieved: pin && pin.sha256 === hash ? pin.retrieved : new Date().toISOString().slice(0, 10),
  };
  return data;
}

// ---------- GeoNames: a city subset with points, IANA time zones and countries ----------

interface CityOut {
  id: number;
  name: string;
  country: string;
  lat: number;
  lon: number;
  tz: string;
  population: number;
  hub?: number;
}

function deriveCities(countryInfo: string): void {
  const zipPath = join(RAW, DOWNLOADS["geonames-cities15000"].file);
  const unzip = spawnSync("unzip", ["-p", zipPath, "cities15000.txt"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (unzip.status !== 0) throw new Error(`unzip failed (is it installed?): ${unzip.stderr}`);
  const rows = unzip.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"));

  const hubs: { hubs: [string, string, number][] } = JSON.parse(
    readFileSync(join(SOURCES, "hubs.json"), "utf8"),
  );
  const cities = new Map<number, CityOut>();
  const toCity = (r: string[]): CityOut => ({
    id: Number(r[0]),
    name: r[1] as string,
    country: r[8] as string,
    lat: Number(r[4]),
    lon: Number(r[5]),
    tz: r[17] as string,
    population: Number(r[14] || 0),
  });
  for (const r of rows) {
    if (Number(r[14] || 0) >= 300_000) {
      const c = toCity(r);
      cities.set(c.id, c);
    }
  }
  const missing: string[] = [];
  for (const [name, country, weight] of hubs.hubs) {
    const matches = rows
      .filter((r) => r[8] === country && (r[1] === name || r[2] === name))
      .sort((a, b) => Number(b[14] || 0) - Number(a[14] || 0));
    const best = matches[0];
    if (!best) {
      missing.push(`${name} (${country})`);
      continue;
    }
    const city = cities.get(Number(best[0])) ?? toCity(best);
    city.hub = weight;
    cities.set(city.id, city);
  }
  if (missing.length > 0) throw new Error(`hubs not found in GeoNames: ${missing.join(", ")}`);

  const countries: Record<string, { name: string; currency: string; languages: string[] }> = {};
  const used = new Set([...cities.values()].map((c) => c.country));
  for (const line of countryInfo.split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const f = line.split("\t");
    const code = f[0] as string;
    if (!used.has(code)) continue;
    countries[code] = {
      name: f[4] as string,
      currency: f[10] as string,
      languages: (f[15] ?? "")
        .split(",")
        .map((l) => (l.split("-")[0] ?? "").trim())
        .filter(Boolean),
    };
  }
  const list = [...cities.values()].sort((a, b) => a.id - b.id);
  writeFileSync(
    join(SOURCES, "cities.json"),
    `${JSON.stringify({ source: "GeoNames cities15000 and countryInfo, CC BY 4.0", countries, cities: list })}\n`,
  );
  console.log(
    `cities.json: ${list.length} cities (${list.filter((c) => c.hub).length} hubs), ${Object.keys(countries).length} countries`,
  );
}

// ---------- O*NET: technologies used in computer and mathematical occupations ----------

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(field);
      field = "";
    } else field += c;
  }
  out.push(field);
  return out;
}

function deriveOnet(csv: Buffer): void {
  const lines = csv.toString("utf8").split(/\r?\n/).filter(Boolean);
  const header = parseCsvLine(lines[0] as string);
  const col = (name: string) => header.indexOf(name);
  const [soc, example, hot, demand] = [
    col("O*NET-SOC Code"),
    col("Workplace Example"),
    col("Hot Technology"),
    col("In Demand"),
  ];
  if ([soc, example, hot, demand].some((i) => i < 0)) {
    throw new Error(`unexpected O*NET columns: ${header.join(", ")}`);
  }
  const tech = new Map<
    string,
    { dev: Set<string>; all: Set<string>; hot: boolean; demand: boolean }
  >();
  for (const line of lines.slice(1)) {
    const f = parseCsvLine(line);
    const name = f[example] as string;
    const code = f[soc] as string;
    const t = tech.get(name) ?? { dev: new Set(), all: new Set(), hot: false, demand: false };
    t.all.add(code);
    // SOC major group 15: computer and mathematical occupations.
    if (code.startsWith("15-")) t.dev.add(code);
    t.hot ||= f[hot] === "Y";
    t.demand ||= f[demand] === "Y";
    tech.set(name, t);
  }
  const out: Record<string, { occupations: string[]; all: number; hot: boolean; demand: boolean }> =
    {};
  for (const [name, t] of [...tech].sort(([a], [b]) => a.localeCompare(b))) {
    if (t.dev.size === 0) continue;
    out[name] = { occupations: [...t.dev].sort(), all: t.all.size, hot: t.hot, demand: t.demand };
  }
  const occupations = new Set(Object.values(out).flatMap((t) => t.occupations));
  writeFileSync(
    join(SOURCES, "onet-tech.json"),
    `${JSON.stringify({ source: "O*NET 31.0 Database, Software Skills, CC BY 4.0. Modified: filtered to SOC group 15.", occupations: [...occupations].sort(), tech: out })}\n`,
  );
  console.log(
    `onet-tech.json: ${Object.keys(out).length} technologies across ${occupations.size} occupations`,
  );
}

const onet = await fetchPinned("onet-software-skills");
await fetchPinned("geonames-cities15000");
const countryInfo = (await fetchPinned("geonames-countryinfo")).toString("utf8");
deriveOnet(onet);
deriveCities(countryInfo);
writeFileSync(pinsPath, `${JSON.stringify(pins, null, 2)}\n`);
