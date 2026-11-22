// P12.T09: every post on Pathfit, with no key (P12.AC3). Pick who you are, and the posts that your
// skills reach are ranked for you, each must-have drawn as the line that reaches it; or read them
// newest first. Filters narrow both. A post made in chat shows here at once (P12.AC4).
import type { JobList, JobListItem, JobMatch, ReverseResult } from "@pathfit/contracts";
import { useEffect, useId, useState } from "react";
import { useApi } from "../api.ts";
import { DEFAULT_SUBJECT, type Personas, whoOptions } from "../chat/lanes.ts";
import { Notice } from "../ds/notice.tsx";
import { LabelPill } from "../ds/parts.tsx";
import { jobMeta, payLine, postedLine, reachOf } from "../jobs.ts";
import { Link, navigate, useLocation } from "../router.tsx";

const PAGE = 20;
const FILTERS = ["q", "skill", "city", "remote", "seniority"] as const;
type Filter = (typeof FILTERS)[number];

/** The current URL with some parameters changed (an empty value removes one). */
function withParams(changes: Record<string, string | null>): string {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  return url.pathname + url.search;
}

/** A text filter that applies a moment after typing stops. */
function TextFilter(props: { name: Filter; label: string; placeholder: string; value: string }) {
  const [value, setValue] = useState(props.value);
  const id = useId();
  useEffect(() => setValue(props.value), [props.value]);
  useEffect(() => {
    if (value === props.value) return;
    const t = setTimeout(
      () => navigate(withParams({ [props.name]: value.trim() }), { replace: true }),
      350,
    );
    return () => clearTimeout(t);
  }, [value, props.name, props.value]);
  return (
    <label className="pf-field jobs-filter" htmlFor={id}>
      <span className="pf-field__label">{props.label}</span>
      <input
        id={id}
        className="pf-input"
        type={props.name === "q" ? "search" : "text"}
        value={value}
        placeholder={props.placeholder}
        onChange={(e) => setValue(e.target.value)}
      />
    </label>
  );
}

function SelectFilter(props: {
  name: Filter;
  label: string;
  value: string;
  options: [string, string][];
}) {
  const id = useId();
  return (
    <label className="pf-field jobs-filter" htmlFor={id}>
      <span className="pf-field__label">{props.label}</span>
      <select
        id={id}
        className="pf-input"
        value={props.value}
        onChange={(e) => navigate(withParams({ [props.name]: e.target.value }), { replace: true })}
      >
        {props.options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

interface Row {
  id: string;
  title: string;
  meta: string;
  pay: string | null;
  posted: string | null;
  match: JobMatch | null;
  rank: number | null;
  must: string[];
}

function PostRow({ row, ranked, as }: { row: Row; ranked: boolean; as: string }) {
  const must = row.match
    ? row.match.requirements.filter((r) => r.must).map((r) => ({ name: r.name, ...reachOf(r) }))
    : row.must.map((name) => ({ name, how: null, color: null }));
  return (
    <li>
      <Link
        to={`/jobs/${encodeURIComponent(row.id)}${as ? `?as=${encodeURIComponent(as)}` : ""}`}
        className="jobs-row"
      >
        {ranked && row.rank !== null ? <span className="jobs-row__rank">{row.rank}</span> : null}
        <span className="jobs-row__main">
          <span className="jobs-row__title">{row.title}</span>
          <span className="jobs-row__meta">{row.meta}</span>
          <span className="jobs-row__must">
            {must.map((m) => (
              <span key={m.name} className="jobs-must">
                {m.color ? (
                  <span
                    className="jobs-must__line"
                    style={{ background: m.color }}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="jobs-must__name">{m.name}</span>
                {m.how ? <span className="jobs-must__how">{m.how}</span> : null}
              </span>
            ))}
          </span>
        </span>
        <span className="jobs-row__end">
          {ranked && row.match ? (
            <span className="jobs-row__score">
              <LabelPill label={row.match.label} />
              <span className="jobs-row__n">{row.match.score}</span>
            </span>
          ) : null}
          {row.pay ? <span className="jobs-row__pay">{row.pay}</span> : null}
          {row.posted ? <span className="jobs-row__posted">{row.posted}</span> : null}
        </span>
      </Link>
    </li>
  );
}

function rowOf(item: JobListItem, match: JobMatch | null, rank: number | null): Row {
  return {
    id: item.id,
    title: item.title,
    meta: jobMeta(item),
    pay: payLine({
      min: item.budget_min,
      max: item.budget_max,
      unit: item.budget_unit,
      currency: item.currency,
    }),
    posted: postedLine(item.posted_at),
    match,
    rank,
    must: item.must,
  };
}

/** "Learning AWS would make you a match for 25 more jobs. Microsoft Azure would open 20." */
function openersLine(result: ReverseResult): string | null {
  const [first, second] = result.openers;
  if (!first) return null;
  const more = (n: number) => `${n} more ${n === 1 ? "job" : "jobs"}`;
  return `Learning ${first.skill.name} would make you a match for ${more(first.jobs.length)}.${
    second ? ` ${second.skill.name} would open ${second.jobs.length}.` : ""
  }`;
}

export function Jobs() {
  const { query } = useLocation();
  const personas = useApi<Personas>("/api/personas");
  const people = personas.state === "ready" ? personas.data : null;
  const as = query.has("as") ? (query.get("as") ?? "") : DEFAULT_SUBJECT.find_work;
  const ranked = Boolean(as) && query.get("order") !== "newest";
  const values = Object.fromEntries(FILTERS.map((f) => [f, query.get(f) ?? ""])) as Record<
    Filter,
    string
  >;
  const filtered = FILTERS.some((f) => values[f]);
  const params = new URLSearchParams({ limit: "1000" });
  for (const f of FILTERS) if (values[f]) params.set(f, values[f]);
  const list = useApi<JobList>(`/api/jobs?${params.toString()}`);
  const reach = useApi<ReverseResult>(
    as ? `/api/builders/${encodeURIComponent(as)}/jobs?limit=200` : null,
  );
  // How many rows show; a new list (another person, order or filter) starts from one page again.
  const listKey = `${as}|${ranked}|${params.toString()}`;
  const [paging, setPaging] = useState({ key: listKey, n: PAGE });
  const shown = paging.key === listKey ? paging.n : PAGE;
  const whoId = useId();

  const who = people?.builders.find((b) => b.id === as);
  const firstName = who?.name.split(" ")[0] ?? "you";
  const items = list.state === "ready" ? list.data.jobs : [];
  const byId = new Map(items.map((j) => [j.id, j]));
  const matches = reach.state === "ready" ? reach.data.results : [];
  const matchOf = new Map(matches.map((m) => [m.job.id, m]));
  const rows: Row[] = ranked
    ? matches.flatMap((m, i) => {
        const item = byId.get(m.job.id);
        return item ? [rowOf(item, m, i + 1)] : [];
      })
    : items.map((item) => rowOf(item, matchOf.get(item.id) ?? null, null));

  let countLine = "";
  if (list.state === "ready") {
    const total = list.data.total;
    if (ranked && reach.state === "ready") {
      countLine = filtered
        ? `${rows.length} of the ${reach.data.total} posts that reach your skills match these filters`
        : `${reach.data.total} posts reach your skills, of ${total} on Pathfit`;
    } else if (!ranked) {
      countLine = filtered ? `${total} posts match these filters` : `${total} posts on Pathfit`;
    }
  }
  const openers = ranked && reach.state === "ready" ? openersLine(reach.data) : null;
  const loading = list.state === "loading" || (ranked && reach.state === "loading");
  const failure =
    list.state === "error" ? list.error : ranked && reach.state === "error" ? reach.error : null;
  const options = [
    ...whoOptions("find_work", people).map((o) => [o.id, o.label] as [string, string]),
    ["", "Someone else (no ranking)"] as [string, string],
  ];

  return (
    <main className="page jobs-page">
      <div className="jobs-head">
        <div className="page-head">
          <h1 className="page-title">Jobs on Pathfit</h1>
          <p className="page-lead">
            Every post companies have made here. Pick who you are, and each post shows how your work
            reaches its must-haves.
          </p>
        </div>
        <label className="pf-field jobs-who" htmlFor={whoId}>
          <span className="pf-field__label">You are</span>
          <select
            id={whoId}
            className="pf-input jobs-who__select"
            value={as}
            onChange={(e) =>
              navigate(withParams({ as: e.target.value, order: null }), { replace: true })
            }
          >
            {people === null && as ? <option value={as}>{as}</option> : null}
            {options.map(([id, label]) => (
              <option key={id || "none"} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section aria-label="Filter posts" className="jobs-filters">
        <TextFilter
          name="q"
          label="Words in the post"
          placeholder="data engineer"
          value={values.q}
        />
        <TextFilter name="skill" label="Skill" placeholder="ClickHouse" value={values.skill} />
        <TextFilter name="city" label="City" placeholder="Berlin" value={values.city} />
        <SelectFilter
          name="remote"
          label="Where"
          value={values.remote}
          options={[
            ["", "Anywhere"],
            ["remote", "Remote"],
            ["hybrid", "Hybrid"],
            ["onsite", "On site"],
          ]}
        />
        <SelectFilter
          name="seniority"
          label="Level"
          value={values.seniority}
          options={[
            ["", "Any level"],
            ["junior", "Junior"],
            ["mid", "Mid"],
            ["senior", "Senior"],
            ["staff", "Staff"],
            ["principal", "Principal"],
          ]}
        />
      </section>

      <div className="jobs-bar">
        {as ? (
          <div role="tablist" aria-label="Order" className="segmented">
            <button
              type="button"
              role="tab"
              aria-selected={ranked}
              className="segmented__item"
              onClick={() => navigate(withParams({ order: null }), { replace: true })}
            >
              Ranked for {firstName}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!ranked}
              className="segmented__item"
              onClick={() => navigate(withParams({ order: "newest" }), { replace: true })}
            >
              Newest first
            </button>
          </div>
        ) : (
          <span />
        )}
        <span className="jobs-count" aria-live="polite">
          {countLine}
        </span>
      </div>

      {openers ? (
        <p className="jobs-openers">
          <span className="jobs-openers__dot" aria-hidden="true" />
          {openers}
        </p>
      ) : null}

      {failure ? <Notice kind="error" code={failure.code} /> : null}
      {loading ? <Notice kind="loading" title="Reading the posts" /> : null}
      {!loading && !failure && rows.length === 0 ? (
        <Notice
          kind="empty"
          title={ranked ? "None of these posts reach your skills" : "No posts match these filters"}
        >
          {ranked ? "Try Newest first to see every post." : "Clear a filter to see more."}
        </Notice>
      ) : null}

      {rows.length > 0 ? (
        <ol aria-label="Posts" className="jobs-list">
          {rows.slice(0, shown).map((row) => (
            <PostRow key={row.id} row={row} ranked={ranked} as={as} />
          ))}
        </ol>
      ) : null}
      {rows.length > shown ? (
        <button
          type="button"
          className="pf-btn pf-btn--quiet jobs-more"
          onClick={() => setPaging({ key: listKey, n: shown + PAGE })}
        >
          Show more posts
        </button>
      ) : null}
    </main>
  );
}
