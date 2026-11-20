// P08.T11: every empty, loading and error state on one page, as the approved States screen shows
// them (D-047). It isn't in the nav: it is the reference the browser check and the screenshots for
// AC3 and AC4 use.
import { ERRORS, Notice, type ShownCode } from "../ds/notice.tsx";

/** The design's order first, then every other code the UI knows. */
const DESIGN_ORDER: ShownCode[] = [
  "no_key",
  "no_chat",
  "busy",
  "not_found",
  "unknown_session",
  "bad_request",
  "unknown_lane",
  "payload_mismatch",
  "not_pending",
  "bad_state",
  "provider",
  "no_recording",
  "store_shutting_down",
  "network",
  "internal",
];

export const SHOWN_CODES: ShownCode[] = [
  ...DESIGN_ORDER,
  ...(Object.keys(ERRORS) as ShownCode[]).filter((c) => !DESIGN_ORDER.includes(c)),
];

export function States() {
  return (
    <main className="page states">
      <div className="page-head">
        <h1 className="page-title">States and errors</h1>
        <p className="page-lead">
          Every code the server can send has a plain title and a next step, so no screen is ever
          blank. The code stays visible in small type for bug reports.
        </p>
      </div>
      <section aria-labelledby="states-empty" className="states__section">
        <h2 id="states-empty" className="states__title">
          Empty and loading
        </h2>
        <div className="states__grid">
          <Notice kind="empty" title="No builder reaches this brief">
            <p className="pf-notice__hint">
              Nobody holds a skill that reaches a must-have, even one step away. Make a must-have a
              nice-to-have, or add a related skill.
            </p>
          </Notice>
          <Notice kind="empty" title="Pick a node to explore">
            <p className="pf-notice__hint">
              Search for a builder, skill or job above, or open one from a route. The explorer
              starts from there.
            </p>
          </Notice>
          <Notice kind="loading" title="Ranking builders by route">
            <p className="pf-notice__hint">
              Recalling by skill, vector and text, then walking each route.
            </p>
          </Notice>
          <Notice kind="loading" title="Pathfit is working">
            <p className="pf-notice__hint">
              Tool calls appear as they run. Stop ends the turn; nothing is saved without a
              confirmed card.
            </p>
          </Notice>
        </div>
      </section>
      <section aria-labelledby="states-errors" className="states__section">
        <h2 id="states-errors" className="states__title">
          Every error code
        </h2>
        <div className="states__grid">
          {SHOWN_CODES.map((code) => (
            <Notice key={code} kind="error" code={code} />
          ))}
        </div>
      </section>
    </main>
  );
}
