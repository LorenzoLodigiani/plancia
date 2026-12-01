/**
 * How accurate is retrieval? Two measures, no model calls, nothing spent.
 *
 *   npx tsx bench/generate.ts
 *   npx tsx bench/accuracy.ts [--runs bench/runs/<timestamp>,…]
 *
 * 1. The indexer against the truth. bench/out/truth.json holds every fact as the generator drew it;
 *    the levelled layout is indexed with bench/schemas/levelled.yaml and compared fact by fact: items
 *    found, fields right, citations between tasks and decisions. Then the read questions of the benchmark
 *    are answered from the index alone, as `plancia` would, and scored like the agents' answers.
 * 2. The agents' retrieval in runs already made. Each stream.jsonl records every tool call: for each read
 *    question we know which files hold the answer in each layout, so we can tell whether the agent reached
 *    them, whether its first call went there, and how much of what it read came from them.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildIndex, kindOf, parseSchema, pruner, type Index, type Item } from "../packages/core/src/index.ts";
import { localSource } from "../packages/core/src/local-source.ts";

const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const OUT = "bench/out";
const RUNS = (opt("--runs") ?? ["bench/runs/2026-11-24T10-33-36", "bench/runs/2026-11-24T10-43-54", "bench/runs/2026-11-24T10-46-30"].join(",")).split(",").filter((p) => existsSync(p));

type Stato = "todo" | "doing" | "blocked" | "done";
interface Truth {
  tasks: { id: string; title: string; owner: string; status: Stato; due: string; phase: string; doneOn: string | null; blockedBy: string | null; cites: string[] }[];
  decisions: { id: string; title: string; date: string; status: "taken" | "open" | "superseded"; supersededBy: string | null }[];
  people: { name: string; org: string; role: string; category: string; stage: string; last: string }[];
  steps: { phase: number; id: string; title: string; status: Stato }[];
}
const truth: Truth = JSON.parse(readFileSync(path.join(OUT, "truth.json"), "utf8"));
const bench = JSON.parse(readFileSync(path.join(OUT, "tasks.json"), "utf8")) as { today: string; tasks: { id: string; kind: string; expected: unknown }[] };

const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "n/a");
const ratio = (a: number, b: number) => `${a}/${b} (${pct(a, b)})`;
const out: string[] = [];
const say = (s = "") => out.push(s);

// ---------------------------------------------------------------- 1. the indexer

const schema = parseSchema(readFileSync("bench/schemas/levelled.yaml", "utf8"));
const root = path.join(OUT, "levelled");
const ix: Index = await buildIndex(localSource(root, pruner(schema)), schema);
const byKey = new Map(ix.items.map((o) => [o.key, o]));
const KIND: Record<Stato, string> = { todo: "todo", doing: "inProgress", blocked: "blocked", done: "done" };

interface Tally { found: number; total: number; extra: number; fields: Map<string, [number, number]> }
function tally(type: string, records: { key: string; checks: Record<string, [unknown, (o: Item) => unknown]> }[]): Tally {
  const t: Tally = { found: 0, total: records.length, extra: 0, fields: new Map() };
  const keys = new Set(records.map((r) => r.key));
  t.extra = ix.items.filter((o) => o.type === type && !keys.has(o.key)).length;
  for (const r of records) {
    const o = byKey.get(r.key);
    if (o) t.found++;
    for (const [name, [want, get]] of Object.entries(r.checks)) {
      const [ok, n] = t.fields.get(name) ?? [0, 0];
      t.fields.set(name, [ok + (o && get(o) === want ? 1 : 0), n + 1]);
    }
  }
  return t;
}
const f = (name: string) => (o: Item) => o.fields[name];
const tallies: [string, Tally][] = [
  ["task", tally("task", truth.tasks.map((t) => ({ key: `task:${t.id}`, checks: { title: [t.title, (o) => o.title], status: [KIND[t.status], kindOf], owner: [t.owner, f("owner")], due: [t.due, f("due")], phase: [t.phase, f("phase")], ...(t.doneOn ? { "done date": [t.doneOn, f("done")] } : {}) } })))],
  ["decision", tally("decision", truth.decisions.map((d) => ({ key: `decision:${d.id}`, checks: { title: [d.title, (o) => o.title], date: [d.date, f("date")], status: [d.status === "open" ? "open" : "done", kindOf] } })))],
  ["person", tally("person", truth.people.map((p) => ({ key: `person:${p.name.toLowerCase().replace(/\s+/g, "-")}`, checks: { name: [p.name, (o) => o.title], "role, org": [`${p.role}, ${p.org}`, f("role_and_organization")], category: [p.category, f("category")], stage: [p.stage, f("stage")], "last contact": [p.last, f("last_contact")] } })))],
  ["step", tally("step", truth.steps.map((s) => ({ key: `step:${s.id}`, checks: { title: [s.title, (o) => o.title], status: [KIND[s.status], kindOf], phase: [`docs/roadmap/phase-${s.phase}.md`, (o) => o.home ?? o.path] } })))],
];

// Relations: what the repo says about tasks and decisions, against what the generator drew.
// Done tasks keep no notes in this layout (their history is in the log), so their citations are not in the repo to be found.
const pairs = (xs: [string, string][]) => new Set(xs.map(([a, b]) => `${a}>${b}`));
const cites = ix.relations.filter((r) => r.kind === "cites" && r.resolved);
const wantTaskDec = pairs(truth.tasks.filter((t) => t.status !== "done").flatMap((t) => [...t.cites, ...(t.blockedBy ? [t.blockedBy] : [])].map((d) => [`task:${t.id}`, `decision:${d}`] as [string, string])));
const gotTaskDec = pairs(cites.filter((r) => r.from.startsWith("task:") && r.to.startsWith("decision:")).map((r) => [r.from, r.to]));
const wantSup = pairs(truth.decisions.filter((d) => d.supersededBy).map((d) => [`decision:${d.id}`, `decision:${d.supersededBy}`]));
const gotSup = pairs(cites.filter((r) => r.from.startsWith("decision:") && r.to.startsWith("decision:")).map((r) => [r.from, r.to]));
const overlap = (a: Set<string>, b: Set<string>) => [...a].filter((x) => b.has(x)).length;

say("# Retrieval accuracy");
say();
say(`Generated by \`bench/accuracy.ts\` on the data of \`bench/generate.ts\` (Tidewater Labs, today ${bench.today}). No model calls.`);
say();
say("## 1. The indexer against the truth");
say();
say(`The levelled layout indexed with [schemas/levelled.yaml](schemas/levelled.yaml): ${ix.items.length} items, ${ix.relations.length} relations, ${ix.diagnostics.filter((d) => d.level !== "info").length} problems.`);
say();
say("| Type | Found (recall) | Not in the truth | Fields right |");
say("|---|---|---|---|");
let allF = 0, allN = 0, allFound = 0, allTotal = 0, allExtra = 0;
for (const [type, t] of tallies) {
  const fields = [...t.fields].map(([k, [ok, n]]) => `${k} ${ok}/${n}`).join(" · ");
  for (const [ok, n] of t.fields.values()) (allF += ok), (allN += n);
  allFound += t.found; allTotal += t.total; allExtra += t.extra;
  say(`| ${type} | ${ratio(t.found, t.total)} | ${t.extra} | ${fields} |`);
}
say(`| **all** | **${ratio(allFound, allTotal)}** | **${allExtra}** | **${ratio(allF, allN)}** |`);
say();
say("| Relation | In the truth | Found by the indexer | Recall | Precision |");
say("|---|---|---|---|---|");
for (const [name, want, got] of [["open task → decision it cites or waits on", wantTaskDec, gotTaskDec], ["decision → decision that superseded it", wantSup, gotSup]] as const) {
  say(`| ${name} | ${want.size} | ${got.size} | ${pct(overlap(want, got), want.size)} | ${pct(overlap(want, got), got.size)} |`);
}

// The read questions, answered from the index alone.
const tasksOf = ix.items.filter((o) => o.type === "task");
const notDone = tasksOf.filter((o) => kindOf(o) !== "done");
const plusDays = (n: number) => new Date(Date.parse(`${bench.today}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const ids = (xs: Item[]) => xs.map((o) => o.id!).sort();
const dueSoon = () => ids(notDone.filter((o) => String(o.fields.due) >= bench.today && String(o.fields.due) <= plusDays(7)));
const blocked = () => ids(notDone.filter((o) => kindOf(o) === "blocked"));
const steps = ix.items.filter((o) => o.type === "step");
const phaseFile = (o: Item) => Number(/phase-(\d+)/.exec(o.home ?? o.path)![1]);
// The phase in progress: some steps done, some not (what a roadmap view shows).
const phaseNow = [...new Set(steps.map(phaseFile))].find((n) => { const s = steps.filter((o) => phaseFile(o) === n); return s.some((o) => kindOf(o) === "done") && s.some((o) => kindOf(o) !== "done"); });
const promptId = (q: string) => (JSON.stringify(bench.tasks.find((t) => t.id === q)) .match(/\b(?:task|decision) ([A-Z]\d+)/) ?? [])[1]!;
const answers: Record<string, () => unknown> = {
  "q1-due-soon": dueSoon,
  "q2-superseded": () => { const d = promptId("q2-superseded"); const o = byKey.get(`decision:${d}`)!; return { status: /^superseded\b/.test(o.status ?? "") ? "superseded" : o.status, by: gotSup.size ? ([...gotSup].find((p) => p.startsWith(`decision:${d}>`))?.split(">decision:")[1] ?? null) : null }; },
  "q3-owner-due": () => { const o = byKey.get(`task:${promptId("q3-owner-due")}`)!; return { owner: o.fields.owner, due: o.fields.due }; },
  "q4-blocked": blocked,
  "q5-phase": () => ({ phase: phaseNow, blocked: ids(steps.filter((o) => phaseFile(o) === phaseNow && kindOf(o) === "blocked")) }),
  "q6-registry": () => ix.items.filter((o) => o.type === "person" && o.fields.category === "investor" && o.fields.stage === "first meeting").map((o) => o.title).sort(),
  "q7-radius": () => { const d = promptId("q7-radius"); return [...new Set(cites.filter((r) => r.to === `decision:${d}` && notDone.some((o) => o.key === r.from)).map((r) => r.from.slice(5)))].sort(); },
  "q8-history": () => byKey.get(`task:${promptId("q8-history")}`)!.fields.done,
  "o1-brief": () => ({ due: dueSoon(), blocked: blocked(), openDecisions: ids(ix.items.filter((o) => o.type === "decision" && kindOf(o) === "open")), phase: phaseNow, phaseBlocked: ids(steps.filter((o) => phaseFile(o) === phaseNow && kindOf(o) === "blocked")) }),
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
say();
say("The read questions of the benchmark, answered from the index alone (what `plancia find`, `show`, `radius` and `today` read):");
say();
say("| Question | Right |");
say("|---|---|");
let qRight = 0;
const reads = bench.tasks.filter((t) => t.kind === "read");
for (const t of reads) {
  const got = answers[t.id]!();
  const ok = same(got, t.expected);
  if (ok) qRight++;
  say(`| ${t.id} | ${ok ? "yes" : `no: ${JSON.stringify(got)}, expected ${JSON.stringify(t.expected)}`} |`);
}
say(`| **all** | **${qRight}/${reads.length}** |`);
say();
say("q2 is read from the status text, as `plancia show` prints it (\"superseded by D22\"). The indexer itself does not know that text means done: the status kind of the 3 superseded decisions is \"to do\", the 3 fields missed above.");

// ---------------------------------------------------------------- 2. the agents' retrieval

/** Where the answer lives, per layout: one group per fact the question needs; any file of a group holds it. */
const HOMES: Record<string, Record<string, string[][]>> = {
  levelled: {
    "q1-due-soon": [["business/README.md", "business/todo.md"]],
    "q2-superseded": [["business/decisions.md"]],
    "q3-owner-due": [["business/todo.md", "business/README.md"]],
    "q4-blocked": [["business/README.md", "business/todo.md"]],
    "q5-phase": [["docs/roadmap.md", "docs/roadmap/phase-3.md"]],
    "q6-registry": [["business/people.md"]],
    "q7-radius": [["business/todo.md"]],
    "q8-history": [["business/todo-archive.md", "log/"]],
    "o1-brief": [["business/README.md", "business/todo.md"], ["business/README.md", "business/decisions.md"], ["docs/roadmap.md", "docs/roadmap/phase-3.md"]],
  },
  flat: {
    "q1-due-soon": [["TODO.md"]], "q2-superseded": [["DECISIONS.md"]], "q3-owner-due": [["TODO.md"]], "q4-blocked": [["TODO.md"]],
    "q5-phase": [["ROADMAP.md"]], "q6-registry": [["CONTACTS.md"]], "q7-radius": [["TODO.md"]], "q8-history": [["TODO.md", "logs/"]],
    "o1-brief": [["TODO.md"], ["DECISIONS.md"], ["ROADMAP.md"]],
  },
  messy: {
    "q1-due-soon": [["todo.md"]], "q2-superseded": [["decisions.md"]], "q3-owner-due": [["todo.md"]], "q4-blocked": [["todo.md"]],
    "q5-phase": [["roadmap.md"]], "q6-registry": [["contacts.md"]], "q7-radius": [["todo.md", "decisions.md"]], "q8-history": [["todo.md", "logs/"]],
    "o1-brief": [["todo.md"], ["decisions.md"], ["roadmap.md"]],
  },
};

interface Call { input: string; result: string; tokens: number }
function calls(stream: string): Call[] {
  const uses = new Map<string, string>();
  const list: Call[] = [];
  for (const line of stream.split("\n")) {
    if (!line.trim()) continue;
    const e = JSON.parse(line);
    if (e.type !== "assistant" && e.type !== "user") continue;
    for (const c of e.message?.content ?? []) {
      if (typeof c !== "object") continue;
      if (c.type === "tool_use") uses.set(c.id, JSON.stringify(c.input));
      if (c.type === "tool_result") {
        const result = typeof c.content === "string" ? c.content : (c.content ?? []).map((x: { text?: string }) => x.text ?? "").join("");
        list.push({ input: uses.get(c.tool_use_id) ?? "", result: c.is_error ? "" : result, tokens: Math.round(result.length / 4) });
      }
    }
  }
  return list;
}
/** A call reaches a file when it names it (Read, cat, grep on it) or returns lines from it (grep -r), with some output. */
const reaches = (c: Call, file: string) => {
  if (!c.result.trim()) return false;
  const re = new RegExp(`(^|[\\s/'"=:(])${file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m");
  return re.test(c.input) || re.test(c.result);
};

interface Row { variant: string; mode: string; task: string; ok: boolean; groups: number; reached: number; firstHit: boolean | null; calls: number; tokens: number; useful: number }
const rows: Row[] = [];
for (const dir of RUNS) {
  const results = readFileSync(path.join(dir, "results.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  for (const r of results) {
    r.mode ??= "single"; // the first runs did not write it
    const homes = HOMES[r.variant]?.[r.task];
    if (!homes) continue; // writes
    const file = r.mode === "session" ? path.join(dir, `${r.variant}-session-${r.rep}`, `stream-${r.step}.jsonl`) : path.join(dir, `${r.variant}-${r.task}-${r.rep}`, "stream.jsonl");
    if (!existsSync(file)) continue;
    const cs = calls(readFileSync(file, "utf8"));
    const home = homes.flat();
    const useful = cs.filter((c) => home.some((h) => reaches(c, h)));
    rows.push({
      variant: r.variant, mode: r.mode, task: r.task, ok: r.ok,
      groups: homes.length,
      reached: homes.filter((g) => cs.some((c) => g.some((h) => reaches(c, h)))).length,
      firstHit: cs.length ? home.some((h) => reaches(cs[0]!, h)) : null,
      calls: cs.length,
      tokens: cs.reduce((s, c) => s + c.tokens, 0),
      useful: useful.reduce((s, c) => s + c.tokens, 0),
    });
  }
}

say();
say("## 2. The agents' retrieval, from the runs already made");
say();
say(`Runs: ${RUNS.map((r) => `\`${path.basename(r)}\``).join(", ")}; read questions only (q1-q8, o1). In a session a request can be answered from what the agent already read: those count apart.`);
say();
say("| Mode | Layout | Requests | Right | Answer reached | First call on target | Calls (mean) | Read (mean) | Read from the target |");
say("|---|---|---|---|---|---|---|---|---|");
for (const mode of ["single", "session"]) {
  for (const variant of ["levelled", "flat", "messy"]) {
    const rs = rows.filter((r) => r.mode === mode && r.variant === variant);
    if (!rs.length) continue;
    const withCalls = rs.filter((r) => r.calls > 0);
    const fromContext = rs.length - withCalls.length;
    const reached = withCalls.filter((r) => r.reached === r.groups).length;
    const first = withCalls.filter((r) => r.firstHit).length;
    const tokens = rs.reduce((s, r) => s + r.tokens, 0), useful = rs.reduce((s, r) => s + r.useful, 0);
    say(`| ${mode} | ${variant} | ${rs.length}${fromContext ? ` (${fromContext} from context)` : ""} | ${ratio(rs.filter((r) => r.ok).length, rs.length)} | ${ratio(reached, withCalls.length)} | ${ratio(first, withCalls.length)} | ${(withCalls.reduce((s, r) => s + r.calls, 0) / Math.max(1, withCalls.length)).toFixed(1)} | ${(tokens / Math.max(1, withCalls.length) / 1000).toFixed(1)}k | ${pct(useful, tokens)} |`);
  }
}
say();
say("- **Answer reached**: every fact the question needs came out of a tool call (a file that holds it was read or grepped with some output).");
say("- **First call on target**: the first tool call already touched a file that holds the answer.");
say("- **Read (mean)**: text returned by tools per request that made calls, about 4 characters per token.");
say("- **Read from the target**: share of that text from calls on those files; the rest was spent looking elsewhere. It says where the agent looked, not how much of a file it needed: reading a whole TODO.md counts as on target.");

const misses = rows.filter((r) => !r.ok || (r.calls > 0 && r.reached < r.groups));
if (misses.length) {
  say();
  say("Wrong answers and requests that did not reach the answer:");
  say();
  for (const m of misses) say(`- ${m.mode} · ${m.variant} · ${m.task}: ${m.ok ? "right" : "wrong"}, reached ${m.reached}/${m.groups}, ${m.calls} calls`);
}
console.log(out.join("\n"));
