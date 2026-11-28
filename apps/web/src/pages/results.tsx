// P08.T06 and T08: results for a stored job (?job=) or a chat's brief (?brief=), ranked by route
// with label filters, the selected builder's route map, score and query, and the "vector search
// alone" view that puts similarity and routes side by side (D-047). A chat's cards open this page
// with ?session=, and it links back to that chat; there is no search form (D-059).
import type {
  BriefInput,
  ComparedHit,
  CompareView,
  ExplainView,
  Label,
  MatchesView,
  MatchResult,
  Profile,
  PublicBrief,
  QueryText,
  QueryTrace,
  SearchView,
} from "@pathfit/contracts";
import { useApi } from "../api.ts";
import { briefHref, parseBrief } from "../brief.ts";
import { Notice } from "../ds/notice.tsx";
import { LabelPill, MatchRow, RequirementChip } from "../ds/parts.tsx";
import { QueryFold } from "../ds/query.tsx";
import { Route, RouteMap } from "../ds/route.tsx";
import { RankSlope } from "../ds/slope.tsx";
import { briefEyebrow, PARTS, placeLine, points } from "../format.ts";
import { QUERY_NOTES } from "../queries.ts";
import { Link, navigate, useLocation } from "../router.tsx";
import { ordinal, routeOf, routesOf, stripOf } from "../routes.ts";

const LABEL_ORDER: Label[] = ["strong match", "match", "near miss", "partial"];
const LABEL_TEXT: Record<Label, string> = {
  "strong match": "Strong match",
  match: "Match",
  "near miss": "Near miss",
  partial: "Partial",
};

interface Loaded {
  brief: PublicBrief;
  result: MatchesView["result"];
  queries: QueryTrace[];
  problems?: SearchView["problems"];
}

/** The current URL with some parameters changed (null removes one). */
function withParams(changes: Record<string, string | null>): string {
  const params = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) params.delete(k);
    else params.set(k, v);
  }
  return `/results?${params.toString()}`;
}

/** Where "back" goes: the chat that opened this ranking, or a new hiring chat. */
interface Back {
  to: string;
  text: string;
}

function backOf(session: string | null): Back {
  return session
    ? { to: `/chat/${encodeURIComponent(session)}`, text: "Back to the chat" }
    : { to: "/chat?lane=hiring", text: "Search in the hiring chat" };
}

export function openNode(name: string): void {
  navigate(`/explorer?find=${encodeURIComponent(name)}`);
}

export function openSource(src: string): void {
  navigate(`/replay?exec=${encodeURIComponent(src)}`);
}

function ReachFold({ queries, brief }: { queries: QueryTrace[]; brief: PublicBrief }) {
  const text = useApi<QueryText>("/api/queries/reach");
  if (text.state !== "ready") return null;
  const ran = queries.find((q) => q.name === "reach");
  const keys = brief.requirements.map((r) => `"${r.key}"`).join(", ");
  return (
    <QueryFold
      name="reach"
      title="The Cypher behind these routes"
      cypher={text.data.cypher}
      note={QUERY_NOTES.reach ?? text.data.comment}
      rows={ran?.rows ?? null}
      ms={ran?.ms ?? null}
      params={`$keys = [${keys}]`}
    />
  );
}

/** Who the builder says they are, their certifications, their roles newest first with what they
 * did, and where they studied (P12, Q-008). */
function Background({ id }: { id: string }) {
  const profile = useApi<Profile>(`/api/builders/${encodeURIComponent(id)}`);
  if (profile.state !== "ready") return null;
  const { summary, credentials, roles, education } = profile.data;
  return (
    <>
      {summary ? (
        <section className="results-about" aria-label="About">
          <span className="pf-eyebrow">About</span>
          <p className="results-about__text">"{summary}"</p>
        </section>
      ) : null}
      <section className="results-about" aria-label="Certifications">
        <span className="pf-eyebrow">Certifications</span>
        {credentials.length > 0 ? (
          <ul className="results-certs">
            {credentials.map((c) => (
              <li key={`${c.title}-${c.year ?? ""}`}>
                {c.title}
                {c.issuer || c.year ? (
                  <span className="results-certs__from">
                    {" "}
                    · {[c.issuer, c.year].filter(Boolean).join(", ")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <span className="results-certs__none">None on the profile.</span>
        )}
      </section>
      {roles.length > 0 || education.length > 0 ? (
        <section className="results-career" aria-label="Career">
          <span className="pf-eyebrow">Career</span>
          <ol className="results-career__list">
            {roles.slice(0, 4).map((r) => (
              <li key={r.id}>
                <span className="results-career__role">
                  <strong>{r.title}</strong>, {r.company}
                  <span className="results-career__when">
                    {" "}
                    {r.from} to {r.to ?? "now"}
                  </span>
                </span>
                {r.description ? (
                  <span className="results-career__text">{r.description}</span>
                ) : null}
              </li>
            ))}
          </ol>
          {education.map((e) => (
            <p key={`${e.degree}:${e.school}:${e.from}`} className="results-career__school">
              {[e.degree, e.field].filter(Boolean).join(" in ")}
              {e.degree || e.field ? ", " : ""}
              {e.school}
            </p>
          ))}
        </section>
      ) : null}
    </>
  );
}

function Detail({ match, data }: { match: MatchResult; data: Loaded }) {
  return (
    <section className="results-detail" aria-label={`${match.builder.name}'s routes`}>
      <RouteMap
        builder={match.builder.name}
        job={data.brief.title ?? "Your brief"}
        requirements={routesOf(match)}
        onStation={openNode}
        onSource={openSource}
      />
      <div className="results-detail__card">
        <div className="results-score">
          <div className="results-score__total">
            <span className="pf-eyebrow">Score</span>
            <span className="results-score__n">{match.score}</span>
          </div>
          <dl className="results-score__parts">
            {PARTS.map((p) => (
              <div key={p.key}>
                <dt className="pf-eyebrow">
                  {p.label} {p.weight}
                </dt>
                <dd className={match.parts[p.key] === 0 ? "results-score__zero" : undefined}>
                  {points(match.parts[p.key], p.weight)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="results-place">{placeLine(match, data.brief)}</p>
        {match.flags.length > 0 ? (
          <ul className="results-flags">
            {match.flags.map((f) => (
              <li key={f.kind + f.text}>{f.text}</li>
            ))}
          </ul>
        ) : null}
        {match.label === "near miss" ? (
          <p className="results-place">
            A near miss never counts as a match: a must-have is one skill away, so{" "}
            {match.builder.name.split(" ")[0]} ranks after every full match.
          </p>
        ) : null}
        <Background id={match.builder.id} />
        <ReachFold queries={data.queries} brief={data.brief} />
        <Link to={`/explorer?node=${encodeURIComponent(`Builder:${match.builder.id}`)}`}>
          Open {match.builder.name} in the explorer
        </Link>
      </div>
    </section>
  );
}

function RankedList({ data, label, limit }: { data: Loaded; label: Label | null; limit: number }) {
  const { query } = useLocation();
  const { result } = data;
  const selected = query.get("b") ?? result.results[0]?.builder.id ?? null;
  const shown = label ? result.labels[label] : result.total;
  const onPage = result.results.find((r) => r.builder.id === selected);
  // A link can name a builder past this page (Tomasz is 79th); read their routes on their own.
  const job = data.brief.job ?? null;
  const offPage = useApi<ExplainView>(
    !onPage && selected && job
      ? `/api/explain?job=${encodeURIComponent(job)}&builder=${encodeURIComponent(selected)}`
      : null,
  );
  const match = onPage ?? (offPage.state === "ready" ? offPage.data.result : result.results[0]);
  return (
    <div className="results-main">
      <section className="results-list" aria-label="Ranked builders">
        <span className="results-stats">
          <strong>{result.total} ranked</strong> from {result.recall.candidates} recalled (by skill{" "}
          {result.recall.skills}, by vector {result.recall.vector}, by text {result.recall.text}) ·{" "}
          {result.tookMs} ms
        </span>
        <nav aria-label="Filter by label" className="label-filters">
          <Link
            to={withParams({ label: null, b: null, n: null })}
            aria-current={label === null ? "page" : undefined}
            className="label-filter"
          >
            All <span>{result.total}</span>
          </Link>
          {LABEL_ORDER.map((l) => (
            <Link
              key={l}
              to={withParams({ label: l, b: null, n: null })}
              aria-current={label === l ? "page" : undefined}
              className={`label-filter label-filter--${l.replace(" ", "-")}`}
            >
              {LABEL_TEXT[l]} <span>{result.labels[l]}</span>
            </Link>
          ))}
        </nav>
        {label === "near miss" ? (
          <p className="results-stats">
            Each is one skill short of a must-have, so all of them rank after the{" "}
            {result.labels["strong match"] + result.labels.match} full matches.
          </p>
        ) : null}
        {result.results.length === 0 ? (
          <Notice kind="empty" title="No builder here">
            <p className="pf-notice__hint">
              Nobody in this ranking carries this label. Try another filter.
            </p>
          </Notice>
        ) : null}
        {result.results.map((r) => (
          <MatchRow
            key={r.builder.id}
            rank={r.rank}
            builder={r.builder}
            label={r.label}
            score={r.score}
            must={stripOf(r)}
            overlapHours={r.place.overlapHours}
            flags={r.flags.map((f) => f.text)}
            nearMisses={r.nearMisses.filter((n) => n.must).map((n) => n.text)}
            selected={r.builder.id === match?.builder.id}
            onSelect={() => navigate(withParams({ b: r.builder.id }), { replace: true })}
          />
        ))}
        {result.results.length < shown && limit < 200 ? (
          <Link
            to={withParams({ n: String(Math.min(limit + 20, 200)) })}
            className="pf-btn pf-btn--quiet results-more"
          >
            Show {Math.min(20, shown - result.results.length)} more
          </Link>
        ) : null}
      </section>
      {match ? <Detail match={match} data={data} /> : null}
    </div>
  );
}

function TopHitCard({ hit, job }: { hit: ComparedHit; job: string | null }) {
  const profile = useApi<Profile>(`/api/builders/${encodeURIComponent(hit.id)}`);
  const why = useApi<ExplainView>(
    job
      ? `/api/explain?job=${encodeURIComponent(job)}&builder=${encodeURIComponent(hit.id)}`
      : null,
  );
  const first = hit.name.split(" ")[0];
  return (
    <aside className="results-aside" aria-label={hit.name}>
      <div className="results-aside__card">
        <span className="pf-eyebrow">Why {first} is first by similarity</span>
        <div className="results-aside__who">
          <span className="results-aside__name">{hit.name}</span>
          <span className="results-aside__meta">{hit.headline}</span>
        </div>
        {profile.state === "ready" && profile.data.summary ? (
          <blockquote className="results-quote">"{profile.data.summary}"</blockquote>
        ) : null}
        <p className="results-aside__note">
          {first}'s own summary. It reads like the job, so its embedding scores {hit.score}, the
          highest of any builder.
        </p>
      </div>
      <div className="results-aside__card">
        <div className="results-aside__row">
          <span className="pf-eyebrow">
            Why {first} is {hit.routeRank ? ordinal(hit.routeRank) : "not ranked"} by route
          </span>
          {hit.label ? <LabelPill label={hit.label} /> : null}
        </div>
        {why.state === "ready"
          ? why.data.result.requirements
              .filter((r) => r.must)
              .map((r) => (
                <Route key={r.key} {...routeOf(r, why.data.result)} compact onStation={openNode} />
              ))
          : null}
        {hit.why ? (
          <p className="results-aside__note">
            What holds {first} back: {hit.why}.
          </p>
        ) : null}
        <Link to={`/explorer?node=${encodeURIComponent(`Builder:${hit.id}`)}`}>
          Open {first} in the explorer
        </Link>
      </div>
    </aside>
  );
}

function VectorView({
  vector,
  top,
  queries,
  job,
}: {
  vector: ComparedHit[];
  top: { rank: number; name: string }[];
  queries: QueryTrace[];
  job: string | null;
}) {
  const text = useApi<QueryText>("/api/queries/recall_vector");
  const ran = queries.find((q) => q.name === "recall_vector");
  const both = vector.filter((v) => v.routeRank !== null && v.routeRank <= top.length).length;
  const first = vector[0];
  const winner = top[0];
  return (
    <div className="results-main">
      <section className="results-vector" aria-labelledby="slope-title">
        <div className="results-vector__head">
          <h2 id="slope-title" className="results-h2">
            Similarity ranks the text. Routes rank the skills.
          </h2>
          <p className="results-stats">
            The ten builders whose profiles sit nearest the job's text, and where each one lands
            when Pathfit ranks by route. {both} of them make Pathfit's top ten.
          </p>
        </div>
        <RankSlope
          rows={vector.map((v) => ({
            id: v.id,
            name: v.name,
            from: v.rank,
            to: v.routeRank,
            label: v.label,
            why: v.why,
          }))}
          top={top}
          focus={[first?.id ?? "", vector.find((v) => v.routeRank === 1)?.id ?? ""]}
          summary={`Vector search ranks ${first?.name} first; by route, ${first?.name} is ${first?.routeRank ? ordinal(first.routeRank) : "not ranked"}. ${winner?.name} is first by route.`}
        />
        {text.state === "ready" ? (
          <QueryFold
            name="recall_vector"
            title="The Cypher behind the left column"
            cypher={text.data.cypher}
            note={`${QUERY_NOTES.recall_vector} Pathfit also recalls by skill and by text, then ranks every candidate by route.`}
            rows={ran?.rows ?? null}
            ms={ran?.ms ?? null}
            params="$vector = the job's text through MiniLM (384 numbers), $k = 10"
          />
        ) : null}
      </section>
      {first ? <TopHitCard hit={first} job={job} /> : null}
    </div>
  );
}

function BriefBar({
  brief,
  view,
  back,
}: {
  brief: PublicBrief;
  view: "route" | "vector";
  back: Back;
}) {
  return (
    <section className="results-brief" aria-label="The brief">
      <div className="results-brief__title">
        <span className="pf-eyebrow">{briefEyebrow(brief)}</span>
        <h1 className="results-h1">{brief.title ?? "Your brief"}</h1>
      </div>
      <div className="chip-row">
        {brief.requirements.map((r) => (
          <RequirementChip
            key={r.key}
            name={r.name}
            must={r.must}
            weight={r.weight}
            minLevel={r.minLevel}
          />
        ))}
      </div>
      <Link to={back.to} className="results-edit">
        {back.text}
      </Link>
      <nav aria-label="Ranking" className="segmented segmented--dark results-toggle">
        <Link
          to={withParams({ view: null, b: null })}
          aria-current={view === "route" ? "page" : undefined}
          className="segmented__item"
        >
          Ranked by route
        </Link>
        <Link
          to={withParams({ view: "vector", b: null })}
          aria-current={view === "vector" ? "page" : undefined}
          className="segmented__item"
        >
          Vector search alone
        </Link>
      </nav>
    </section>
  );
}

function Problems({
  problems,
  input,
  session,
}: {
  problems: NonNullable<SearchView["problems"]>;
  input: BriefInput;
  session: string | null;
}) {
  if (problems.length === 0) return null;
  const fix = (from: string, to: string): string =>
    briefHref(
      {
        ...input,
        requirements: (input.requirements ?? []).map((r) =>
          r.skill === from ? { ...r, skill: to } : r,
        ),
      },
      session,
    );
  return (
    <div className="results-problems">
      {problems.map((p) => (
        <Notice key={p.field + p.value} kind="empty" title={p.message}>
          {p.suggestions.length > 0 ? (
            <p className="pf-notice__hint">
              Did you mean{" "}
              {p.suggestions.map((s, i) => (
                <span key={s}>
                  {i > 0 ? ", " : ""}
                  <Link to={fix(p.value, s)}>{s}</Link>
                </span>
              ))}
              ?
            </p>
          ) : null}
        </Notice>
      ))}
    </div>
  );
}

function labelOf(value: string | null): Label | null {
  return value && (LABEL_ORDER as string[]).includes(value) ? (value as Label) : null;
}

export function Results() {
  const { query } = useLocation();
  const job = query.get("job");
  const input = parseBrief(query.get("brief"));
  const back = backOf(query.get("session"));
  const view = query.get("view") === "vector" ? "vector" : "route";
  const label = labelOf(query.get("label"));
  const limit = Math.min(Math.max(Number(query.get("n") ?? 20) || 20, 1), 200);

  const labelPart = label ? `&label=${encodeURIComponent(label)}` : "";
  const jobRoute = useApi<MatchesView>(
    job && view === "route"
      ? `/api/jobs/${encodeURIComponent(job)}/matches?limit=${limit}${labelPart}`
      : null,
  );
  const jobCompare = useApi<CompareView>(
    job && view === "vector" ? `/api/jobs/${encodeURIComponent(job)}/compare` : null,
  );
  const typed = useApi<SearchView>(
    !job && input ? "/api/search" : null,
    !job && input
      ? {
          brief: input,
          ...(view === "vector"
            ? { limit: 10, compare: true }
            : { limit: Math.min(limit, 100), ...(label ? { label } : {}) }),
        }
      : undefined,
  );

  if (!job && !input) {
    return (
      <main className="page">
        <Notice
          kind="empty"
          title="Nothing to rank yet"
          action={<Link to={back.to}>{back.text}</Link>}
        />
      </main>
    );
  }
  const loaded = job ? (view === "route" ? jobRoute : jobCompare) : typed;
  if (loaded.state === "loading") {
    return (
      <main className="page">
        <Notice kind="loading" title="Ranking builders by route">
          <p className="pf-notice__hint">
            Recalling by skill, vector and text, then walking each route.
          </p>
        </Notice>
      </main>
    );
  }
  if (loaded.state === "error") {
    return (
      <main className="page">
        <Notice
          kind="error"
          code={loaded.error.code}
          action={<Link to={back.to}>{back.text}</Link>}
        />
      </main>
    );
  }
  const data = loaded.data as MatchesView | CompareView | SearchView;
  const brief = data.brief;

  return (
    <main className="results">
      <BriefBar brief={brief} view={view} back={back} />
      {"problems" in data && input ? (
        <Problems problems={data.problems} input={input} session={query.get("session")} />
      ) : null}
      {view === "vector" ? (
        "top" in data ? (
          <VectorView
            vector={data.vector}
            top={data.top.map((t) => ({ rank: t.rank, name: t.name }))}
            queries={data.queries}
            job={job}
          />
        ) : "vector" in data && data.vector ? (
          <VectorView
            vector={data.vector}
            top={data.result.results.map((r) => ({ rank: r.rank, name: r.builder.name }))}
            queries={data.queries}
            job={null}
          />
        ) : (
          <div className="page">
            <Notice kind="empty" title="No vector search for this brief">
              <p className="pf-notice__hint">
                Add a few words about the role, so there's text to search by meaning.
              </p>
            </Notice>
          </div>
        )
      ) : "result" in data ? (
        data.result.total === 0 && !label ? (
          <div className="page">
            <Notice
              kind="empty"
              title="No builder reaches this brief"
              action={<Link to={back.to}>{back.text}</Link>}
            >
              <p className="pf-notice__hint">
                Nobody holds a skill that reaches a must-have, even one step away. Ask the hiring
                chat to make a must-have a nice-to-have, or to add a related skill.
              </p>
            </Notice>
          </div>
        ) : (
          <RankedList data={data} label={label} limit={limit} />
        )
      ) : null}
    </main>
  );
}
