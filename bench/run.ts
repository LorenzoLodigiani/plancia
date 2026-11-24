/**
 * Runs every task on every layout with Claude Code in headless mode, isolated from the user's setup
 * (no user settings, hooks, plugins, MCP servers or skills; the repo's own CLAUDE.md is loaded),
 * and records tokens, turns, cost and whether the answer is right.
 *
 *   CLAUDE_BIN=/path/to/claude npx tsx bench/run.ts [--model sonnet] [--reps 3] [--jobs 4]
 *        [--variants flat,levelled] [--tasks q1-due-soon,w1-close]
 *
 * Needs bench/out from generate.ts. Writes bench/runs/<timestamp>/results.jsonl; see report.ts.
 */
import { spawn, execFileSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (k: string, d: string) => (args.includes(k) ? args[args.indexOf(k) + 1]! : d);
const OUT = opt("--out", "bench/out");
const MODEL = opt("--model", "sonnet");
const REPS = Number(opt("--reps", "3"));
const JOBS = Number(opt("--jobs", "4"));
const VARIANTS = opt("--variants", "flat,levelled").split(",");
const BIN = process.env.CLAUDE_BIN || "claude";

interface Task {
  id: string;
  kind: "read" | "write";
  prompt: string;
  expected: unknown;
}
const { today, tasks: all } = JSON.parse(readFileSync(path.join(OUT, "tasks.json"), "utf8")) as { today: string; tasks: Task[] };
const only = opt("--tasks", "");
const tasks = only ? all.filter((t) => only.split(",").includes(t.id)) : all;

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const RUNS = path.join("bench/runs", stamp);
mkdirSync(RUNS, { recursive: true });
writeFileSync(path.join(RUNS, "config.json"), JSON.stringify({ model: MODEL, reps: REPS, variants: VARIANTS, tasks: tasks.map((t) => t.id), today, bin: BIN }, null, 2));

// Tools that have nothing to do with reading a repo; Task is off so all reading stays in the measured thread.
const DISALLOWED = ["Task", "Agent", "WebSearch", "WebFetch", "Artifact", "ArtifactComments", "ArtifactData", "CronCreate", "CronDelete", "CronList", "DesignSync", "EnterWorktree", "ExitWorktree", "ListAgents", "Monitor", "PushNotification", "RemoteTrigger", "ReportFindings", "ScheduleWakeup", "SendMessage", "TaskStop", "NotebookEdit"];

const prompt = (t: Task) => `Today is ${today}. ${t.prompt}\nUse the files in this repository. End your reply with one line: ANSWER: <json>`;

interface Result {
  variant: string;
  task: string;
  rep: number;
  ok: boolean;
  answer: unknown;
  firstContext: number;
  inputTotal: number;
  outputTotal: number;
  toolResultTokens: number;
  calls: Record<string, number>;
  turns: number;
  costUsd: number;
  ms: number;
  error?: string;
}

function runOne(variant: string, t: Task, rep: number): Promise<Result> {
  const dir = path.join(RUNS, `${variant}-${t.id}-${rep}`);
  const repo = path.join(dir, "repo");
  cpSync(path.join(OUT, variant), repo, { recursive: true });
  const git = (...a: string[]) => execFileSync("git", ["-C", repo, ...a], { stdio: "ignore" });
  git("init", "-q");
  git("add", "-A");
  git("-c", "user.name=bench", "-c", "user.email=bench@example.com", "commit", "-qm", "start");

  const argv = ["-p", prompt(t), "--model", MODEL, "--setting-sources", "project", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}', "--disable-slash-commands", "--no-session-persistence", "--output-format", "stream-json", "--verbose", "--permission-mode", "bypassPermissions", "--disallowedTools", ...DISALLOWED];
  const t0 = Date.now();
  return new Promise((resolve) => {
    const p = spawn(BIN, argv, { cwd: repo, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", () => {
      writeFileSync(path.join(dir, "stream.jsonl"), out);
      resolve(measure(variant, t, rep, out, repo, Date.now() - t0, err));
    });
  });
}

function measure(variant: string, t: Task, rep: number, stream: string, repo: string, ms: number, err: string): Result {
  const usage = new Map<string, { ctx: number; out: number }>();
  const names = new Map<string, string>();
  const calls: Record<string, number> = {};
  let toolChars = 0;
  let final: { result?: string; total_cost_usd?: number; num_turns?: number } = {};
  for (const line of stream.split("\n")) {
    if (!line.trim()) continue;
    let e: any;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.type === "assistant") {
      const m = e.message;
      const u = m.usage ?? {};
      usage.set(m.id, { ctx: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), out: u.output_tokens ?? 0 });
      for (const b of m.content ?? []) if (b.type === "tool_use") {
        names.set(b.id, b.name);
        calls[b.name] = (calls[b.name] ?? 0) + 1;
      }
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
  return {
    variant,
    task: t.id,
    rep,
    ok: score(t, answer, repo, variant),
    answer,
    firstContext: ctx[0]?.ctx ?? 0,
    inputTotal: ctx.reduce((n, x) => n + x.ctx, 0),
    outputTotal: ctx.reduce((n, x) => n + x.out, 0),
    toolResultTokens: Math.round(toolChars / 4),
    calls,
    turns: final.num_turns ?? ctx.length,
    costUsd: final.total_cost_usd ?? 0,
    ms,
    ...(text ? {} : { error: err.slice(0, 500) || "no result" }),
  };
}

// ---------------------------------------------------------------- scoring

const norm = (v: unknown): unknown => (Array.isArray(v) ? [...v].map((x) => String(x).trim()).sort() : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)])) : typeof v === "string" ? v.trim() : v);
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

function mdFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (f === ".git") return [];
    return statSync(p).isDirectory() ? mdFiles(p) : f.endsWith(".md") ? [p] : [];
  });
}

function score(t: Task, answer: unknown, repo: string, variant: string): boolean {
  if (t.kind === "read") return same(answer, t.expected);
  const lines = mdFiles(repo).flatMap((f) => readFileSync(f, "utf8").split("\n"));
  if (t.id === "w1-close") {
    const id = (t.expected as { task: string }).task;
    const rows = lines.filter((l) => l.includes(`**${id} ·`));
    return rows.some((l) => l.startsWith("- [x]")) && !rows.some((l) => /^- \[[ ~!]\]/.test(l));
  }
  if (t.id === "w2-decision") {
    const id = (t.expected as { id: string }).id;
    const index = readFileSync(path.join(repo, variant === "flat" ? "DECISIONS.md" : "business/decisions.md"), "utf8");
    return same(answer, id) && index.split("\n").some((l) => l.includes(id) && /annual/i.test(l));
  }
  return false;
}

// ---------------------------------------------------------------- queue

const queue = VARIANTS.flatMap((v) => tasks.flatMap((t) => Array.from({ length: REPS }, (_, r) => [v, t, r + 1] as const)));
const file = path.join(RUNS, "results.jsonl");
let done = 0;
async function worker() {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const r = await runOne(...job);
    appendFileSync(file, JSON.stringify(r) + "\n");
    done++;
    console.log(`${done}  ${r.variant.padEnd(9)} ${r.task.padEnd(14)} #${r.rep}  ${r.ok ? "ok " : "NO "} input ${(r.inputTotal / 1000).toFixed(0)}k  tools ${(r.toolResultTokens / 1000).toFixed(1)}k  turns ${r.turns}  $${r.costUsd.toFixed(3)}${r.error ? `  ERROR ${r.error.slice(0, 80)}` : ""}`);
  }
}
console.log(`${queue.length} runs, model ${MODEL}, ${JOBS} at a time → ${RUNS}`);
await Promise.all(Array.from({ length: JOBS }, worker));
console.log(`\nDone: npx tsx bench/report.ts ${RUNS}`);
