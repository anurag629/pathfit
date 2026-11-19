// P06.T04 and T08: the builder lane. A builder describes their work, and the lane turns each turn
// into one confirmed profile change (D-012). Its context is the profile as the graph holds it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineLane, defineTool, type Lane, type Tool } from "@pathfit/loom";
import { z } from "zod";
import { profileFacts, readProfile } from "./profile.ts";
import {
  applyProfileChanges,
  currentMonth,
  type ProfileChange,
  ProfileChangesInput,
  type ProfileDeps,
  prepareProfileChanges,
} from "./profile-changes.ts";

const PROMPT = readFileSync(join(import.meta.dirname, "prompts", "builder.md"), "utf8");

export function builderTools(deps: ProfileDeps): Tool[] {
  const readProfileTool = defineTool({
    name: "read_profile",
    description:
      "Read the builder's whole profile with the source of every fact: seed data or the chat turn that wrote it.",
    kind: "read",
    input: z.object({}),
    async execute(_, ctx) {
      const profile = ctx.session.subject
        ? await readProfile(ctx.store, ctx.session.subject)
        : undefined;
      return profile ? { data: profile } : { text: "There is no profile yet." };
    },
  });
  const propose = defineTool<typeof ProfileChangesInput, ProfileChange>({
    name: "propose_profile_changes",
    description:
      "Propose every profile fact from this turn as one change the user confirms: profile fields, roles and projects with dates and the tools they used, skills with no dated work, education, languages, and take-backs of chat-written items.",
    kind: "confirm",
    input: ProfileChangesInput,
    prepare: (args, ctx) => prepareProfileChanges(args, ctx, deps),
    apply: (payload, ctx) => applyProfileChanges(payload, ctx, deps),
  });
  return [readProfileTool, propose];
}

export function builderLane(deps: ProfileDeps): Lane {
  return defineLane({
    id: "builder",
    system: () => PROMPT.replace("{month}", deps.month?.() ?? currentMonth()),
    tools: ["read_profile", "propose_profile_changes"],
    async facts(store, session) {
      const subject = session.subject ?? "";
      return profileFacts(subject ? await readProfile(store, subject) : undefined, subject);
    },
  });
}
