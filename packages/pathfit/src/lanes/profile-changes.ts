// P06.T04: propose_profile_changes. Everything a builder said in one turn becomes one card
// (D-012). `prepare` resolves every name against the graph and shows the claims that will result;
// `apply` writes the stored payload with src exec:<id> and recomputes the touched skills' claims
// from all dated evidence, the way the generator does (D-040): levels come from dated roles and
// projects, and a stated level only fills in a skill with none.
import type { ApplyContext, PrepareContext, Prepared, ToolOutput } from "@pathfit/loom";
import type { Store } from "@pathfit/relate-kit";
import { z } from "zod";
import { dataAsOf, findCity, resolveSkills, suggestSkills } from "../match/brief.ts";
import { numOrNull, Q, str, strings } from "../match/queries.ts";
import {
  careerYears,
  claimsFrom,
  type DatedUse,
  seniorityFor,
  toMonths,
} from "../profile/claims.ts";
import { skillKey } from "../schema.ts";
import { type Profile, readProfile } from "./profile.ts";
import { LQ } from "./queries.ts";

export const AVAILABILITY = ["now", "2 weeks", "1 month", "3 months", "not looking"] as const;
export const WORK_MODES = ["remote", "hybrid", "onsite"] as const;
export const BUILDER_ENGAGEMENTS = ["full-time", "contract", "part-time", "freelance"] as const;
const ROLE_TYPES = ["full-time", "contract", "freelance", "part-time"] as const;
const PROJECT_ROLES = ["author", "maintainer", "contributor", "lead"] as const;
const FLUENCY = ["basic", "professional", "native"] as const;

const YM = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "use YYYY-MM")
  .describe("Year and month, YYYY-MM");
const skillList = z
  .array(z.string().trim().min(1).max(80))
  .max(30)
  .default([])
  .describe("Tools and technologies used, by name");

export const ProfileChangesInput = z.object({
  profile: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      headline: z.string().trim().max(160).optional().describe("One line: role and main tools"),
      summary: z.string().trim().max(2000).optional().describe("A few sentences in their words"),
      city: z.string().trim().min(1).max(120).optional().describe('Where they live: "Porto, PT"'),
      availability: z.enum(AVAILABILITY).optional(),
      weeklyHours: z.number().int().min(1).max(80).optional(),
      noticeWeeks: z.number().int().min(0).max(52).optional(),
      workModes: z.array(z.enum(WORK_MODES)).max(3).optional(),
      engagements: z.array(z.enum(BUILDER_ENGAGEMENTS)).max(4).optional(),
      rate: z.number().positive().max(2000).optional().describe("Hourly rate in USD"),
      relocate: z.boolean().optional(),
    })
    .optional(),
  roles: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        company: z.string().trim().min(1).max(120),
        industry: z
          .string()
          .trim()
          .max(60)
          .optional()
          .describe("Only for a company new to the graph"),
        type: z.enum(ROLE_TYPES).default("full-time"),
        from: YM,
        to: YM.nullable().default(null).describe("null while it's ongoing"),
        skills: skillList,
      }),
    )
    .max(20)
    .default([]),
  projects: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        description: z.string().trim().max(1000).optional(),
        role: z.enum(PROJECT_ROLES).default("author"),
        from: YM,
        to: YM.nullable().default(null).describe("null while it's ongoing"),
        skills: skillList,
      }),
    )
    .max(30)
    .default([]),
  skills: z
    .array(
      z.object({
        skill: z.string().trim().min(1).max(80),
        level: z.number().int().min(1).max(4).optional(),
        years: z.number().min(0).max(50).optional(),
      }),
    )
    .max(40)
    .default([])
    .describe("Only skills the user knows with no dated role or project to show for it"),
  education: z
    .array(
      z.object({
        school: z.string().trim().min(1).max(160),
        degree: z.string().trim().max(60).optional(),
        field: z.string().trim().max(120).optional(),
        from: YM.optional(),
        to: YM.optional(),
      }),
    )
    .max(10)
    .default([]),
  languages: z
    .array(
      z.object({
        language: z.string().trim().min(2).max(40).describe("English name or ISO code"),
        fluency: z.enum(FLUENCY),
      }),
    )
    .max(10)
    .default([]),
  remove: z
    .object({
      roles: z.array(z.string()).default([]),
      projects: z.array(z.string()).default([]),
      skills: z.array(z.string()).default([]),
    })
    .optional()
    .describe("Chat-written roles or projects (by id) or stated skills (by name) to take back"),
});

export type ProfileChangesArgs = z.output<typeof ProfileChangesInput>;

/** The normalized change a card shows and a confirm applies, exactly. */
export interface ProfileChange {
  builder: string;
  isNew: boolean;
  /** Open-ended roles and projects count up to this month. */
  month: string;
  profile: Record<string, string | number | boolean | string[]>;
  city: { id: number; name: string; country: string } | null;
  roles: {
    title: string;
    company: { id: string; name: string; isNew: boolean; industry: string | null };
    type: string;
    from: string;
    to: string | null;
    skills: string[];
  }[];
  projects: {
    title: string;
    description: string | null;
    role: string;
    from: string;
    to: string | null;
    skills: string[];
  }[];
  stated: { key: string; name: string; level: number; years: number }[];
  education: {
    school: string;
    degree: string | null;
    field: string | null;
    from: string | null;
    to: string | null;
  }[];
  languages: { code: string; name: string; fluency: string }[];
  remove: { roles: string[]; projects: string[]; skills: string[] };
}

export interface ClaimPreview {
  skill: string;
  name: string;
  level: number;
  years: number;
  basis: "evidence" | "stated";
  before: { level: number; years: number } | null;
}

export interface ProfilePreview {
  title: string;
  builder: { id: string; name: string };
  changes: string[];
  claims: ClaimPreview[];
}

export interface ProfileDeps {
  /** Embeds a builder's headline and summary for vector search (MiniLM in the server). */
  embed?: (text: string) => Promise<number[]>;
  /** The current month, YYYY-MM (tests fix it). */
  month?: () => string;
}

const PROFILE_FIELDS: Record<string, string> = {
  name: "name",
  headline: "headline",
  summary: "summary",
  availability: "availability",
  weeklyHours: "weekly_hours",
  noticeWeeks: "notice_weeks",
  workModes: "work_modes",
  engagements: "engagements",
  rate: "rate",
  relocate: "relocate",
};

const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

export function currentMonth(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

const span = (from: string, to: string | null) => `${from} to ${to ?? "now"}`;

/** The skills a change touches: those its roles and projects used, and those it states. */
function touchedKeys(change: Pick<ProfileChange, "roles" | "projects" | "stated">): string[] {
  return [
    ...new Set([
      ...change.roles.flatMap((r) => r.skills),
      ...change.projects.flatMap((p) => p.skills),
      ...change.stated.map((s) => s.key),
    ]),
  ].sort();
}

/**
 * Claims for the touched skills from all of a builder's dated use; untouched claims stay as
 * stored. A stated level counts only for a skill with no dated use (D-040).
 */
function claimsFor(
  uses: { roles: DatedUse[]; projects: DatedUse[] },
  change: Pick<ProfileChange, "roles" | "projects" | "stated" | "month">,
) {
  const evidence = new Map(
    claimsFrom(uses.roles, uses.projects, toMonths(change.month)).map((c) => [c.skill, c]),
  );
  const out: {
    key: string;
    level: number;
    years: number;
    lastUsed: number;
    basis: "evidence" | "stated";
  }[] = [];
  for (const key of touchedKeys(change)) {
    const e = evidence.get(key);
    const s = change.stated.find((x) => x.key === key);
    if (e)
      out.push({ key, level: e.level, years: e.years, lastUsed: e.lastUsed, basis: "evidence" });
    else if (s) {
      out.push({
        key,
        level: s.level,
        years: s.years,
        lastUsed: Number(change.month.slice(0, 4)),
        basis: "stated",
      });
    }
  }
  return { claims: out, evidenceKeys: new Set(evidence.keys()) };
}

async function readDated(
  run: (
    text: string,
    params: Record<string, unknown>,
  ) => Promise<{ rows: Record<string, unknown>[] }>,
  id: string,
) {
  const row = (await run(LQ.dated_use.text, { id })).rows[0];
  const uses = (value: unknown): DatedUse[] =>
    (Array.isArray(value) ? (value as Record<string, unknown>[]) : []).map((u) => ({
      from: str(u.from),
      to: u.to === null || u.to === undefined ? null : str(u.to),
      skills: strings(u.skills),
    }));
  const claims = new Map(
    (Array.isArray(row?.claims) ? (row.claims as Record<string, unknown>[]) : []).map((c) => [
      str(c.key),
      {
        level: numOrNull(c.level) ?? 1,
        years: numOrNull(c.years) ?? 0,
        lastUsed: numOrNull(c.lastUsed) ?? 0,
        basis: str(c.basis),
        src: str(c.src),
      },
    ]),
  );
  return { roles: uses(row?.roles), projects: uses(row?.projects), claims };
}

export async function prepareProfileChanges(
  args: ProfileChangesArgs,
  ctx: PrepareContext,
  deps: ProfileDeps,
): Promise<Prepared<ProfileChange>> {
  const { store, session } = ctx;
  const id = session.subject;
  if (!id) return { error: "This session isn't about a builder; nothing can be saved." };
  const existing = await readProfile(store, id);
  const errors: string[] = [];
  const now = deps.month?.() ?? currentMonth();
  const asOf = await dataAsOf(store);
  // The later of today and the data's month (YYYY-MM strings sort by date).
  const month = [now, asOf].sort().at(-1) as string;

  if (!existing && (!args.profile?.name || !args.profile?.city)) {
    errors.push(
      "This is a new builder: the first card needs at least their name and the city they live in. Ask for them.",
    );
  }

  // Skills, with release years so nobody used ClickHouse in 2010.
  const names = [
    ...args.roles.flatMap((r) => r.skills),
    ...args.projects.flatMap((p) => p.skills),
    ...args.skills.map((s) => s.skill),
  ];
  const skills = await resolveSkills(store, names);
  const unknown = [...new Set(names.filter((n) => !skills.has(skillKey(n))))];
  for (const name of unknown) {
    const suggestions = await suggestSkills(store, name);
    errors.push(
      `There is no skill called ${name}.${suggestions.length ? ` Did you mean ${suggestions.join(", ")}?` : " Leave it out or ask the user."}`,
    );
  }
  const keysOf = (list: string[], from: string, owner: string) => {
    const keys: string[] = [];
    for (const n of list) {
      const s = skills.get(skillKey(n));
      if (!s) continue;
      if (s.since !== null && Number(from.slice(0, 4)) < s.since) {
        errors.push(
          `${owner}: ${s.name} was first released in ${s.since}, after ${from}. Check the dates.`,
        );
      }
      if (!keys.includes(s.key)) keys.push(s.key);
    }
    return keys.sort();
  };
  const checkDates = (owner: string, from: string, to: string | null) => {
    if (from > month) errors.push(`${owner}: ${from} is in the future.`);
    if (to !== null && to > month)
      errors.push(`${owner}: ${to} is in the future; use null while it's ongoing.`);
    if (to !== null && to < from)
      errors.push(`${owner}: it ends (${to}) before it starts (${from}).`);
    if (from < "1970-01") errors.push(`${owner}: ${from} is too early.`);
  };

  // City.
  let city: ProfileChange["city"] = null;
  if (args.profile?.city) {
    const found = await findCity(store, args.profile.city);
    if (!found)
      errors.push(
        `No city called ${args.profile.city} in the graph. Ask for the city and country.`,
      );
    else city = { id: found.id, name: found.city, country: found.country };
  }

  // Companies: an existing one by name, or a new one (which may name its industry).
  const companyNames = [...new Set(args.roles.map((r) => r.company))];
  const companies = new Map<string, { id: string; name: string }>();
  if (companyNames.length > 0) {
    for (const row of (await store.run(LQ.find_company, { names: companyNames })).rows) {
      if (row.id !== null)
        companies.set(str(row.name), { id: str(row.id), name: str(row.canonical) });
    }
  }
  const industries = args.roles.some((r) => r.industry)
    ? (await store.run(Q.industries, {})).rows.map((r) => str(r.name))
    : [];
  const roles: ProfileChange["roles"] = args.roles.map((r, i) => {
    const owner = `Role ${i + 1} (${r.title} at ${r.company})`;
    checkDates(owner, r.from, r.to);
    const known = companies.get(r.company);
    let industry: string | null = null;
    if (!known && r.industry) {
      industry = industries.find((x) => x.toLowerCase() === r.industry?.toLowerCase()) ?? null;
      if (!industry)
        errors.push(`${owner}: industry ${r.industry} isn't one of ${industries.join(", ")}.`);
    }
    return {
      title: r.title,
      company: known
        ? { id: known.id, name: known.name, isNew: false, industry: null }
        : { id: `c-x-${slug(r.company)}`, name: r.company, isNew: true, industry },
      type: r.type,
      from: r.from,
      to: r.to,
      skills: keysOf(r.skills, r.from, owner),
    };
  });
  const projects: ProfileChange["projects"] = args.projects.map((p, i) => {
    const owner = `Project ${i + 1} (${p.title})`;
    checkDates(owner, p.from, p.to);
    return {
      title: p.title,
      description: p.description ?? null,
      role: p.role,
      from: p.from,
      to: p.to,
      skills: keysOf(p.skills, p.from, owner),
    };
  });
  // The same work told twice would count twice and lift the score (Q-027): a role or project
  // with the title and start month of one already on the profile is refused, by name.
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  for (const [i, r] of roles.entries()) {
    const twin = existing?.roles.find(
      (x) => same(x.title, r.title) && same(x.company, r.company.name) && x.from === r.from,
    );
    if (twin)
      errors.push(
        `Role ${i + 1} (${r.title} at ${r.company.name}) is already on the profile as ${twin.id}, from ${twin.from}. Leave it out, or take it back with remove and propose it again.`,
      );
  }
  for (const [i, p] of projects.entries()) {
    const twin = existing?.projects.find((x) => same(x.title, p.title) && x.from === p.from);
    if (twin)
      errors.push(
        `Project ${i + 1} (${p.title}) is already on the profile as ${twin.id}, from ${twin.from}. Leave it out, or take it back with remove and propose it again.`,
      );
  }
  const stated: ProfileChange["stated"] = [];
  for (const s of args.skills) {
    const found = skills.get(skillKey(s.skill));
    if (!found || stated.some((x) => x.key === found.key)) continue;
    stated.push({
      key: found.key,
      name: found.name,
      level: s.level ?? 1,
      years: s.years ?? 0,
    });
  }

  // Languages.
  const languages: ProfileChange["languages"] = [];
  if (args.languages.length > 0) {
    const rows = (
      await store.run(LQ.find_languages, { names: args.languages.map((l) => l.language) })
    ).rows;
    for (const l of args.languages) {
      const row = rows.find((r) => str(r.name) === l.language && r.code !== null);
      if (!row) errors.push(`Language ${l.language} isn't in the graph; use its English name.`);
      else languages.push({ code: str(row.code), name: str(row.canonical), fluency: l.fluency });
    }
  }

  // Take-backs: only what chat wrote, never seed facts.
  const remove = {
    roles: args.remove?.roles ?? [],
    projects: args.remove?.projects ?? [],
    skills: [] as string[],
  };
  for (const rid of remove.roles) {
    const role = existing?.roles.find((r) => r.id === rid);
    if (!role?.src.startsWith("exec:"))
      errors.push(`${rid} isn't a chat-written role of this builder.`);
  }
  for (const pid of remove.projects) {
    const project = existing?.projects.find((p) => p.id === pid);
    if (!project?.src.startsWith("exec:"))
      errors.push(`${pid} isn't a chat-written project of this builder.`);
  }
  for (const name of args.remove?.skills ?? []) {
    const claim = existing?.skills.find((s) => s.key === skillKey(name) || s.name === name);
    if (claim?.basis !== "stated") errors.push(`${name} isn't a stated skill of this builder.`);
    else remove.skills.push(claim.key);
  }

  const profile: ProfileChange["profile"] = {};
  for (const [field, value] of Object.entries(args.profile ?? {})) {
    if (field !== "city" && value !== undefined)
      profile[field] = value as string | number | boolean | string[];
  }
  const empty =
    Object.keys(profile).length === 0 &&
    !city &&
    roles.length + projects.length + stated.length + languages.length + args.education.length ===
      0 &&
    remove.roles.length + remove.projects.length + remove.skills.length === 0;
  if (empty) errors.push("Nothing to change.");
  if (errors.length > 0) return { error: errors.join("\n") };

  const payload: ProfileChange = {
    builder: id,
    isNew: !existing,
    month,
    profile,
    city,
    roles,
    projects,
    stated,
    education: args.education.map((e) => ({
      school: e.school,
      degree: e.degree ?? null,
      field: e.field ?? null,
      from: e.from ?? null,
      to: e.to ?? null,
    })),
    languages,
    remove,
  };
  return { payload, preview: await previewOf(store, payload, existing) };
}

async function previewOf(
  store: Store,
  change: ProfileChange,
  existing: Profile | undefined,
): Promise<ProfilePreview> {
  const dated = await readDated(
    (text, params) => store.read(text, params as never),
    change.builder,
  );
  const names = new Map<string, string>([
    ...(existing?.skills.map((s) => [s.key, s.name] as const) ?? []),
    ...change.stated.map((s) => [s.key, s.name] as const),
  ]);
  const toResolve = [
    ...change.roles.flatMap((r) => r.skills),
    ...change.projects.flatMap((p) => p.skills),
  ];
  for (const [key, ref] of await resolveSkills(store, toResolve)) names.set(key, ref.name);
  const name = (key: string) => names.get(key) ?? key;
  const changes: string[] = [];
  const p = change.profile;
  // Q-042: a rename of a stored builder shows both names, so the card never hides whose profile it
  // changes.
  if (p.name) {
    const renamed = existing?.name && existing.name !== p.name;
    changes.push(renamed ? `Name: ${existing.name}, renamed to ${p.name}` : `Name: ${p.name}`);
  }
  if (change.city) changes.push(`City: ${change.city.name}, ${change.city.country}`);
  if (p.headline) changes.push(`Headline: ${p.headline}`);
  if (p.summary) changes.push(`Summary: ${p.summary}`);
  if (p.availability) changes.push(`Available: ${p.availability}`);
  if (p.workModes) changes.push(`Work modes: ${(p.workModes as string[]).join(", ")}`);
  if (p.engagements) changes.push(`Engagements: ${(p.engagements as string[]).join(", ")}`);
  if (p.rate !== undefined) changes.push(`Rate: $${p.rate}/h`);
  if (p.weeklyHours !== undefined) changes.push(`Hours a week: ${p.weeklyHours}`);
  if (p.noticeWeeks !== undefined) changes.push(`Notice: ${p.noticeWeeks} weeks`);
  if (p.relocate !== undefined) changes.push(p.relocate ? "Open to relocating" : "Not relocating");
  for (const r of change.roles) {
    changes.push(
      `Role: ${r.title} at ${r.company.name}${r.company.isNew ? " (new company)" : ""}, ${span(r.from, r.to)}: ${r.skills.map(name).join(", ")}`,
    );
  }
  for (const x of change.projects) {
    changes.push(`Project: ${x.title}, ${span(x.from, x.to)}: ${x.skills.map(name).join(", ")}`);
  }
  for (const s of change.stated)
    changes.push(`Skill without dated work: ${s.name}, level ${s.level}`);
  for (const e of change.education)
    changes.push(
      `Education: ${[e.degree, e.field].filter(Boolean).join(" in ") || "studied"} at ${e.school}`,
    );
  for (const l of change.languages) changes.push(`Language: ${l.name} (${l.fluency})`);
  for (const id of change.remove.roles) changes.push(`Remove role ${id}`);
  for (const id of change.remove.projects) changes.push(`Remove project ${id}`);
  for (const key of change.remove.skills) changes.push(`Remove stated skill ${name(key)}`);

  const { claims: next } = claimsFor(
    { roles: [...dated.roles, ...change.roles], projects: [...dated.projects, ...change.projects] },
    change,
  );
  const claims = next.map((c): ClaimPreview => {
    const before = dated.claims.get(c.key);
    return {
      skill: c.key,
      name: name(c.key),
      level: c.level,
      years: c.years,
      basis: c.basis,
      before: before ? { level: before.level, years: before.years } : null,
    };
  });
  const who = String(existing?.name ?? p.name ?? "this builder");
  return {
    title: change.isNew ? `Create ${who}'s profile?` : `Update ${who}'s profile?`,
    builder: { id: change.builder, name: who },
    changes,
    claims,
  };
}

export async function applyProfileChanges(
  change: ProfileChange,
  ctx: ApplyContext,
  deps: ProfileDeps,
): Promise<ToolOutput> {
  const { tx, src, execId } = ctx;
  const id = change.builder;
  const run = (text: string, params: Record<string, unknown> = {}) => tx.run(text, params as never);

  // The builder, and the fields the user changed. A seeded builder keeps its own src; last_src
  // names the execution that last changed its fields.
  const props: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(change.profile)) {
    const prop = PROFILE_FIELDS[field];
    if (prop) props[prop] = value;
  }
  await run(
    `MERGE (b:Builder {id: $id})
     ON CREATE SET b.src = $src, b.currency = 'USD'
     SET b += $props, b.last_src = $src`,
    { id, src, props },
  );
  if (change.city) {
    await run(
      `MATCH (b:Builder {id: $id}) OPTIONAL MATCH (b)-[l:LIVES_IN]->() DELETE l
       WITH DISTINCT b MATCH (c:City {id: $city}) CREATE (b)-[:LIVES_IN {src: $src}]->(c)`,
      { id, city: change.city.id, src },
    );
  }

  // Take-backs first, so the recomputed claims don't count them.
  if (change.remove.roles.length + change.remove.projects.length > 0) {
    await run(
      `MATCH (b:Builder {id: $id})-[:WORKED_AS|BUILT]->(x)
       WHERE x.id IN $ids AND x.src STARTS WITH 'exec:'
       DETACH DELETE x`,
      { id, ids: [...change.remove.roles, ...change.remove.projects] },
    );
  }
  if (change.remove.skills.length > 0) {
    await run(
      `MATCH (b:Builder {id: $id})-[h:HAS_SKILL]->(s:Skill)
       WHERE s.key IN $keys AND h.basis = 'stated' DELETE h`,
      { id, keys: change.remove.skills },
    );
  }

  for (const [i, r] of change.roles.entries()) {
    if (r.company.isNew) {
      await run(`MERGE (co:Company {id: $cid}) ON CREATE SET co.name = $name, co.src = $src`, {
        cid: r.company.id,
        name: r.company.name,
        src,
      });
      if (r.company.industry) {
        await run(
          `MATCH (co:Company {id: $cid}), (i:Industry {name: $industry})
           MERGE (co)-[x:IN_INDUSTRY]->(i) ON CREATE SET x.src = $src`,
          { cid: r.company.id, industry: r.company.industry, src },
        );
      }
    }
    await run(
      `MATCH (b:Builder {id: $id}), (co:Company {id: $cid})
       CREATE (r:Role {id: $rid, title: $title, type: $type, from: $from, src: $src})
       SET r.to = $to
       CREATE (b)-[:WORKED_AS {src: $src}]->(r)
       CREATE (r)-[:AT {src: $src}]->(co)
       WITH r UNWIND $skills AS k
       MATCH (s:Skill {key: k}) CREATE (r)-[:USED {src: $src}]->(s)`,
      {
        id,
        cid: r.company.id,
        rid: `${execId}-r${i + 1}`,
        title: r.title,
        type: r.type,
        from: r.from,
        to: r.to,
        skills: r.skills,
        src,
      },
    );
  }
  for (const [i, p] of change.projects.entries()) {
    await run(
      `MATCH (b:Builder {id: $id})
       CREATE (p:Project {id: $pid, title: $title, from: $from, src: $src})
       SET p.to = $to, p.description = $description
       CREATE (b)-[bt:BUILT {role: $role, from: $from, src: $src}]->(p)
       SET bt.to = $to
       WITH p UNWIND $skills AS k
       MATCH (s:Skill {key: k}) CREATE (p)-[:USES {src: $src}]->(s)`,
      {
        id,
        pid: `${execId}-p${i + 1}`,
        title: p.title,
        description: p.description,
        role: p.role,
        from: p.from,
        to: p.to,
        skills: p.skills,
        src,
      },
    );
  }
  for (const e of change.education) {
    const found = await run(
      "MATCH (s:School) WHERE toLower(s.name) = toLower($name) RETURN s.id AS id LIMIT 1",
      { name: e.school },
    );
    const sid = found.rows[0] ? str(found.rows[0].id) : `s-x-${slug(e.school)}`;
    await run(
      `MERGE (s:School {id: $sid}) ON CREATE SET s.name = $name, s.src = $src
       WITH s MATCH (b:Builder {id: $id})
       CREATE (b)-[st:STUDIED {src: $src}]->(s)
       SET st.degree = $degree, st.field = $field, st.from = $from, st.to = $to`,
      { sid, name: e.school, id, src, degree: e.degree, field: e.field, from: e.from, to: e.to },
    );
  }
  if (change.languages.length > 0) {
    await run(
      `MATCH (b:Builder {id: $id}) UNWIND $languages AS l
       MATCH (lang:Language {code: l.code})
       MERGE (b)-[sp:SPEAKS]->(lang) SET sp.fluency = l.fluency, sp.src = $src`,
      { id, languages: change.languages, src },
    );
  }

  // Claims for the touched skills, from every dated role and project the builder now has.
  const dated = await readDated(run, id);
  const { claims: fresh, evidenceKeys } = claimsFor(dated, change);
  const changed = fresh.filter((c) => {
    const before = dated.claims.get(c.key);
    return (
      !before ||
      before.level !== c.level ||
      before.years !== c.years ||
      before.lastUsed !== c.lastUsed ||
      before.basis !== c.basis
    );
  });
  if (changed.length > 0) {
    await run(
      `MATCH (b:Builder {id: $id}) UNWIND $claims AS c
       MATCH (s:Skill {key: c.key})
       MERGE (b)-[h:HAS_SKILL]->(s)
       SET h.level = c.level, h.years = c.years, h.last_used = c.lastUsed, h.basis = c.basis,
         h.src = $src`,
      { id, claims: changed, src },
    );
  }
  // Chat-written evidence claims whose evidence was taken back go too.
  const orphaned = [...dated.claims]
    .filter(
      ([key, c]) => c.basis === "evidence" && c.src.startsWith("exec:") && !evidenceKeys.has(key),
    )
    .map(([key]) => key);
  if (orphaned.length > 0) {
    await run(
      `MATCH (b:Builder {id: $id})-[h:HAS_SKILL]->(s:Skill) WHERE s.key IN $keys DELETE h`,
      { id, keys: orphaned },
    );
  }

  // Years and seniority from the roles, when the roles changed.
  if (change.isNew || change.roles.length > 0 || change.remove.roles.length > 0) {
    const years = careerYears(dated.roles, toMonths(change.month));
    await run("MATCH (b:Builder {id: $id}) SET b.years = $years, b.seniority = $seniority", {
      id,
      years,
      seniority: seniorityFor(years),
    });
  }

  // A headline when there's none, and the embedding when the text changed (vector recall).
  const now = (
    await run(
      `MATCH (b:Builder {id: $id})
       RETURN b.headline AS headline, b.summary AS summary, b.embedding IS NULL AS unembedded,
         [(b)-[:WORKED_AS]->(r:Role) | {title: r.title, from: r.from}] AS roles,
         [(b)-[h:HAS_SKILL]->(s:Skill) | {name: s.name, level: h.level, years: h.years}] AS skills`,
      { id },
    )
  ).rows[0] as Record<string, unknown>;
  let headline = str(now.headline);
  if (!headline) {
    const latest = (now.roles as { title: string; from: string }[]).sort((a, b) =>
      b.from.localeCompare(a.from),
    )[0];
    const top = (now.skills as { name: string; level: number; years: number }[])
      .sort((a, b) => Number(b.level) - Number(a.level) || Number(b.years) - Number(a.years))
      .slice(0, 3)
      .map((s) => s.name);
    headline = [latest?.title ?? "Builder", top.join(", ")].filter(Boolean).join(" · ");
    await run("MATCH (b:Builder {id: $id}) SET b.headline = $headline", { id, headline });
  }
  const textChanged = change.profile.headline !== undefined || change.profile.summary !== undefined;
  if (deps.embed && (textChanged || now.unembedded === true)) {
    const vector = await deps.embed([headline, str(now.summary)].filter(Boolean).join(". "));
    await run("MATCH (b:Builder {id: $id}) SET b.embedding = $vector", {
      id,
      vector: vector.map((x) => Math.round(x * 10_000) / 10_000),
    });
  }

  const added = [
    change.roles.length ? `${change.roles.length} role${change.roles.length > 1 ? "s" : ""}` : "",
    change.projects.length
      ? `${change.projects.length} project${change.projects.length > 1 ? "s" : ""}`
      : "",
  ].filter(Boolean);
  const claimText = changed.map((c) => `${c.key} level ${c.level} (${c.years} y, ${c.basis})`);
  ctx.card({ kind: "profile", builder: id, src, claims: changed });
  return {
    text: [
      change.isNew ? `Created the profile ${id}.` : `Saved the changes to ${id}.`,
      added.length ? `Added ${added.join(" and ")}.` : "",
      claimText.length ? `Skill claims now: ${claimText.join("; ")}.` : "",
    ]
      .filter(Boolean)
      .join(" "),
  };
}
