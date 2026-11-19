// P08.T08: search, with no key. Pick a stored job, or write a brief over the brief schema
// (packages/pathfit's BriefInputSchema): skills by name with must-have, weight and level, a city,
// how the role is worked, and years. Either way the results page ranks every builder by route.
import type { BriefInput, JobView } from "@pathfit/contracts";
import { type FormEvent, useId, useState } from "react";
import { useApi } from "../api.ts";
import { HERO_JOB } from "../demo.ts";
import { Notice } from "../ds/notice.tsx";
import { Button, RequirementChip } from "../ds/parts.tsx";
import { briefFacts } from "../format.ts";
import { Link, navigate, useLocation } from "../router.tsx";

interface JobRow {
  id: string;
  title: string;
  company: string;
  city: string | null;
  must: string[];
}

/** The hero jobs (D-034) first: the four the video and the golden tests use. */
const FEATURED = ["h-j-analytics", "h-j-payments", "h-j-go-backend", "h-j-product"];

function StoredJob() {
  const { query } = useLocation();
  const jobs = useApi<{ jobs: JobRow[] }>("/api/jobs?limit=1000");
  const [id, setId] = useState(query.get("job") ?? HERO_JOB);
  const job = useApi<JobView>(`/api/jobs/${encodeURIComponent(id)}`);
  const list = jobs.state === "ready" ? jobs.data.jobs : [];
  const featured = FEATURED.flatMap((f) => list.filter((j) => j.id === f));
  const rest = list.filter((j) => !FEATURED.includes(j.id));
  const label = (j: JobRow) => `${j.title} · ${j.company}`;
  const selectId = useId();

  return (
    <form
      className="search-form"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        navigate(`/results?job=${encodeURIComponent(id)}`);
      }}
    >
      {jobs.state === "error" ? <Notice kind="error" code={jobs.error.code} /> : null}
      <div className="pf-field search-field--wide">
        <label className="pf-field__label" htmlFor={selectId}>
          Job
        </label>
        <select
          id={selectId}
          className="pf-input search-select"
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          {list.length === 0 ? <option value={id}>Loading the jobs…</option> : null}
          {featured.length > 0 ? (
            <optgroup label="Featured">
              {featured.map((j) => (
                <option key={j.id} value={j.id}>
                  {label(j)}
                </option>
              ))}
            </optgroup>
          ) : null}
          {rest.length > 0 ? (
            <optgroup label={`All jobs (${list.length})`}>
              {rest.map((j) => (
                <option key={j.id} value={j.id}>
                  {label(j)}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </div>
      {job.state === "ready" ? (
        <>
          <div className="search-reqs">
            <span className="pf-field__label">Requirements, from the job</span>
            <div className="chip-row">
              {job.data.brief.requirements.map((r) => (
                <RequirementChip
                  key={r.key}
                  name={r.name}
                  must={r.must}
                  weight={r.weight}
                  minLevel={r.minLevel}
                />
              ))}
            </div>
          </div>
          <p className="search-facts">{briefFacts(job.data.brief)}</p>
        </>
      ) : job.state === "error" ? (
        <Notice kind="error" code={job.error.code} />
      ) : (
        <Notice kind="loading" title="Reading the job" />
      )}
      <div>
        <Button variant="primary" type="submit" className="search-submit">
          Search
        </Button>
      </div>
    </form>
  );
}

interface Draft {
  n: number;
  skill: string;
  must: boolean;
  weight: number;
  minLevel: number;
}

const START: Draft[] = [
  { n: 1, skill: "ClickHouse", must: true, weight: 3, minLevel: 3 },
  { n: 2, skill: "Kafka", must: true, weight: 3, minLevel: 2 },
  { n: 3, skill: "dbt", must: false, weight: 2, minLevel: 1 },
];

/** A brief as the URL carries it to the results page. */
export function briefHref(input: BriefInput): string {
  return `/results?brief=${encodeURIComponent(JSON.stringify(input))}`;
}

function WriteBrief() {
  const { query } = useLocation();
  const initial = parseBrief(query.get("brief"));
  const [title, setTitle] = useState(initial?.title ?? "Senior Data Engineer");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [reqs, setReqs] = useState<Draft[]>(
    initial?.requirements?.map((r, i) => ({
      n: i + 1,
      skill: r.skill,
      must: r.must ?? false,
      weight: r.weight ?? 2,
      minLevel: r.minLevel ?? 1,
    })) ?? START,
  );
  const [city, setCity] = useState(initial?.location?.city ?? "Berlin, DE");
  const [remote, setRemote] = useState<"remote" | "hybrid" | "onsite">(initial?.remote ?? "remote");
  const [overlap, setOverlap] = useState(initial?.timezone?.minOverlapHours ?? 4);
  const [error, setError] = useState<string | null>(null);
  const base = useId();

  const update = (n: number, change: Partial<Draft>) =>
    setReqs((all) => all.map((r) => (r.n === n ? { ...r, ...change } : r)));
  const add = () =>
    setReqs((all) => [
      ...all,
      {
        n: Math.max(0, ...all.map((r) => r.n)) + 1,
        skill: "",
        must: false,
        weight: 2,
        minLevel: 1,
      },
    ]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const requirements = reqs
      .filter((r) => r.skill.trim())
      .map((r) => ({
        skill: r.skill.trim(),
        must: r.must,
        weight: r.weight,
        minLevel: r.minLevel,
      }));
    if (requirements.length === 0) {
      setError("Add at least one skill.");
      return;
    }
    const input: BriefInput = {
      requirements,
      remote,
      ...(title.trim() ? { title: title.trim() } : {}),
      ...(summary.trim() ? { summary: summary.trim() } : {}),
      ...(city.trim()
        ? { location: { city: city.trim() }, timezone: { minOverlapHours: overlap } }
        : {}),
    };
    navigate(briefHref(input));
  };

  return (
    <form className="search-form" onSubmit={submit} noValidate>
      <div className="search-grid">
        <label className="pf-field">
          <span className="pf-field__label">Title</span>
          <input
            className="pf-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
          />
        </label>
        <label className="pf-field">
          <span className="pf-field__label">City the team works from</span>
          <input
            className="pf-input"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Berlin, DE"
          />
        </label>
        <label className="pf-field">
          <span className="pf-field__label">How it's worked</span>
          <select
            className="pf-input"
            value={remote}
            onChange={(e) => setRemote(e.target.value as "remote" | "hybrid" | "onsite")}
          >
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">Onsite</option>
          </select>
        </label>
        <label className="pf-field">
          <span className="pf-field__label">Hours of overlap needed</span>
          <input
            className="pf-input"
            type="number"
            min={0}
            max={12}
            value={overlap}
            onChange={(e) => setOverlap(Number(e.target.value))}
          />
        </label>
      </div>
      <label className="pf-field">
        <span className="pf-field__label">
          The role in plain words (optional, used to search by meaning)
        </span>
        <textarea
          className="pf-input search-textarea"
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          maxLength={4000}
          placeholder="Own the ClickHouse cluster behind our dashboards. Events arrive through Kafka."
        />
      </label>
      <fieldset className="search-reqtable">
        <legend className="pf-field__label">Skills</legend>
        {reqs.map((r) => (
          <div key={r.n} className="search-reqrow">
            <label className="pf-field search-reqrow__skill">
              <span className="pf-sr">Skill {r.n}</span>
              <input
                id={`${base}-skill-${r.n}`}
                className="pf-input"
                value={r.skill}
                onChange={(e) => update(r.n, { skill: e.target.value })}
                placeholder="A skill, such as Postgres"
              />
            </label>
            <label className="search-check">
              <input
                type="checkbox"
                checked={r.must}
                onChange={(e) => update(r.n, { must: e.target.checked })}
              />
              Must have
            </label>
            <label className="search-inline">
              <span>Weight</span>
              <select
                className="pf-input"
                value={r.weight}
                onChange={(e) => update(r.n, { weight: Number(e.target.value) })}
              >
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
              </select>
            </label>
            <label className="search-inline">
              <span>Level</span>
              <select
                className="pf-input"
                value={r.minLevel}
                onChange={(e) => update(r.n, { minLevel: Number(e.target.value) })}
              >
                <option value={1}>1+</option>
                <option value={2}>2+</option>
                <option value={3}>3+</option>
                <option value={4}>4</option>
              </select>
            </label>
            <Button
              variant="ghost"
              onClick={() => setReqs((all) => all.filter((x) => x.n !== r.n))}
              aria-label={`Remove ${r.skill || `skill ${r.n}`}`}
            >
              Remove
            </Button>
          </div>
        ))}
        {reqs.length < 15 ? (
          <div>
            <Button variant="quiet" onClick={add}>
              Add a skill
            </Button>
          </div>
        ) : null}
      </fieldset>
      {error ? (
        <p className="search-error" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <Button variant="primary" type="submit" className="search-submit">
          Search
        </Button>
      </div>
    </form>
  );
}

/** A brief from the URL, or undefined when there isn't a readable one. */
export function parseBrief(raw: string | null): BriefInput | undefined {
  if (!raw) return undefined;
  try {
    const value = JSON.parse(raw) as BriefInput;
    return value && Array.isArray(value.requirements) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function Search() {
  const { query } = useLocation();
  const tab = query.get("tab") === "brief" ? "brief" : "job";
  return (
    <main className="page">
      <div className="page-head">
        <h1 className="page-title">Find builders for a job</h1>
        <p className="page-lead">
          Pick a stored job or write your own brief. Pathfit ranks every builder the graph can reach
          and shows each match as routes.
        </p>
      </div>
      <section className="search-panel" aria-label="The brief">
        <div role="tablist" aria-label="Search by" className="segmented">
          <Link to="/search" role="tab" aria-selected={tab === "job"} className="segmented__item">
            A stored job
          </Link>
          <Link
            to="/search?tab=brief"
            role="tab"
            aria-selected={tab === "brief"}
            className="segmented__item"
          >
            Write a brief
          </Link>
        </div>
        {tab === "job" ? <StoredJob /> : <WriteBrief />}
      </section>
    </main>
  );
}
