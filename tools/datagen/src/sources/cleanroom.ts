// Names in derived files that match the local clean-room denylist are dropped, so a university
// or company name can't trip the pre-commit check (tools/plan/hooks/pre-commit). The denylist
// lives outside the repo; without it, nothing is dropped.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function cleanroomAllows(): (name: string) => boolean {
  const path =
    process.env.PATHFIT_CLEANROOM ?? join(homedir(), ".config", "pathfit", "cleanroom.txt");
  if (!existsSync(path)) return () => true;
  const patterns = readFileSync(path, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => new RegExp(l, "i"));
  return (name) => !patterns.some((re) => re.test(name));
}
