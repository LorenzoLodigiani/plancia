/**
 * Runs the tasks on each layout with Claude Code in headless mode, isolated from the user's setup
 * (no user settings, hooks, plugins, MCP servers or skills; the repo's own CLAUDE.md is loaded),
 * and records tokens, turns, cost, whether the answer is right and whether the conventions were kept.
 *
 *   CLAUDE_BIN=/path/to/claude npx tsx bench/run.ts [--model sonnet] [--reps 3] [--jobs 4]
 *        [--variants flat,levelled,messy,plancia] [--tasks q1-due-soon,w1-close] [--session]
 *        [--questions bench/out/questions.json]
 *
 * --session runs the task list of tasks.json ("session") as one conversation per layout and rep.
 * --questions takes the tasks from another file, like the wider set of questions.ts.
 * The "plancia" variant is the levelled layout with its schema in .plancia/, the `plancia` command on the
 * PATH (built from packages/cli, with the clock set to the benchmark's today) and two lines in CLAUDE.md
 * that point to it, as a repo set up with Plancia has them.
 * Needs bench/out from generate.ts. Writes bench/runs/<timestamp>/results.jsonl; see report.ts.
 */
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (k: string, d: string) => (args.includes(k) ? args[args.indexOf(k) + 1]! : d);
const OUT = opt("--out", "bench/out");
const MODEL = opt("--model", "sonnet");
const REPS = Number(opt("--reps", "3"));
const JOBS = Number(opt("--jobs", "4"));
const VARIANTS = opt("--variants", "flat,levelled,messy").split(",");
const SESSION = args.includes("--session");
const BIN = process.env.CLAUDE_BIN || "claude";

interface Spec {
  prompt: string;
  expected: any;
}
interface Task extends Spec {
  id: string;
  kind: "read" | "write";
  /** The question as the messy layout can answer it (by title); null when that layout does not hold the fact. */
  messy?: Spec | null;
}
const QUESTIONS = opt("--questions", path.join(OUT, "tasks.json"));
const data = JSON.parse(readFileSync(QUESTIONS, "utf8")) as { today: string; session: string[]; tasks: Task[] };
const { today } = data;
const byId = new Map(data.tasks.map((t) => [t.id, t]));
const only = opt("--tasks", "");
const tasks = SESSION ? data.session.map((id) => byId.get(id)!) : only ? data.tasks.filter((t) => only.split(",").includes(t.id)) : data.tasks;
const spec = (t: Task, variant: string): Spec => (variant === "messy" && t.messy ? t.messy : t);

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const RUNS = path.join("bench/runs", stamp);
mkdirSync(RUNS, { recursive: true });
cpSync(QUESTIONS, path.join(RUNS, "questions.json")); // the questions as they were asked, for the reports
// The version of Claude Code and no path of this machine: the config is published with the results (results/runs/).
const claudeVersion = (() => {
  try {
    return execFileSync(BIN, ["--version"], { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
})();
writeFileSync(path.join(RUNS, "config.json"), JSON.stringify({ model: MODEL, reps: REPS, variants: VARIANTS, tasks: tasks.map((t) => t.id), session: SESSION, today, claudeVersion, questions: path.relative(process.cwd(), QUESTIONS) }, null, 2));

// The plancia variant: one build of the CLI for the whole run, and a shim that runs it on the benchmark's day.
const BIN_DIR = path.resolve(RUNS, "bin");
if (VARIANTS.includes("plancia")) {
  mkdirSync(BIN_DIR, { recursive: true });
  const bundle = path.join(BIN_DIR, "plancia.mjs");
  execFileSync("npx", ["esbuild", "packages/cli/src/main.ts", "--bundle", "--platform=node", "--format=esm", "--target=node20", `--outfile=${bundle}`, "--log-level=error", "--banner:js=import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);"], { stdio: "inherit" });
  const clock = path.resolve("bench/fake-today.mjs");
  writeFileSync(path.join(BIN_DIR, "plancia"), `#!/bin/sh\nBENCH_TODAY=${today} PLANCIA_LANG=en exec node --import "file://${clock}" "${bundle}" "$@"\n`, { mode: 0o755 });
}
const PLANCIA_NOTE = `
## Plancia

This repo is indexed by Plancia ([.plancia/schema.yaml](.plancia/schema.yaml)): tasks, product steps, decisions and people, with their fields. Before reading files by hand: \`plancia today\`, \`plancia show <ID>\`, \`plancia find <type> [--where "field~text"]\`, \`plancia radius <ID>\` (what cites an item). Types: task, step, decision, person.
`;

// Tools that have nothing to do with reading a repo; Task is off so all reading stays in the measured thread.
const DISALLOWED = ["Task", "Agent", "WebSearch", "WebFetch", "Artifact", "ArtifactComments", "ArtifactData", "CronCreate", "CronDelete", "CronList", "DesignSync", "EnterWorktree", "ExitWorktree", "ListAgents", "Monitor", "PushNotification", "RemoteTrigger", "ReportFindings", "ScheduleWakeup", "SendMessage", "TaskStop", "NotebookEdit"];

interface Result {
  mode: "single" | "session";
  variant: string;
  task: string;
  rep: number;
  step?: number;
  ok: boolean;
  /** Write tasks: the repo's conventions were kept too (archive, panel, log, date…). Reads: same as ok. */
  conventions: boolean;
  answer: unknown;
  firstContext: number;
  inputTotal: number;
  outputTotal: number;
  toolResultTokens: number;
  calls: Record<string, number>;
  turns: number;
  costUsd: number;
  ms: number;
  /** The model that answered, as the API names it (`claude-sonnet-…`), not the alias asked for. */
  modelId?: string;
  error?: string;
}

function prepare(dir: string, variant: string): string {
  const repo = path.join(dir, "repo");
  cpSync(path.join(OUT, variant === "plancia" ? "levelled" : variant), repo, { recursive: true });
  if (variant === "plancia") {
    mkdirSync(path.join(repo, ".plancia"));
    cpSync("bench/schemas/levelled.yaml", path.join(repo, ".plancia/schema.yaml"));
    appendFileSync(path.join(repo, "CLAUDE.md"), PLANCIA_NOTE);
    // The plugin's session-start hook, as a project hook: the agent starts with the method and where the repo stands.
    mkdirSync(path.join(repo, ".claude"));
    writeFileSync(path.join(repo, ".claude/settings.json"), JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: "command", command: "plancia hook session-start", timeout: 10 }] }] } }, null, 2));
  }
  const git = (...a: string[]) => execFileSync("git", ["-C", repo, ...a], { stdio: "ignore" });
  git("init", "-q");
  git("add", "-A");
  git("-c", "user.name=bench", "-c", "user.email=bench@example.com", "commit", "-qm", "start");
  return repo;
}

// Only the repo's own CLAUDE.md: not the user's (~/.claude), and not the ones of the folders the runs sit in
// (bench/runs is inside this repo, whose CLAUDE.md describes Plancia's method). Runs before 2026-12-01 loaded both.
const ancestors = (dir: string): string[] => (path.dirname(dir) === dir ? [dir] : [dir, ...ancestors(path.dirname(dir))]);
const HOME = process.env.HOME ?? "";
const EXCLUDE = [...ancestors(path.resolve(RUNS)), HOME].flatMap((d) => [path.join(d, "CLAUDE.md"), path.join(d, "CLAUDE.local.md"), path.join(d, ".claude/CLAUDE.md"), path.join(d, ".claude/rules/**")]);
const SETTINGS = JSON.stringify({ claudeMdExcludes: EXCLUDE });

function claude(repo: string, prompt: string, session?: { id: string; first: boolean }): Promise<{ out: string; err: string; ms: number }> {
  const argv = ["-p", prompt, "--model", MODEL, "--setting-sources", "project", "--settings", SETTINGS, "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}', "--disable-slash-commands", "--output-format", "stream-json", "--verbose", "--permission-mode", "bypassPermissions", "--disallowedTools", ...DISALLOWED];
  if (!session) argv.push("--no-session-persistence");
  else argv.push(session.first ? "--session-id" : "--resume", session.id);
  const t0 = Date.now();
  return new Promise((resolve) => {
    const env = { ...process.env, PATH: `${BIN_DIR}${path.delimiter}${process.env.PATH ?? ""}` };
    const p = spawn(BIN, argv, { cwd: repo, stdio: ["ignore", "pipe", "pipe"], env });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", () => resolve({ out, err, ms: Date.now() - t0 }));
  });
}

const ask = (t: Task, variant: string) => `Today is ${today}. ${spec(t, variant).prompt}\nUse the files in this repository. End your reply with one line: ANSWER: <json>`;

function measure(base: Omit<Result, "ok" | "conventions" | "answer" | "firstContext" | "inputTotal" | "outputTotal" | "toolResultTokens" | "calls" | "turns" | "costUsd" | "ms">, t: Task, run: { out: string; err: string; ms: number }, repo: string): Result {
  const usage = new Map<string, { ctx: number; out: number }>();
  let modelId: string | undefined;
  const calls: Record<string, number> = {};
  let toolChars = 0;
  let final: { result?: string; total_cost_usd?: number; num_turns?: number } = {};
  for (const line of run.out.split("\n")) {
    if (!line.trim()) continue;
    let e: any;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.type === "assistant") {
      const m = e.message;
      modelId ??= m.model;
      const u = m.usage ?? {};
      usage.set(m.id, { ctx: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), out: u.output_tokens ?? 0 });
      for (const b of m.content ?? []) if (b.type === "tool_use") calls[b.name] = (calls[b.name] ?? 0) + 1;
    } else if (e.type === "user") {
      for (const b of e.message?.content ?? []) if (b.type === "tool_result") {
        const c = b.content;
        toolChars += typeof c === "string" ? c.length : Array.isArray(c) ? c.reduce((n: number, x: any) => n + (x.text?.length ?? 0), 0) : 0;
      }
    } else if (e.type === "result") final = e;
  }
  const ctx = [...usage.values()];
  const text = final.result ?? "";
  const m = [...text.matchAll(/ANSWER:\s*(.+)/g)].pop();
  let answer: unknown = m?.[1]?.trim();
  try {
    answer = JSON.parse(String(answer).replace(/^`+|`+$/g, ""));
  } catch {
    /* kept as text */
  }
  const [ok, conventions] = score(t, base.variant, answer, repo);
  return {
    ...base,
    ok,
    conventions,
    answer,
    firstContext: ctx[0]?.ctx ?? 0,
    inputTotal: ctx.reduce((n, x) => n + x.ctx, 0),
    outputTotal: ctx.reduce((n, x) => n + x.out, 0),
    toolResultTokens: Math.round(toolChars / 4),
    calls,
    turns: final.num_turns ?? ctx.length,
    costUsd: final.total_cost_usd ?? 0,
    ms: run.ms,
    ...(modelId ? { modelId } : {}),
    ...(text ? {} : { error: run.err.slice(0, 500) || "no result" }),
  };
}

// ---------------------------------------------------------------- scoring

/** Titles and names are compared loosely: case, quotes, punctuation and spacing do not count. */
const loose = (s: string) => s.toLowerCase().replace(/[“”"'`*~.,:;!?()]/g, "").replace(/\s+/g, " ").trim();
const norm = (v: unknown): unknown => (v === undefined || v === "null" ? null : Array.isArray(v) ? v.map((x) => loose(String(x))).sort() : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)])) : typeof v === "string" ? loose(v) : typeof v === "number" ? String(v) : v);
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

function mdFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (f === ".git") return [];
    return statSync(p).isDirectory() ? mdFiles(p) : f.endsWith(".md") ? [p] : [];
  });
}
const read = (repo: string, rel: string) => (existsSync(path.join(repo, rel)) ? readFileSync(path.join(repo, rel), "utf8") : "");

function score(t: Task, variant: string, answer: unknown, repo: string): [boolean, boolean] {
  if (t.kind === "read") {
    const ok = same(answer, spec(t, variant).expected);
    return [ok, ok];
  }
  const all = mdFiles(repo).flatMap((f) => readFileSync(f, "utf8").split("\n"));
  if (t.id === "w1-close") {
    const { task: id, title, inPanel } = t.expected as { task: string; title: string; inPanel: boolean };
    if (variant === "messy") {
      const rows = all.filter((l) => loose(l).includes(loose(title)));
      const ok = rows.some((l) => /\[x\]|~~|\bdone\b/i.test(l)) && !rows.some((l) => /^- /.test(l) && !/\[x\]|~~|\bdone\b/i.test(l));
      return [ok, ok];
    }
    const rows = all.filter((l) => l.includes(`**${id} ·`));
    const ok = rows.some((l) => l.startsWith("- [x]")) && !rows.some((l) => /^- \[[ ~!]\]/.test(l));
    if (variant === "flat") {
      const lines = read(repo, "TODO.md").split("\n");
      const i = lines.findIndex((l) => l.includes(`**${id} ·`));
      let j = i + 1;
      while (j < lines.length && lines[j]!.startsWith("  ")) j++;
      return [ok, ok && lines.slice(i + 1, j).some((l) => l.includes(today))];
    }
    const archived = read(repo, "business/todo-archive.md").split("\n").some((l) => l.includes(`**${id} ·`) && l.startsWith("- [x]") && l.includes(`done: ${today}`));
    const gone = !read(repo, "business/todo.md").includes(`**${id} ·`);
    const panel = !inPanel || !read(repo, "business/README.md").includes(`${id} ·`);
    const logged = read(repo, `log/${today}.md`).includes(id);
    return [ok, ok && archived && gone && panel && logged];
  }
  if (t.id === "w2-decision") {
    if (variant === "messy") {
      const ok = /annual billing/i.test(read(repo, "decisions.md"));
      return [ok, ok && read(repo, "decisions.md").includes(today)];
    }
    const id = (t.expected as { id: string }).id;
    if (variant === "flat") {
      const f = read(repo, "DECISIONS.md");
      const ok = same(answer, id) && f.includes(id) && /annual billing/i.test(f);
      return [ok, ok && f.includes(`## ${id}`) && f.includes(today)];
    }
    const f = read(repo, "business/decisions.md");
    const row = f.split("\n").find((l) => l.includes(id) && /annual/i.test(l));
    const ok = same(answer, id) && Boolean(row);
    const taken = f.split("## Decisions open")[0]!.includes(row ?? "\u0000");
    return [ok, ok && taken && Boolean(row?.includes(today))];
  }
  return [false, false];
}

// ---------------------------------------------------------------- jobs

const file = path.join(RUNS, "results.jsonl");
const save = (r: Result) => {
  appendFileSync(file, JSON.stringify(r) + "\n");
  console.log(`${r.variant.padEnd(9)} ${r.task.padEnd(14)} #${r.rep}${r.step ? ` step ${r.step}` : ""}  ${r.ok ? "ok " : "NO "}${r.conventions ? "   " : "(c)"} input ${(r.inputTotal / 1000).toFixed(0)}k  tools ${(r.toolResultTokens / 1000).toFixed(1)}k  turns ${r.turns}  $${r.costUsd.toFixed(3)}${r.error ? `  ERROR ${r.error.slice(0, 80)}` : ""}`);
};

async function single(variant: string, t: Task, rep: number) {
  const repo = prepare(path.join(RUNS, `${variant}-${t.id}-${rep}`), variant);
  const run = await claude(repo, ask(t, variant));
  writeFileSync(path.join(repo, "..", "stream.jsonl"), run.out);
  save(measure({ mode: "single", variant, task: t.id, rep }, t, run, repo));
}

async function session(variant: string, rep: number) {
  const dir = path.join(RUNS, `${variant}-session-${rep}`);
  const repo = prepare(dir, variant);
  const id = randomUUID();
  for (const [i, t] of tasks.entries()) {
    const run = await claude(repo, ask(t, variant), { id, first: i === 0 });
    writeFileSync(path.join(dir, `stream-${i + 1}.jsonl`), run.out);
    save(measure({ mode: "session", variant, task: t.id, rep, step: i + 1 }, t, run, repo));
  }
}

const queue: (() => Promise<void>)[] = SESSION
  ? VARIANTS.flatMap((v) => Array.from({ length: REPS }, (_, r) => () => session(v, r + 1)))
  : VARIANTS.flatMap((v) => tasks.filter((t) => !(v === "messy" && t.messy === null)).flatMap((t) => Array.from({ length: REPS }, (_, r) => () => single(v, t, r + 1))));
console.log(`${queue.length} ${SESSION ? "sessions" : "runs"}, model ${MODEL}, ${JOBS} at a time → ${RUNS}`);
await Promise.all(
  Array.from({ length: JOBS }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await job();
  }),
);
console.log(`\nDone: npx tsx bench/report.ts ${RUNS}`);
