// P07.T07: plain sentences from the facts. Nothing here is written by a model; every number in a
// sentence comes from the graph.

/** "No Apache Kafka, but RabbitMQ in 2 projects. One skill away." */
export function nearMissText(
  missing: string,
  have: string,
  projects: number,
  roles: number,
  oneAway: boolean,
): string {
  const backing =
    projects > 0
      ? `${have} in ${projects} ${projects === 1 ? "project" : "projects"}`
      : roles > 0
        ? `${have} in ${roles} ${roles === 1 ? "role" : "roles"}`
        : `lists ${have}`;
  return `No ${missing}, but ${backing}.${oneAway ? " One skill away." : ""}`;
}

/** "Learning Apache Kafka would make you a match for 3 more jobs. You have RabbitMQ." */
export function openerText(skill: string, jobs: number, have: string[]): string {
  const more = `${jobs} more ${jobs === 1 ? "job" : "jobs"}`;
  const neighbours =
    have.length === 0
      ? ""
      : ` You have ${have.length === 1 ? have[0] : `${have.slice(0, -1).join(", ")} and ${have.at(-1)}`}.`;
  return `Learning ${skill} would make you a match for ${more}.${neighbours}`;
}

/** Hours with at most one decimal: 4, 5.5. */
export function hours(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Thousands with commas: 1,240. */
export function km(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}
