// P12.T02: the job description dataset (Kaggle, ravindrasinghrana/job-description-dataset, CC0)
// reduced to what makes Pathfit's job posts read like real ones: one description, one list of
// responsibilities and one skills text per software role, the benefit bundles, and the company
// list cut down to name, sector and industry (used only as earlier employers in careers).
//
// The dataset is synthetic (its author made it with Faker and ChatGPT). Its 1.6M rows hold 376
// roles; every other column is drawn at random, so experience, salary, place and work type are not
// used. Columns that must never reach Pathfit are not read at all: Preference (a gender filter),
// Contact Person and Contact (made-up people and numbers), and the profile's CEO, Website, Ticker,
// Zip, City and State.
import type { SkillMatcher } from "@pathfit/core";
import { readCsv } from "./csv.ts";

export type JobTrack = "frontend" | "backend" | "fullstack" | "data" | "mobile" | "devops" | "ml";

/**
 * Software roles in the dataset and the Pathfit track each one becomes. Checked by hand against
 * the dataset's role texts. QA, security, network and IT support roles have no track and stay out.
 */
export const ROLE_TRACKS: Record<string, JobTrack> = {
  "Accessibility Developer": "frontend",
  "Front-End Developer": "frontend",
  "Frontend Developer": "frontend",
  "Frontend Web Developer": "frontend",
  "JavaScript Developer": "frontend",
  "UI/UX Developer": "frontend",
  "UI/UX Front-End Developer": "frontend",
  "API Developer": "backend",
  "Backend Developer": "backend",
  "Backend Web Developer": "backend",
  "Java Backend Developer": "backend",
  "Java Software Engineer": "backend",
  "NoSQL Database Engineer": "backend",
  "Server Developer": "backend",
  "Full-Stack Developer": "fullstack",
  "Java Web Application Developer": "fullstack",
  "Big Data Engineer": "data",
  "Data Architect": "data",
  "Data Engineer": "data",
  "Database Administrator": "data",
  "Database Developer": "data",
  "ETL Developer": "data",
  "SQL Database Developer": "data",
  "Mobile App Developer": "mobile",
  "Cloud Architect": "devops",
  "Cloud Systems Engineer": "devops",
  "DevOps Engineer": "devops",
  "System Administrator": "devops",
  "Systems Administrator": "devops",
  "Data Scientist": "ml",
  "Machine Learning Engineer": "ml",
};

export interface JobRole {
  role: string;
  title: string;
  track: JobTrack;
  description: string;
  responsibilities: string[];
  skills_text: string;
  /** Canonical skill keys the skills text mentions, in order of mention. */
  skills: string[];
  /** Parts of the skills text with no known skill in them, for review. */
  unmatched: string[];
}

export interface Employer {
  name: string;
  sector: string;
  industry: string;
}

export interface JobRolesFile {
  source: string;
  roles: JobRole[];
  benefits: string[][];
  employers: Employer[];
}

/** The only columns read. Anything else in the file is never looked at. */
export const READ_COLUMNS = [
  "Role",
  "Job Title",
  "Job Description",
  "Responsibilities",
  "skills",
  "Benefits",
  "Company",
  "Company Profile",
] as const;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export function sentences(text: string): string[] {
  return clean(text)
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

/** "{'Health Insurance, Retirement Plans'}" to ["Health Insurance", "Retirement Plans"]. */
export function parseBenefits(raw: string): string[] {
  return raw
    .replace(/^\{'|'\}$/g, "")
    .split(",")
    .map(clean)
    .filter(Boolean);
}

/** Sector and industry from the profile JSON, and nothing else from it. */
export function sectorOf(profile: string): { sector: string; industry: string } | null {
  try {
    const p = JSON.parse(profile) as Record<string, unknown>;
    const sector = typeof p.Sector === "string" ? clean(p.Sector) : "";
    const industry = typeof p.Industry === "string" ? clean(p.Industry) : "";
    return sector && industry ? { sector, industry } : null;
  } catch {
    return null;
  }
}

function unmatchedParts(text: string, matcher: SkillMatcher): string[] {
  return text
    .split(/[,()]|\be\.g\.,?/)
    .map(clean)
    .filter((part) => /[A-Za-z]{3}/.test(part) && matcher.find(part).length === 0);
}

export function roleFrom(row: Record<string, string>, matcher: SkillMatcher): JobRole | null {
  const role = clean(row.Role ?? "");
  const track = ROLE_TRACKS[role];
  if (!track) return null;
  const skillsText = clean(row.skills ?? "");
  return {
    role,
    title: clean(row["Job Title"] ?? ""),
    track,
    description: clean(row["Job Description"] ?? ""),
    responsibilities: sentences(row.Responsibilities ?? ""),
    skills_text: skillsText,
    skills: matcher.find(skillsText).map((m) => m.key),
    unmatched: unmatchedParts(skillsText, matcher),
  };
}

/** Streams the dataset once and keeps the first row of each software role. */
export async function deriveJobRoles(
  csvPath: string,
  matcher: SkillMatcher,
  allows: (name: string) => boolean = () => true,
): Promise<JobRolesFile> {
  const roles = new Map<string, JobRole>();
  const benefits = new Map<string, string[]>();
  const employers = new Map<string, Employer>();
  let rows = 0;
  for await (const record of readCsv(csvPath)) {
    rows++;
    const row: Record<string, string> = {};
    for (const col of READ_COLUMNS) row[col] = record[col] ?? "";
    if (rows === 1) {
      const missing = READ_COLUMNS.filter((c) => !(c in record));
      if (missing.length > 0) throw new Error(`job dataset is missing columns: ${missing}`);
    }
    if (!roles.has(clean(row.Role ?? ""))) {
      const r = roleFrom(row, matcher);
      if (r) roles.set(r.role, r);
    }
    const b = parseBenefits(row.Benefits ?? "");
    if (b.length > 0) benefits.set(b.join("|"), b);
    const company = clean(row.Company ?? "");
    const sector = sectorOf(row["Company Profile"] ?? "");
    if (company && sector && allows(company) && !employers.has(company))
      employers.set(company, { name: company, ...sector });
    if (rows % 200_000 === 0) console.log(`  job dataset: ${rows} rows read`);
  }
  const missingRoles = Object.keys(ROLE_TRACKS).filter((r) => !roles.has(r));
  if (missingRoles.length > 0) throw new Error(`roles not found in the dataset: ${missingRoles}`);
  return {
    source:
      "Job Description Dataset by Ravender Singh Rana (Kaggle), CC0 1.0. Synthetic. Reduced to software roles, benefit bundles and company sectors.",
    roles: [...roles.values()].sort(
      (a, b) => a.track.localeCompare(b.track) || a.role.localeCompare(b.role),
    ),
    benefits: [...benefits.values()].sort((a, b) => a.join().localeCompare(b.join())),
    employers: [...employers.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}
