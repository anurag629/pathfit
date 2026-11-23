// P12.T09: one post as people read it (no key needed): the company, the role, what you'll do, the
// benefits and the requirements, and, for the builder you are, how your work reaches each
// must-have. "Ask about this job" opens the find-work chat on it; "Find builders in chat" opens the
// company's hiring chat on it, which searches (D-059).
import type {
  ExplainView,
  JobView,
  MatchResult,
  RequirementMatch,
  ReverseResult,
} from "@pathfit/contracts";
import { useApi } from "../api.ts";
import { keyFirst, leaveFirst, newChatHref } from "../chat/handoff.ts";
import { DEFAULT_SUBJECT } from "../chat/lanes.ts";
import { Notice } from "../ds/notice.tsx";
import { LabelPill, RequirementChip } from "../ds/parts.tsx";
import { payLine, postedLine, reachOf, whereWord } from "../jobs.ts";
import { Link, navigate, useLocation } from "../router.tsx";
import { ordinal } from "../routes.ts";
import { useSettings } from "../shell.tsx";

const SIZE_WORDS: Record<string, string> = {
  "11-50": "11 to 50 people",
  "51-200": "51 to 200 people",
  "201-1000": "201 to 1,000 people",
  "1000+": "over 1,000 people",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2025-03" to "Mar 2025". */
function month(ym: string): string {
  const [y, m] = ym.split("-");
  return `${MONTHS[Number(m) - 1] ?? ""} ${y}`.trim();
}

/** What backs one requirement for this builder, in a line, and the ink it reads in. */
export function fitNote(
  r: RequirementMatch,
  m: Pick<MatchResult, "nearMisses">,
  name: string,
): { note: string; ink: string } {
  if (r.tier === "missing") return { note: `Not on ${name}'s profile`, ink: "var(--ink-muted)" };
  if (r.tier === "near_miss") {
    const near = m.nearMisses.find((n) => n.missing.key === r.key)?.text;
    return { note: near ?? "One skill away", ink: "var(--line-near)" };
  }
  const ev = r.evidence[0];
  const own = ev?.src.startsWith("exec:") ?? false;
  if (r.claim && r.claim.level < r.minLevel) {
    return {
      note: `Level ${r.claim.level}; the role asks for ${r.minLevel}.${own ? ` From ${name}'s own chat.` : ""}`,
      ink: "var(--line-near)",
    };
  }
  if (ev) {
    const when = `${month(ev.from)} to ${ev.to ? month(ev.to) : "now"}`;
    return {
      note: `${ev.title}, ${when}${own ? `, from ${name}'s own chat` : ""}`,
      ink: own ? "var(--line-session)" : "var(--ink-muted)",
    };
  }
  if (r.claim) {
    return {
      note: `Level ${r.claim.level}, ${r.claim.years} years on the profile`,
      ink: "var(--ink-muted)",
    };
  }
  return { note: "On the profile", ink: "var(--ink-muted)" };
}

function Fit(props: { job: string; as: string; title: string; company: string }) {
  const explain = useApi<ExplainView>(
    `/api/explain?job=${encodeURIComponent(props.job)}&builder=${encodeURIComponent(props.as)}`,
  );
  const reach = useApi<ReverseResult>(
    `/api/builders/${encodeURIComponent(props.as)}/jobs?limit=200`,
  );
  const { settings } = useSettings();
  if (explain.state === "error") return <Notice kind="error" code={explain.error.code} />;
  if (explain.state === "loading") return <Notice kind="loading" title="Reading your fit" />;
  const m = explain.data.result;
  const first = m.builder.name.split(" ")[0] ?? m.builder.name;
  const index =
    reach.state === "ready" ? reach.data.results.findIndex((r) => r.job.id === props.job) : -1;
  const rankLine =
    reach.state !== "ready"
      ? null
      : index >= 0
        ? `${ordinal(index + 1)} of the ${reach.data.total} posts that reach ${first}`
        : `Not among the ${reach.data.total} posts that reach ${first}`;
  const apply = () => {
    const href = newChatHref("find_work", props.as);
    leaveFirst(
      "find_work",
      props.as,
      null,
      `I'd like to apply to the ${props.title} post at ${props.company} (${props.job}).`,
    );
    navigate(settings?.hasKey ? href : `/settings?next=${encodeURIComponent(href)}`);
  };
  return (
    <section aria-label="Your fit" className="job-fit">
      <div className="job-fit__head">
        <div className="job-fit__who">
          <span className="pf-eyebrow">For {m.builder.name}</span>
          <span className="job-fit__label">
            <LabelPill label={m.label} />
            {rankLine ? <span className="job-fit__rank">{rankLine}</span> : null}
          </span>
        </div>
        <span className="job-fit__score">{m.score}</span>
      </div>
      <ul className="job-fit__list">
        {[...m.requirements]
          .sort((a, b) => Number(b.must) - Number(a.must) || b.weight - a.weight)
          .map((r) => {
            const reachTo = reachOf(r);
            const fit = fitNote(r, m, first);
            return (
              <li key={r.key} className="job-fit__item">
                <span
                  className="job-fit__line"
                  style={{ background: reachTo.color }}
                  aria-hidden="true"
                />
                <span className="job-fit__text">
                  <span>
                    <strong>{r.name}</strong> <span className="job-fit__how">{reachTo.how}</span>
                  </span>
                  <span className="job-fit__note" style={{ color: fit.ink }}>
                    {fit.note}
                  </span>
                </span>
              </li>
            );
          })}
      </ul>
      <button type="button" className="pf-btn pf-btn--quiet" onClick={apply}>
        Apply in chat
      </button>
    </section>
  );
}

export function Job() {
  const { path, query } = useLocation();
  const id = decodeURIComponent(path.slice("/jobs/".length));
  const as = query.has("as") ? (query.get("as") ?? "") : DEFAULT_SUBJECT.find_work;
  const job = useApi<JobView>(`/api/jobs/${encodeURIComponent(id)}`);
  const { settings } = useSettings();
  const back = `/jobs${as !== DEFAULT_SUBJECT.find_work ? `?as=${encodeURIComponent(as)}` : ""}`;

  if (job.state === "error") {
    return (
      <main className="page">
        <Link to={back} className="job-back">
          All jobs
        </Link>
        <Notice kind="error" code={job.error.code} />
      </main>
    );
  }
  if (job.state === "loading") {
    return (
      <main className="page">
        <Notice kind="loading" title="Reading the post" />
      </main>
    );
  }
  const { post, brief } = job.data;
  const hours = brief.timezone?.window ?? [9, 17];
  const overlap = brief.timezone?.minOverlapHours;
  const city = post.city ? `${post.city.name}, ${post.city.country}` : null;
  const where =
    post.remote === "remote" && overlap && post.city
      ? `remote, at least ${overlap} h overlap with ${post.city.name} ${hours[0]} to ${hours[1]}`
      : whereWord(post.remote);
  const posted = postedLine(post.posted_at);
  const meta = [city, where, post.seniority, post.engagement, posted?.toLowerCase()]
    .filter(Boolean)
    .join(" · ");
  const eyebrow = [post.company.name, post.company.industry, SIZE_WORDS[post.company.size ?? ""]]
    .filter(Boolean)
    .join(" · ");
  const pay = payLine(post.budget);
  const ask = () => {
    const subject = as || DEFAULT_SUBJECT.find_work;
    const href = newChatHref("find_work", subject);
    leaveFirst(
      "find_work",
      subject,
      null,
      `Tell me about the ${post.title} post at ${post.company.name} (${post.id}). How do I fit it?`,
    );
    navigate(keyFirst(href, Boolean(settings?.hasKey)));
  };
  const hire = () => {
    const company = post.company.id;
    const href = newChatHref("hiring", company, post.id);
    leaveFirst("hiring", company, post.id, `Find builders for our ${post.title} post.`);
    navigate(keyFirst(href, Boolean(settings?.hasKey)));
  };

  return (
    <main className="page job-page">
      <Link to={back} className="job-back">
        All jobs
      </Link>
      <section aria-label="The post" className="job-head">
        <div className="job-head__main">
          <span className="pf-eyebrow">{eyebrow}</span>
          <h1 className="page-title">{post.title}</h1>
          <p className="job-head__meta">{meta}</p>
        </div>
        <div className="job-head__end">
          {pay ? <span className="job-head__pay">{pay}</span> : null}
          <div className="job-head__actions">
            <button type="button" className="pf-btn pf-btn--primary" onClick={ask}>
              Ask about this job
            </button>
            <button type="button" className="pf-btn pf-btn--quiet" onClick={hire}>
              Find builders in chat
            </button>
          </div>
        </div>
      </section>

      <div className="job-body">
        <article className="job-text">
          {post.company.summary ? (
            <section>
              <h2 className="job-h2">About {post.company.name}</h2>
              <p>{post.company.summary}</p>
            </section>
          ) : null}
          <section>
            <h2 className="job-h2">The role</h2>
            <p>{post.description ?? post.summary}</p>
          </section>
          {post.responsibilities.length > 0 ? (
            <section>
              <h2 className="job-h2">What you'll do</h2>
              <ul className="job-list">
                {post.responsibilities.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {post.benefits.length > 0 ? (
            <section>
              <h2 className="job-h2">Benefits</h2>
              <ul className="job-benefits">
                {post.benefits.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </article>

        <aside className="job-side">
          <section aria-label="Requirements" className="job-reqs">
            <h2 className="job-h2">Requirements</h2>
            <div className="chip-row">
              {post.requirements.map((r) => (
                <RequirementChip
                  key={r.key}
                  name={r.name}
                  must={r.must}
                  weight={r.weight}
                  minLevel={r.minLevel}
                />
              ))}
            </div>
            <span className="job-note">
              A must-have is a line a builder has to reach. The others add to the score.
            </span>
          </section>
          {as ? <Fit job={post.id} as={as} title={post.title} company={post.company.name} /> : null}
        </aside>
      </div>
    </main>
  );
}
