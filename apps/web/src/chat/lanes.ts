// The chat lanes as the picker and the chat show them, the personas to act as (D-034), and a
// first message to try in each.
import type { LaneId } from "@pathfit/contracts";
import { INES } from "../demo.ts";

export interface Personas {
  builders: { id: string; name: string; headline: string; city: string; country: string }[];
  companies: {
    id: string;
    name: string;
    city: string | null;
    jobs: { id: string; title: string }[];
  }[];
}

export const LANE_INFO: Record<LaneId, { name: string; text: string; tools: string }> = {
  builder: {
    name: "Builder",
    text: "Tell Pathfit what you have built. It proposes profile changes and saves only what you confirm.",
    tools: "read_profile, propose_profile_changes",
  },
  hiring: {
    name: "Hiring",
    text: "Describe a role. Pathfit writes the brief, ranks builders and explains any of them.",
    tools: "parse_job_description, update_brief, search_candidates, explain_candidate, propose_job",
  },
  find_work: {
    name: "Find work",
    text: "See the jobs that fit you, the ones one skill away, and apply from the chat.",
    tools: "read_profile, find_jobs, read_job, apply_to_job",
  },
};

export const LANE_ORDER: LaneId[] = ["builder", "hiring", "find_work"];

/** The persona each lane starts as: Inês for the builder lanes, Fernquill for hiring. */
export const DEFAULT_SUBJECT: Record<LaneId, string> = {
  builder: "h-ines",
  hiring: "h-c-fernquill",
  find_work: "h-ines",
};

export function laneOf(raw: string | null | undefined): LaneId {
  return raw === "hiring" || raw === "find_work" ? raw : "builder";
}

/** Whether a lane can start as someone new (find work needs a profile to rank jobs for). */
export function allowsNew(lane: LaneId): boolean {
  return lane !== "find_work";
}

export interface WhoOption {
  id: string;
  label: string;
}

export function whoOptions(lane: LaneId, personas: Personas | null): WhoOption[] {
  if (lane === "hiring") {
    return [
      ...(personas?.companies ?? []).map((c) => ({
        id: c.id,
        label: c.city ? `${c.name} · ${c.city}` : c.name,
      })),
      { id: "", label: "A new company" },
    ];
  }
  const builders = (personas?.builders ?? []).map((b) => ({
    id: b.id,
    label: `${b.name} · ${b.headline.split(" · ")[0]}, ${b.city}`,
  }));
  return allowsNew(lane)
    ? [...builders, { id: "", label: "A new builder, from nothing" }]
    : builders;
}

/** A first message that shows the lane off for this persona. */
export function suggestion(lane: LaneId, subject: string, personas: Personas | null): string {
  if (lane === "find_work") return "Which jobs fit me?";
  if (lane === "hiring") {
    const job = personas?.companies.find((c) => c.id === subject)?.jobs[0];
    return job
      ? `Let's find people for our ${job.title} role.`
      : "We're a 40-person fintech in Dublin. We need a senior Go engineer who knows Kafka.";
  }
  if (subject === "h-ines") return INES.says;
  if (!subject) {
    return "I'm Rui Almada, a data engineer in Porto. Since 2022 I've built Kafka pipelines in Go for a freight startup.";
  }
  return "Last year I moved our product analytics from Postgres to ClickHouse, fed by Kafka.";
}

/** The name a subject goes by: a persona's name, or a plain word for someone new. */
export function subjectName(
  lane: LaneId,
  subject: string | null,
  personas: Personas | null,
): string {
  if (!subject) return lane === "hiring" ? "A new company" : "A new builder";
  const known =
    lane === "hiring"
      ? personas?.companies.find((c) => c.id === subject)?.name
      : personas?.builders.find((b) => b.id === subject)?.name;
  if (known) return known;
  return lane === "hiring" ? `A new company (${subject})` : `A new builder (${subject})`;
}
