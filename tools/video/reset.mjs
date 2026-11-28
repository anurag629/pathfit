// P11.T04: puts the Docker app back to the committed store before a capture (D-053), then checks
// the state the video starts from: the key from .env held, Inês partial at 40 on Fernquill's role,
// and Lena 103rd by route. Prints the URL to capture against.
//
//   pnpm video:reset                      on the port .env or PATHFIT_PORT picks (8787 by default)
//   PATHFIT_PORT=8789 pnpm video:reset    beside a dev server on 8787
//
// It never reads or prints the key: Docker loads .env, and the API only says whether one is held.
import { spawnSync } from "node:child_process";

const JOB = "h-j-analytics";

function compose(...args) {
  const result = spawnSync("docker", ["compose", ...args], { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(
      `docker compose ${args[0]} failed (exit ${result.status}): ${result.stderr.trim()}`,
    );
  }
  return result.stdout.trim();
}

const started = performance.now();
compose("down", "-v");
compose("up", "-d", "--wait", "--build");
// Whatever host port .env picked (PATHFIT_PORT), as Docker mapped it.
const url = `http://${compose("port", "pathfit", "8787")}`;

async function get(path) {
  const res = await fetch(`${url}${path}`);
  if (!res.ok) throw new Error(`GET ${path}: ${res.status}`);
  return res.json();
}

const settings = await get("/api/settings");
const ines = (await get(`/api/explain?job=${JOB}&builder=h-ines`)).result;
const compare = await get(`/api/jobs/${JOB}/compare`);
const lena = compare.vector.find((v) => v.id === "h-lena");

const checks = [
  ["a key is held (from .env)", settings.hasKey === true, `${settings.provider} ${settings.model}`],
  [
    "Inês is partial at 40",
    ines.label === "partial" && ines.score === 40,
    `${ines.label} ${ines.score}`,
  ],
  ["Lena is 1st by similarity", compare.vector[0]?.id === "h-lena", compare.vector[0]?.id],
  ["Lena is 103rd by route", lena?.routeRank === 103, String(lena?.routeRank)],
  ["314 ranked", compare.total === 314, String(compare.total)],
];
let ok = true;
for (const [what, pass, saw] of checks) {
  console.log(`${pass ? "ok  " : "FAIL"} ${what} (${saw})`);
  ok &&= pass;
}
if (!ok) {
  console.error("The store isn't in the state the video starts from. Fix that before capturing.");
  process.exit(1);
}
console.log(`Ready in ${Math.round((performance.now() - started) / 1000)} s: PATHFIT_URL=${url}`);
