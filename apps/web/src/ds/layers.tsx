// The explorer's layer toggle and legend, ported from the design system (D-047). The layers are
// the domain graph, provenance (the source behind each fact) and the agent's own session; the
// legend draws each node and line the way the canvas does.

export interface LayerToggleProps {
  layers: { id: "domain" | "provenance" | "session"; label: string; on: boolean }[];
  onToggle?: (id: "domain" | "provenance" | "session") => void;
}

export function LayerToggle(props: LayerToggleProps) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a toggle group of pressed buttons, not a form fieldset.
    <div className="pf-layers" role="group" aria-label="Layers">
      {props.layers.map((l) => (
        <button
          key={l.id}
          type="button"
          className={`pf-layers__btn pf-layers__btn--${l.id}`}
          aria-pressed={l.on}
          onClick={props.onToggle ? () => props.onToggle?.(l.id) : undefined}
        >
          <span className="pf-layers__dot" aria-hidden="true" />
          {l.label}
        </button>
      ))}
    </div>
  );
}

const LEGEND: [kind: "node" | "edge", id: string, text: string][] = [
  ["node", "builder", "Builder"],
  ["node", "skill", "Skill"],
  ["node", "job", "Job"],
  ["node", "evidence", "Project or role"],
  ["node", "place", "Company, city"],
  ["node", "session", "Agent session"],
  ["node", "source", "Source"],
  ["edge", "held", "HAS_SKILL, USES"],
  ["edge", "implies", "IMPLIES"],
  ["edge", "near", "RELATED_TO"],
  ["edge", "source", "src (provenance)"],
];

export function ExplorerLegend() {
  return (
    <ul className="pf-legend" aria-label="Legend">
      {LEGEND.map(([kind, id, text]) => (
        <li key={`${kind}-${id}`}>
          <span className={`pf-legend__${kind} pf-legend__${kind}--${id}`} aria-hidden="true" />
          {text}
        </li>
      ))}
    </ul>
  );
}
