// P04.T02, T03, P12.T01: fetch the raw public datasets and derive the small files the generator
// reads.
//
//   node tools/datagen/src/sources/fetch.ts            check pins, derive
//   node tools/datagen/src/sources/fetch.ts --update   accept new upstream files and re-pin
//
// Raw files go to data/sources/raw/ (gitignored). Each one's SHA-256 is pinned in
// data/sources/sources.json, so a changed upstream file is noticed, not silently used. The
// derived files (cities.json, onet-tech.json, universities.json, job-roles.json, careers.json)
// are committed: the build never needs the network or the raw files.
//
// The two Kaggle files need a Kaggle sign-in, so they are never downloaded here. Put them in
// data/sources/raw/kaggle/ by hand; without them, the committed job-roles.json and careers.json
// stay as they are.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SkillMatcher } from "@pathfit/core";
import { loadOntology } from "../ontology.ts";
import { RAW, SOURCES } from "../paths.ts";
import { cleanroomAllows } from "./cleanroom.ts";
import { deriveJobRoles } from "./jobs-kaggle.ts";
import { checkCareersFile, deriveCareers } from "./linkedin.ts";
import { deriveUniversities } from "./universities.ts";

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
  "hipo-universities": {
    url: "https://raw.githubusercontent.com/Hipo/university-domains-list/a8fb652f5032801de7125a814aedf213b262a1a4/world_universities_and_domains.json",
    file: "world_universities_and_domains.json",
    dataset: "university-domains-list by Hipo, commit a8fb652 (MIT)",
  },
} as const;

/** Files placed by hand (they need a Kaggle sign-in). Checked against their pin, never fetched. */
const LOCAL = {
  "kaggle-job-descriptions": {
    url: "https://www.kaggle.com/datasets/ravindrasinghrana/job-description-dataset",
    file: "kaggle/job_descriptions.csv",
    dataset: "Job Description Dataset by Ravender Singh Rana, Kaggle (CC0 1.0)",
  },
  "kaggle-linkedin-people": {
    url: "https://www.kaggle.com/datasets/manishkumar7432698/linkedinuserprofiles",
    file: "kaggle/LinkedIn people profiles datasets.csv",
    dataset:
      "LinkedIn Professional Profiles Dataset by Manish Kumar, Kaggle (no license stated; counts only, see LICENSES.md)",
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

async function sha256File(path: string): Promise<{ hash: string; bytes: number }> {
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk as Buffer);
    bytes += (chunk as Buffer).length;
  }
  return { hash: hash.digest("hex"), bytes };
}

/** A hand-placed file's path once its SHA-256 matches the pin (or is pinned now); null if absent. */
async function checkLocal(key: keyof typeof LOCAL): Promise<string | null> {
  const spec = LOCAL[key];
  const target = join(RAW, spec.file);
  if (!existsSync(target)) {
    console.log(`${key}: not in data/sources/raw/${spec.file}, keeping the committed derived file`);
    return null;
  }
  const { hash, bytes } = await sha256File(target);
  const pin = pins.files[key];
  if (pin && pin.sha256 !== hash && !update) {
    throw new Error(
      `data/sources/raw/${spec.file} isn't the pinned file (SHA-256 ${hash}, pinned ${pin.sha256}). Rerun with --update to accept it, then rebuild and review the diff.`,
    );
  }
  pins.files[key] = {
    url: spec.url,
    dataset: spec.dataset,
    sha256: hash,
    bytes,
    retrieved: pin && pin.sha256 === hash ? pin.retrieved : new Date().toISOString().slice(0, 10),
  };
  return target;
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
const hipo = (await fetchPinned("hipo-universities")).toString("utf8");
deriveOnet(onet);
deriveCities(countryInfo);

const writeJson = (name: string, value: unknown) =>
  writeFileSync(join(SOURCES, name), `${JSON.stringify(value)}\n`);

const countries = new Set<string>(
  Object.keys(JSON.parse(readFileSync(join(SOURCES, "cities.json"), "utf8")).countries),
);
const allows = cleanroomAllows();
const universities = deriveUniversities(hipo, countries, allows);
writeJson("universities.json", universities);
console.log(
  `universities.json: ${Object.values(universities.byCountry).flat().length} universities in ${Object.keys(universities.byCountry).length} countries`,
);

const ontology = loadOntology();
const matcher = new SkillMatcher(
  ontology.skills.map((s) => ({ key: s.key, name: s.name, names: s.aliases })),
);
const jobsCsv = await checkLocal("kaggle-job-descriptions");
if (jobsCsv) {
  const roles = await deriveJobRoles(jobsCsv, matcher, allows);
  writeJson("job-roles.json", roles);
  const unmatched = roles.roles.reduce((n, r) => n + r.unmatched.length, 0);
  console.log(
    `job-roles.json: ${roles.roles.length} roles, ${roles.benefits.length} benefit bundles, ${roles.employers.length} employers, ${unmatched} skill phrases with no known skill`,
  );
}
const peopleCsv = await checkLocal("kaggle-linkedin-people");
if (peopleCsv) {
  const careers = await deriveCareers(peopleCsv, matcher);
  const problems = checkCareersFile(careers);
  if (problems.length > 0) throw new Error(`careers.json fails its checks: ${problems.join("; ")}`);
  writeJson("careers.json", careers);
  console.log(
    `careers.json: ${careers.people.tech} of ${careers.people.rows} profiles in software; kept ${careers.titles.length} titles, ${careers.degrees.length} degrees, ${careers.certifications.length} certifications, ${careers.languages.length} languages, ${careers.skill_pairs.length} skill pairs (each shared by ${careers.k}+ people)`,
  );
}
writeFileSync(pinsPath, `${JSON.stringify(pins, null, 2)}\n`);
