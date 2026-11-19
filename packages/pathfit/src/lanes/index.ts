// P06.T02: Pathfit's lanes and their toolsets. A lane names its prompt, its tools and the Cypher
// context it re-reads every step; a tool called from another lane is refused (P06.AC3).
import { ToolRegistry } from "@pathfit/loom";
import { builderLane, builderTools } from "./builder.ts";
import type { ProfileDeps } from "./profile-changes.ts";

export type LaneDeps = ProfileDeps;

export function createRegistry(deps: LaneDeps = {}): ToolRegistry {
  return new ToolRegistry([...builderTools(deps)], [builderLane(deps)]);
}

export { builderLane, builderTools } from "./builder.ts";
export { type Profile, profileFacts, readProfile } from "./profile.ts";
export {
  AVAILABILITY,
  BUILDER_ENGAGEMENTS,
  type ClaimPreview,
  currentMonth,
  type ProfileChange,
  ProfileChangesInput,
  type ProfilePreview,
  WORK_MODES,
} from "./profile-changes.ts";
