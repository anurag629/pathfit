#!/usr/bin/env node
// Builds plan/STATUS.md from plan/parts/*.md, plan/SCHEDULE.md, plan/RISKS.md and plan/COMPLIANCE.md.
//
//   node tools/plan/status.mjs                    regenerate STATUS.md for today (local date)
//   node tools/plan/status.mjs --today 2026-11-20 regenerate as if it were that date
//   node tools/plan/status.mjs --check            fail if STATUS.md doesn't match the source files
//   node tools/plan/status.mjs --root <dir>       use <dir>/plan instead of this repo's plan (tests)
//
// --check regenerates using the "As of" date already in STATUS.md, so it is deterministic: it
// fails only when someone edited a source file without regenerating, or edited STATUS.md by hand.
// Any validation error (unknown dependency, duplicate ID, a gate past its date still pending, a
// compliance row pointing at a missing task) exits 1 in both modes.
//
// No dependencies on purpose: it has to run before `pnpm install`.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const checkMode = args.includes("--check");
const errors = [];

function flagValue(flag) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

const rootFlag = flagValue("--root");
const ROOT = rootFlag
  ? resolve(rootFlag)
  : join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PLAN = join(ROOT, "plan");
const STATUS_FILE = join(PLAN, "STATUS.md");
const DEADLINE = "2026-12-11";
const DEADLINE_LABEL = "Fri Dec 11, 2026, 6:00 PM PST";

// Dates are handled as whole UTC day numbers so the output never depends on the time of day.
function dayNumber(iso, where) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "")) {
    errors.push(`${where}: "${iso}" is not a YYYY-MM-DD date`);
    return NaN;
  }
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

function localToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function read(path) {
  return readFileSync(path, "utf8");
}

function tableRows(text, regex) {
  const rows = [];
  for (const line of text.split("\n")) {
    const m = line.match(regex);
    if (m) rows.push(m);
  }
  return rows;
}

// ---------- parts ----------

const ITEM_RE = /^- \[([ ~x!-])\] (P\d\d\.(?:T\d\d|AC\d+)) (.+)$/;
const LOOSE_ITEM_RE = /^- \[.?\] P\d\d\./;

function listValue(value) {
  return (value ?? "")
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== "none");
}

function parsePart(file) {
  const text = read(join(PLAN, "parts", file));
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) {
    errors.push(`parts/${file}: missing front matter`);
    return null;
  }
  const meta = {};
  for (const line of fm[1].split("\n")) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].replace(/\s+#.*$/, "").trim();
  }
  for (const key of ["id", "name", "start", "due"]) {
    if (!meta[key]) errors.push(`parts/${file}: front matter needs "${key}"`);
  }
  const part = {
    file,
    id: meta.id,
    name: meta.name,
    start: meta.start,
    due: meta.due,
    depends: listValue(meta.depends),
    gates: listValue(meta.gate),
    override: meta.status ?? "",
    tasks: [],
    acs: [],
  };
  if (part.override && !["blocked", "cut"].includes(part.override)) {
    errors.push(`parts/${file}: status override must be blocked or cut, not "${part.override}"`);
  }
  for (const line of text.split("\n")) {
    const m = line.match(ITEM_RE);
    if (!m) {
      if (LOOSE_ITEM_RE.test(line)) errors.push(`parts/${file}: malformed item line: ${line}`);
      continue;
    }
    const item = { mark: m[1], id: m[2], text: m[3].trim(), part: part.id };
    if (!item.id.startsWith(`${part.id}.`)) {
      errors.push(`parts/${file}: ${item.id} is listed under ${part.id}`);
    }
    (item.id.includes(".AC") ? part.acs : part.tasks).push(item);
  }
  if (part.tasks.length === 0) errors.push(`parts/${file}: no tasks`);
  return part;
}

function derive(part, today) {
  const count = (mark) => part.tasks.filter((t) => t.mark === mark).length;
  const total = part.tasks.length;
  const done = count("x");
  const cut = count("-");
  const doing = count("~");
  const blocked = count("!");
  const acOpen = part.acs.filter((a) => a.mark !== "x" && a.mark !== "-").length;
  const finished = total > 0 && done + cut === total && acOpen === 0;

  let status;
  if (part.override === "cut") status = "cut";
  else if (finished) status = "done";
  else if (part.override === "blocked" || blocked > 0) status = "blocked";
  else if (done + doing > 0) status = "active";
  else status = "planned";

  let health = "";
  if (status !== "done" && status !== "cut") {
    const s = dayNumber(part.start, `parts/${part.file} start`);
    const d = dayNumber(part.due, `parts/${part.file} due`);
    const t = dayNumber(today, "today");
    if (t > d) health = "late";
    else {
      const used = t < s ? 0 : Math.min(1, (t - s + 1) / (d - s + 1));
      const progress = total ? (done + cut) / total : 0;
      health = used - progress > 0.3 ? "at-risk" : "on-track";
    }
  }
  return { total, done, cut, doing, blocked, acOpen, acTotal: part.acs.length, status, health };
}

// ---------- the other plan files ----------

const GATE_RE =
  /^\|\s*(G\d)\s*\|\s*(\d{4}-\d{2}-\d{2})\s*\|\s*(pending|met|missed|waived)\s*\|\s*(.+?)\s*\|\s*$/;
const CUT_RE = /^\|\s*(X\d+)\s*\|\s*(kept|cut)\s*\|\s*([^|]*?)\s*\|\s*(.+?)\s*\|\s*$/;
const RISK_RE = /^\|\s*(R\d\d)\s*\|\s*(watch|fired|closed)\s*\|\s*([^|]+?)\s*\|/;
const COMPLIANCE_RE = /^\|\s*(C\d\d)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/;

function loadPlan(today) {
  const partFiles = readdirSync(join(PLAN, "parts"))
    .filter((f) => /^P\d\d-.*\.md$/.test(f))
    .sort();
  const parts = partFiles.map(parsePart).filter(Boolean);

  const schedule = read(join(PLAN, "SCHEDULE.md"));
  const gates = tableRows(schedule, GATE_RE).map((m) => ({
    id: m[1],
    date: m[2],
    state: m[3],
    meaning: m[4],
  }));
  const cuts = tableRows(schedule, CUT_RE).map((m) => ({
    id: m[1],
    state: m[2],
    date: m[3],
    item: m[4],
  }));
  const risks = tableRows(read(join(PLAN, "RISKS.md")), RISK_RE).map((m) => ({
    id: m[1],
    state: m[2],
    risk: m[3],
  }));
  const compliance = tableRows(read(join(PLAN, "COMPLIANCE.md")), COMPLIANCE_RE).map((m) => ({
    id: m[1],
    requirement: m[2],
    level: m[3],
    refs: m[4].split(/[\s,]+/).filter(Boolean),
  }));

  // validation
  const seenParts = new Set();
  const items = new Map();
  for (const p of parts) {
    if (seenParts.has(p.id)) errors.push(`duplicate part id ${p.id}`);
    seenParts.add(p.id);
    for (const it of [...p.tasks, ...p.acs]) {
      if (items.has(it.id)) errors.push(`duplicate item id ${it.id}`);
      items.set(it.id, it);
    }
    if (dayNumber(p.due, `parts/${p.file} due`) < dayNumber(p.start, `parts/${p.file} start`)) {
      errors.push(`parts/${p.file}: due date is before start date`);
    }
  }
  const gateIds = new Set(gates.map((g) => g.id));
  for (const p of parts) {
    for (const dep of p.depends)
      if (!seenParts.has(dep)) errors.push(`${p.id} depends on unknown part ${dep}`);
    for (const g of p.gates) if (!gateIds.has(g)) errors.push(`${p.id} names unknown gate ${g}`);
  }
  if (gates.length === 0) errors.push("SCHEDULE.md: no gate rows found");
  const t = dayNumber(today, "today");
  for (const g of gates) {
    if (g.state === "pending" && dayNumber(g.date, `gate ${g.id}`) < t) {
      errors.push(
        `gate ${g.id} was due ${g.date} and is still pending: mark it met, missed or waived in SCHEDULE.md`,
      );
    }
  }
  for (const c of compliance) {
    if (c.refs.length === 0) errors.push(`COMPLIANCE.md ${c.id}: no task reference`);
    for (const ref of c.refs) {
      if (!/^P\d\d\.(T\d\d|AC\d+)$/.test(ref))
        errors.push(`COMPLIANCE.md ${c.id}: "${ref}" is not a task id`);
      else if (!items.has(ref))
        errors.push(`COMPLIANCE.md ${c.id}: ${ref} doesn't exist in any part file`);
    }
  }
  if (compliance.length === 0) errors.push("COMPLIANCE.md: no requirement rows found");
  return { parts, gates, cuts, risks, compliance, items };
}

// ---------- rendering ----------

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function inDays(n) {
  if (n === 0) return "today";
  if (n > 0) return `in ${plural(n, "day")}`;
  return `${plural(-n, "day")} ago`;
}

function render(today) {
  const plan = loadPlan(today);
  const t = dayNumber(today, "today");
  const lines = [];
  const push = (...l) => lines.push(...l);

  const derived = plan.parts.map((p) => ({ p, d: derive(p, today) }));
  const allTasks = plan.parts.flatMap((p) => p.tasks);
  const sum = (mark) => allTasks.filter((x) => x.mark === mark).length;
  const doneAll = sum("x");
  const pct = allTasks.length ? Math.round((doneAll / allTasks.length) * 100) : 0;
  const daysLeft = dayNumber(DEADLINE, "deadline") - t;
  const nextGate = plan.gates
    .filter((g) => g.state === "pending")
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  push("# Status", "");
  push(
    `As of ${today}. Generated by \`node tools/plan/status.mjs\` from the files in \`plan/\`. Don't edit this file by hand: change the source files and regenerate.`,
    "",
  );
  push(
    daysLeft > 0
      ? `${plural(daysLeft, "day")} to the deadline (${DEADLINE_LABEL}).`
      : daysLeft === 0
        ? `The deadline is today (${DEADLINE_LABEL}).`
        : `The deadline (${DEADLINE_LABEL}) has passed.`,
  );
  if (nextGate) {
    const n = dayNumber(nextGate.date, `gate ${nextGate.id}`) - t;
    push(`Next gate: ${nextGate.id} on ${nextGate.date}, ${inDays(n)}. ${nextGate.meaning}`);
  } else push("No pending gates.");
  push(
    "",
    `Tasks: ${doneAll} of ${allTasks.length} done (${pct}%), ${sum("~")} in progress, ${sum("!")} blocked, ${sum("-")} cut.`,
    "",
  );

  push("## Gates", "", "| Gate | Date | When | State | Meaning |", "|---|---|---|---|---|");
  for (const g of plan.gates) {
    const n = dayNumber(g.date, `gate ${g.id}`) - t;
    push(`| ${g.id} | ${g.date} | ${inDays(n)} | ${g.state} | ${g.meaning} |`);
  }
  push("");

  push(
    "## Parts",
    "",
    "| Part | Name | Window | Status | Health | Tasks done | Acceptance met | Gate |",
    "|---|---|---|---|---|---|---|---|",
  );
  for (const { p, d } of derived) {
    const tasks = `${d.done}/${d.total}${d.cut ? ` (${d.cut} cut)` : ""}`;
    const acs = d.acTotal ? `${d.acTotal - d.acOpen}/${d.acTotal}` : "none";
    push(
      `| [${p.id}](parts/${p.file}) | ${p.name} | ${p.start} to ${p.due} | ${d.status} | ${d.health || "n/a"} | ${tasks} | ${acs} | ${p.gates.join(", ") || "none"} |`,
    );
  }
  push("");

  const listItems = (mark) =>
    allTasks.filter((x) => x.mark === mark).map((x) => `- ${x.id} ${x.text}`);
  push("## In progress", "");
  const doing = listItems("~");
  push(...(doing.length ? doing : ["Nothing is marked in progress."]), "");
  push("## Blocked", "");
  const blocked = listItems("!");
  push(...(blocked.length ? blocked : ["Nothing is blocked."]), "");

  const attention = derived.filter(({ d }) => d.health === "late" || d.health === "at-risk");
  push("## Needs attention", "");
  if (attention.length) {
    for (const { p, d } of attention)
      push(`- ${p.id} ${p.name} is ${d.health} (due ${p.due}, ${d.done}/${d.total} tasks done).`);
  } else push("No part is late or at risk.");
  push("");

  push("## Compliance", "");
  const state = (c) => {
    const marks = c.refs.map((r) => plan.items.get(r)?.mark ?? "?");
    if (marks.every((m) => m === "x")) return "done";
    if (marks.some((m) => m === "-")) return "cut";
    return "open";
  };
  const required = plan.compliance.filter((c) => /^required/i.test(c.level));
  const requiredDone = required.filter((c) => state(c) === "done").length;
  push(
    `Required: ${requiredDone} of ${required.length} done. All items: ${plan.compliance.filter((c) => state(c) === "done").length} of ${plan.compliance.length} done.`,
    "",
  );
  const openRequired = required.filter((c) => state(c) !== "done");
  if (openRequired.length) {
    push("Open required items:", "", "| ID | Requirement | Tasks | State |", "|---|---|---|---|");
    for (const c of openRequired)
      push(`| ${c.id} | ${c.requirement} | ${c.refs.join(", ")} | ${state(c)} |`);
    push("");
  }
  const cutRequired = required.filter((c) => state(c) === "cut");
  if (cutRequired.length)
    push(`Warning: ${cutRequired.length} required item(s) depend on a cut task.`, "");

  push("## Risks", "");
  const riskCount = (s) => plan.risks.filter((r) => r.state === s).length;
  push(
    `${riskCount("watch")} watched, ${riskCount("fired")} fired, ${riskCount("closed")} closed.`,
  );
  for (const r of plan.risks.filter((x) => x.state === "fired")) push(`- Fired: ${r.id} ${r.risk}`);
  push("");

  push("## Cuts", "");
  const cutDone = plan.cuts.filter((c) => c.state === "cut");
  push(`${cutDone.length} of ${plan.cuts.length} planned cuts taken.`);
  for (const c of cutDone) push(`- ${c.id} cut on ${c.date || "unknown date"}: ${c.item}`);
  push("");

  return lines.join("\n");
}

// ---------- main ----------

let today;
if (checkMode) {
  if (!existsSync(STATUS_FILE)) {
    console.error("plan/STATUS.md doesn't exist. Run: node tools/plan/status.mjs");
    process.exit(1);
  }
  const asOf = read(STATUS_FILE).match(/^As of (\d{4}-\d{2}-\d{2})\./m);
  if (!asOf) {
    console.error('plan/STATUS.md has no "As of YYYY-MM-DD." line. Regenerate it.');
    process.exit(1);
  }
  today = asOf[1];
} else {
  today = flagValue("--today") ?? localToday();
}

const output = render(today);

if (errors.length) {
  console.error(`Plan has ${plural(errors.length, "problem")}:`);
  for (const e of [...new Set(errors)]) console.error(`  - ${e}`);
  process.exit(1);
}

if (checkMode) {
  if (read(STATUS_FILE) !== output) {
    console.error(
      "plan/STATUS.md is out of date with the plan files. Run: node tools/plan/status.mjs",
    );
    process.exit(1);
  }
  console.log(`plan/STATUS.md is current (as of ${today}).`);
} else {
  writeFileSync(STATUS_FILE, output);
  console.log(`Wrote plan/STATUS.md (as of ${today}).`);
}
