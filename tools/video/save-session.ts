// P11.T05: saves the capture run's store as data/demo-session.rl, the session judges can replay
// (D-053). It stops the app so the writer has finished, clones the Docker volume's directory store
// to one file with the same `relate clone` boot uses, scans it for API keys, opens it read-only
// with the CLI and prints its size against R11.
//
//   pnpm video:save                       writes data/demo-session.rl
//   pnpm video:save --out <file.rl>       writes elsewhere (a dry run)
//   pnpm video:save --force               replaces an existing file
//
// The key values from .env are read into memory only to search the clone for them; they're never
// printed.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { runRelate } from "../../packages/relate-kit/src/cli.ts";

const ROOT = resolve(import.meta.dirname, "..", "..");
const { values } = parseArgs({
  options: {
    out: { type: "string", default: join(ROOT, "data", "demo-session.rl") },
    force: { type: "boolean", default: false },
  },
});
const out = resolve(values.out ?? "");

function sh(cmd: string, args: string[]): string {
  const result = spawnSync(cmd, args, { encoding: "utf8", cwd: ROOT });
  if (result.status !== 0) {
    throw new Error(
      `${cmd} ${args.slice(0, 2).join(" ")} failed (exit ${result.status}): ${result.stderr.trim()}`,
    );
  }
  return result.stdout.trim();
}

if (existsSync(out)) {
  if (!values.force) throw new Error(`${out} exists: pass --force to replace it`);
  rmSync(out, { recursive: true, force: true });
}

// 1. Stop the writer, then clone its store from the volume in a one-off container.
sh("docker", ["compose", "stop", "pathfit"]);
sh("docker", [
  ...["compose", "run", "--rm", "--no-deps", "-v", `${dirname(out)}:/out`],
  ...["--entrypoint", "relate", "pathfit", "clone", "/data/store", `/out/${basename(out)}`],
]);
const bytes = readFileSync(out);
console.log(`cloned the capture run's store to ${out}`);

// 2. Secret scan: key shapes, and the exact values .env holds.
const shapes: [string, RegExp][] = [
  ["OpenAI or OpenRouter key", /sk-[A-Za-z0-9_-]{20,}/],
  ["Google API key", /AIza[0-9A-Za-z_-]{30,}/],
];
const found: string[] = [];
const text = bytes.toString("latin1");
for (const [name, re] of shapes) if (re.test(text)) found.push(name);
const envFile = join(ROOT, ".env");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split("\n")) {
    const m = /^\s*([A-Z0-9_]*_API_KEY)\s*=\s*["']?([^"'\s]+)/.exec(line);
    if (m?.[1] && m[2] && m[2].length >= 12 && bytes.includes(Buffer.from(m[2])))
      found.push(`the value of ${m[1]}`);
  }
}
const pattern = "[\\\\s\\\\S]*(sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,})[\\\\s\\\\S]*";
for (const [what, match] of [
  ["node", "MATCH (x)"],
  ["relationship", "MATCH ()-[x]->()"],
]) {
  const query = `${match} UNWIND keys(x) AS k WITH x[k] AS v WHERE v IS :: STRING WITH v WHERE v =~ '${pattern}' RETURN count(*) AS hits`;
  const scan = runRelate(
    ["query", "--read-only", "-d", out, "--markdown"],
    undefined,
    300_000,
    query,
  );
  if (scan.code !== 0) throw new Error(`the ${what} scan failed: ${scan.stderr || scan.stdout}`);
  const hits = Number(/\|\s*(\d+)\s*\|\s*$/m.exec(scan.stdout)?.[1] ?? Number.NaN);
  if (hits !== 0) found.push(`${what} properties shaped like a key (${scan.stdout.trim()})`);
}
if (found.length > 0) {
  rmSync(out, { force: true });
  console.error(`Secret scan FAILED, the file is deleted: ${found.join("; ")}`);
  process.exit(1);
}
console.log("secret scan: clean (key shapes, the .env values, and every string property)");

// 3. It opens read-only with the CLI (P11.AC2), and holds the sessions the video shows.
const opened = runRelate(
  ["query", "--read-only", "-d", out, "--markdown"],
  undefined,
  120_000,
  "MATCH (s:Session) RETURN s.lane AS lane, count(*) AS sessions ORDER BY lane",
);
if (opened.code !== 0) throw new Error(`read-only open failed: ${opened.stderr || opened.stdout}`);
console.log(opened.stdout.trim());

// 4. Size against R11 (the repo's .git should stay under 60 MB).
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
const git = Number(sh("du", ["-sk", join(ROOT, ".git")]).split(/\s+/)[0]) * 1024;
console.log(
  `size ${mb(statSync(out).size)}; .git is ${mb(git)} before committing it (R11 line: 60 MB)`,
);
console.log("The app is stopped: `docker compose start pathfit` brings it back with this session.");
