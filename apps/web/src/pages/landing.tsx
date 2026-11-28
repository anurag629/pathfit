// The landing page (D-045): what Pathfit is, the problem with similarity, how a chat becomes
// facts and routes, the three lanes, how Relate is used, and how to run it. The routes, the
// comparison, the counts and the query come from the running server.
import type { CompareView, ExplainView, HealthView, QueryText } from "@pathfit/contracts";
import { type Loaded, useApi } from "../api.ts";
import { keyFirst, leaveFirst, newChatHref } from "../chat/handoff.ts";
import { DEFAULT_SUBJECT } from "../chat/lanes.ts";
import { HERO_JOB, HERO_ROUTES, INES } from "../demo.ts";
import { ChatTurn, ConfirmationCard } from "../ds/chat.tsx";
import { Notice } from "../ds/notice.tsx";
import { QueryFold } from "../ds/query.tsx";
import { Route } from "../ds/route.tsx";
import { RankSlope } from "../ds/slope.tsx";
import { QUERY_NOTES } from "../queries.ts";
import { ARCHIE_SRC, RelateMark } from "../relate-mark.tsx";
import { Link } from "../router.tsx";
import { ordinal, routeOf } from "../routes.ts";
import { useChatEntry, useSettings } from "../shell.tsx";

function count(health: HealthView | null, label: string): string {
  const n = health?.store.labels[label];
  return n === undefined ? "…" : n.toLocaleString("en-US");
}

function HeroRoute({ builder, requirement }: { builder: string; requirement: string }) {
  const why = useApi<ExplainView>(`/api/explain?job=${HERO_JOB}&builder=${builder}`);
  if (why.state === "loading") return <Notice kind="loading" title="Drawing the route" />;
  if (why.state === "error") return <Notice kind="error" code={why.error.code} />;
  const match = why.data.result;
  const req = match.requirements.find((r) => r.key === requirement);
  if (!req) return null;
  return <Route {...routeOf(req, match)} origin={match.builder.name} evidence={[]} />;
}

/** The hero job's search, run in Fernquill's hiring chat (D-059: matching happens in chat). */
function HiringChatLink({ title }: { title: string }) {
  const { settings } = useSettings();
  const company = DEFAULT_SUBJECT.hiring;
  return (
    <Link
      to={keyFirst(newChatHref("hiring", company, HERO_JOB), Boolean(settings?.hasKey))}
      onClick={() =>
        leaveFirst("hiring", company, HERO_JOB, `Find builders for our ${title} post.`)
      }
    >
      Run this search in the hiring chat
    </Link>
  );
}

function Problem({ compare }: { compare: Loaded<CompareView> }) {
  if (compare.state === "loading")
    return <Notice kind="loading" title="Ranking by similarity and by route" />;
  if (compare.state === "error") return <Notice kind="error" code={compare.error.code} />;
  const { vector, top } = compare.data;
  const first = vector[0];
  const winner = top[0];
  const both = vector.filter((v) => v.routeRank !== null && v.routeRank <= top.length).length;
  return (
    <div className="landing-stack">
      <div className="landing-split__text landing-problem">
        <span className="pf-eyebrow">The problem</span>
        <h2 className="landing-h2">Sounding like the job isn't having the skill.</h2>
        <p className="landing-p">
          Ask a vector index for a ClickHouse analytics engineer and it ranks {first?.name ?? "…"}{" "}
          first. {first ? `${first.name.split(" ")[0]}'s` : "That"} summary reads like the job:
          rollups, materialized views, billions of events from Kafka. All of it runs on PostgreSQL,
          and the profile has no ClickHouse at all.
        </p>
        <p className="landing-p">
          Pathfit walks the graph instead. {first?.name.split(" ")[0]} drops to{" "}
          {first?.routeRank ? ordinal(first.routeRank) : "out of the ranking"}, and {winner?.name}{" "}
          comes first. Only {both} of the vector top ten make Pathfit's top ten.
        </p>
        <dl className="landing-stat">
          <div>
            <dt className="pf-eyebrow">By similarity</dt>
            <dd>1st</dd>
          </div>
          <div className="landing-stat__route">
            <dt className="pf-eyebrow">By route</dt>
            <dd>{first?.routeRank ? ordinal(first.routeRank) : "not ranked"}</dd>
          </div>
        </dl>
        <HiringChatLink title={compare.data.brief.title ?? "Senior Analytics Engineer"} />
      </div>
      <div className="landing-slope">
        <RankSlope
          rows={vector.map((v) => ({
            id: v.id,
            name: v.name,
            from: v.rank,
            to: v.routeRank,
            label: v.label,
            why: v.why,
          }))}
          top={top.map((t) => ({ rank: t.rank, name: t.name }))}
          focus={[first?.id ?? "", winner?.id ?? ""]}
          summary={`Vector search ranks ${first?.name} first; by route, ${first?.name} is ${first?.routeRank ? ordinal(first.routeRank) : "not ranked"}. ${winner?.name} is first by route.`}
        />
      </div>
    </div>
  );
}

function ReachQuery({ compare }: { compare: Loaded<CompareView> }) {
  const text = useApi<QueryText>("/api/queries/reach");
  if (text.state !== "ready")
    return text.state === "error" ? <Notice kind="error" code={text.error.code} /> : null;
  const ran =
    compare.state === "ready" ? compare.data.queries.find((q) => q.name === "reach") : undefined;
  const keys =
    compare.state === "ready"
      ? compare.data.brief.requirements.map((r) => `"${r.key}"`).join(", ")
      : "";
  return (
    <QueryFold
      open
      name="reach"
      title="The query behind every route"
      cypher={text.data.cypher}
      note={QUERY_NOTES.reach ?? text.data.comment}
      rows={ran?.rows ?? null}
      ms={ran?.ms ?? null}
      {...(keys ? { params: `$keys = [${keys}]` } : {})}
    />
  );
}

export function Landing() {
  const health = useApi<HealthView>("/api/health");
  const compare = useApi<CompareView>(`/api/jobs/${HERO_JOB}/compare`);
  const h = health.state === "ready" ? health.data : null;
  const entry = useChatEntry();
  // With no key, Settings comes first and then sends you on to the lane you picked (Q-017).
  const laneHref = (lane: string) => keyFirst(`/chat?lane=${lane}`, entry === "/chat");
  return (
    <main className="landing">
      <section className="landing-band" aria-labelledby="hero-title">
        <div className="landing-split landing-split--center">
          <div className="landing-split__text landing-hero">
            <span className="pf-eyebrow">Hiring on a graph · built on Relate</span>
            <h1 id="hero-title" className="landing-h1">
              Every match is a route you can check.
            </h1>
            <p className="landing-lead">
              Builders tell Pathfit about their work in a chat. Companies describe a role. Both
              become facts in one Relate graph, and every match comes with its routes: the skill,
              the project that proves it, and the sentence it came from.
            </p>
            <div className="landing-actions">
              <Link to={entry} className="pf-btn pf-btn--primary landing-cta">
                Start chat
              </Link>
              <Link to="/jobs" className="pf-btn pf-btn--quiet landing-cta">
                Browse jobs
              </Link>
            </div>
            <span className="landing-small">
              Runs on your machine with <code>docker compose up</code>. Chat uses your own OpenAI,
              Gemini or OpenRouter key.
            </span>
          </div>
          <figure className="landing-split__figure landing-card">
            <figcaption className="pf-eyebrow">Two routes to the same job</figcaption>
            {HERO_ROUTES.map((r) => (
              <HeroRoute key={r.builder} builder={r.builder} requirement={r.requirement} />
            ))}
            <p className="landing-card__note">
              Agnieszka reaches Apache Kafka through Kafka Connect, which implies it. Tomasz is one
              skill short of ClickHouse, and the map draws it as a line still under construction.
            </p>
          </figure>
        </div>
      </section>

      <section className="landing-band landing-band--surface" aria-label="The problem">
        <Problem compare={compare} />
      </section>

      <section className="landing-band" aria-labelledby="how-title">
        <div className="landing-stack">
          <div className="landing-intro">
            <span className="pf-eyebrow">How it works</span>
            <h2 id="how-title" className="landing-h2">
              No forms. A conversation, a card, a route.
            </h2>
          </div>
          <ol className="landing-steps">
            <li>
              <span className="landing-step__title">
                <span className="landing-step__n">1</span> · Tell it in your own words
              </span>
              <span className="landing-step__text">
                {INES.name} describes a current project. No skill picker, no dropdowns.
              </span>
              <ChatTurn speaker="user" text={INES.says} />
            </li>
            <li>
              <span className="landing-step__title">
                <span className="landing-step__n">2</span> · Confirm what gets saved
              </span>
              <span className="landing-step__text">
                Pathfit proposes the facts. Nothing reaches the graph until{" "}
                {INES.name.split(" ")[0]} says yes.
              </span>
              <ConfirmationCard
                title={`Update ${INES.name}'s profile?`}
                origin={INES.name}
                stations={INES.stations}
                changes={INES.changes}
                expires="Expires in 30 min"
                sample
              />
            </li>
            <li>
              <span className="landing-step__title">
                <span className="landing-step__n">3</span> · Watch the routes change
              </span>
              <span className="landing-step__text">
                The Fernquill role goes from partial to a match, and the new route says where it
                came from.
              </span>
              <div className="landing-card">
                <Route {...INES.route} origin={INES.name} fresh />
              </div>
            </li>
          </ol>
        </div>
      </section>

      <section className="landing-band landing-band--surface" aria-labelledby="lanes-title">
        <div className="landing-stack">
          <div className="landing-intro">
            <span className="pf-eyebrow">Three chats, one graph</span>
            <h2 id="lanes-title" className="landing-h2">
              Whoever is talking, the same graph answers.
            </h2>
            <p className="landing-p">
              A job posted in a hiring chat becomes a match in a builder's find-work chat, with no
              code joining the two. They share one graph.
            </p>
          </div>
          <div className="landing-lanes">
            <Link to={laneHref("builder")} className="landing-lane">
              <span className="landing-lane__name">Builder</span>
              <span className="landing-lane__text">
                Tell Pathfit what you've built. It proposes profile changes, levels them from dated
                work, and saves only what you confirm.
              </span>
              <span className="landing-lane__go">Start a builder chat</span>
            </Link>
            <Link to={laneHref("hiring")} className="landing-lane">
              <span className="landing-lane__name">Hiring</span>
              <span className="landing-lane__text">
                Describe a role. Pathfit writes the brief, ranks every builder it can reach, and
                explains any of them down to the sentence.
              </span>
              <span className="landing-lane__go">Start a hiring chat</span>
            </Link>
            <Link to={laneHref("find_work")} className="landing-lane">
              <span className="landing-lane__name">Find work</span>
              <span className="landing-lane__text">
                See which jobs fit you, which are one skill away, and which skill would open the
                most doors. Apply from the chat.
              </span>
              <span className="landing-lane__go">Start a find-work chat</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="landing-band" aria-labelledby="relate-title">
        <div className="landing-split">
          <div className="landing-split__text">
            <div className="landing-relate">
              <img
                className="landing-relate__mascot"
                src={ARCHIE_SRC}
                alt="Archie, the Relate mascot, at a laptop"
                width={112}
                height={112}
              />
              <div className="landing-relate__head">
                <a className="landing-relate__mark" href="https://relatedb.ai/">
                  <RelateMark height={24} />
                  <span className="pf-eyebrow">Built on Relate</span>
                </a>
                <h2 id="relate-title" className="landing-h2">
                  The graph is the product.
                </h2>
              </div>
            </div>
            <ul className="landing-list">
              <li>
                One file in the repo holds it all: <code>data/pathfit.rl</code>, with{" "}
                {count(h, "Builder")} builders, {count(h, "Job")} jobs and {count(h, "Skill")}{" "}
                skills.
              </li>
              <li>
                Every fact carries its source. A skill confirmed in chat points back to the sentence
                its builder typed.
              </li>
              <li>
                The agent's own sessions live in the same graph: each turn, each tool call, and what
                it wrote.
              </li>
              <li>
                Matching is Cypher. One query walks aliases, IMPLIES chains and related skills for a
                whole job.
              </li>
            </ul>
            <Link to="/explorer">Open the explorer</Link>
          </div>
          <div className="landing-split__figure landing-card landing-card--query">
            <ReachQuery compare={compare} />
          </div>
        </div>
      </section>

      <section className="landing-run" aria-labelledby="run-title">
        <div className="landing-split landing-split--center">
          <div className="landing-split__text">
            <h2 id="run-title" className="landing-h2">
              Run it on your machine.
            </h2>
            <p className="landing-p landing-run__p">
              One command builds the image, clones the committed graph into a volume and serves the
              app. Put one model key in <code>.env</code>, or add it in Settings, and start a chat.
            </p>
          </div>
          <pre className="landing-run__code">
            {
              "git clone https://github.com/anurag629/pathfit.git\ncd pathfit\ncp .env.example .env   # then add one model key\ndocker compose up\n# then open http://localhost:8787"
            }
          </pre>
        </div>
      </section>
    </main>
  );
}
