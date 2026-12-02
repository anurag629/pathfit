// P12.T09: every post on Pathfit, with no key (P12.AC3). Pick who you are, and the posts that your
// skills reach are ranked for you, each must-have drawn as the line that reaches it; or read them
// newest first. A post made in chat shows here at once (P12.AC4). Narrowing by skill, city or
// level is the find-work chat's job, not a form's (D-059).
import type { JobList, JobListItem, JobMatch, ReverseResult } from "@pathfit/contracts";
import { useId, useState } from "react";
import { useApi } from "../api.ts";
import { chatHref, keyFirst } from "../chat/handoff.ts";
import { DEFAULT_SUBJECT, type Personas, whoOptions } from "../chat/lanes.ts";
import { Notice } from "../ds/notice.tsx";
import { LabelPill } from "../ds/parts.tsx";
import { jobMeta, payLine, postedLine, reachOf } from "../jobs.ts";
import { Link, navigate, useLocation } from "../router.tsx";
import { useSettings } from "../shell.tsx";

const PAGE = 20;

/** The current URL with some parameters changed (an empty value removes one). */
function withParams(changes: Record<string, string | null>): string {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  return url.pathname + url.search;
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
  const list = useApi<JobList>("/api/jobs?limit=1000");
  const reach = useApi<ReverseResult>(
    as ? `/api/builders/${encodeURIComponent(as)}/jobs?limit=200` : null,
  );
  const { settings } = useSettings();
  // "Someone else" has no profile to look for work with, so its chat acts as the default builder.
  const ask = keyFirst(
    chatHref("find_work", as || DEFAULT_SUBJECT.find_work),
    Boolean(settings?.hasKey),
  );
  // How many rows show; a new list (another person or order) starts from one page again.
  const listKey = `${as}|${ranked}`;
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
      countLine = `${reach.data.total} posts reach your skills, of ${total} on Pathfit`;
    } else if (!ranked) {
      countLine = `${total} posts on Pathfit`;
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
            reaches its must-haves. For a skill, a city or a level,{" "}
            <Link to={ask}>ask the find-work chat</Link>.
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
          title={ranked ? "None of these posts reach your skills" : "No posts on Pathfit yet"}
        >
          {ranked
            ? "Try Newest first to see every post."
            : "A company posts one from the hiring chat."}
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
