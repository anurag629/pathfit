// P06.T02: Pathfit's lanes and their toolsets. A lane names its prompt, its tools and the Cypher
// context it re-reads every step; a tool called from another lane is refused (P06.AC3).
import { ToolRegistry } from "@pathfit/loom";
import { builderLane, builderTools } from "./builder.ts";
import { type FindWorkDeps, findWorkLane, findWorkTools } from "./find-work.ts";
import { type HiringDeps, hiringLane, hiringTools } from "./hiring.ts";
import type { ProfileDeps } from "./profile-changes.ts";

export type LaneDeps = ProfileDeps & HiringDeps & FindWorkDeps;

export function createRegistry(deps: LaneDeps = {}): ToolRegistry {
  return new ToolRegistry(
    [...builderTools(deps), ...hiringTools(deps), ...findWorkTools(deps)],
    [builderLane(deps), hiringLane(deps), findWorkLane(deps)],
  );
}

export { builderLane, builderTools } from "./builder.ts";
export {
  type Application,
  ApplyInput,
  type CompactJob,
  compactJob,
  findWorkLane,
  findWorkTools,
  jobLine,
} from "./find-work.ts";
export {
  briefInputOf,
  builderNamed,
  COMPANY_SIZES,
  type CompactResult,
  compact,
  describeBrief,
  describeMatch,
  hiringLane,
  hiringTools,
  type JobPost,
  ownedJobInput,
  ProposeJobInput,
  resultLine,
  saveBrief,
  seedBriefFromJob,
  sessionBrief,
  UpdateBriefInput,
} from "./hiring.ts";
export { describeJobPost, type JobPostRecord, readJobPost } from "./job-post.ts";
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
