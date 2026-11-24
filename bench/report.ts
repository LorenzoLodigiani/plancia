/**
 * Summarises a benchmark run: per task and per layout, medians of tokens and turns, and accuracy.
 *
 *   npx tsx bench/report.ts bench/runs/<timestamp>
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("usage: report.ts bench/runs/<timestamp>");
const rows = readFileSync(path.join(dir, "results.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const config = JSON.parse(readFileSync(path.join(dir, "config.json"), "utf8"));

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2) : 0;
};
const k = (n: number) => `${(n / 1000).toFixed(1)}k`;
const pct = (a: number, b: number) => (b ? `${a <= b ? "−" : "+"}${Math.abs(Math.round((1 - a / b) * 100))}%` : "–");

const variants: string[] = config.variants;
const tasks: string[] = config.tasks;
const [base, other] = [variants[0]!, variants[1]];
const of = (v: string, t?: string) => rows.filter((r) => r.variant === v && (!t || r.task === t));

console.log(`# Benchmark ${path.basename(dir)}\n\nModel ${config.model}, ${config.reps} runs per task and layout. Medians.\n`);
console.log(`| Task | ${variants.map((v) => `${v}: read from repo · total input · turns · right`).join(" | ")}${other ? " | read from repo" : ""} |`);
console.log(`|---|${variants.map(() => "---").join("|")}${other ? "|---" : ""}|`);
for (const t of tasks) {
  const cells = variants.map((v) => {
    const r = of(v, t);
    return `${k(median(r.map((x) => x.toolResultTokens)))} · ${k(median(r.map((x) => x.inputTotal)))} · ${median(r.map((x) => x.turns))} · ${r.filter((x) => x.ok).length}/${r.length}`;
  });
  const diff = other ? ` | ${pct(median(of(other, t).map((x) => x.toolResultTokens)), median(of(base, t).map((x) => x.toolResultTokens)))}` : "";
  console.log(`| ${t} | ${cells.join(" | ")}${diff} |`);
}

console.log(`\n## Totals (sum of the per-task medians)\n`);
console.log(`| Layout | Read from repo | Total input | Output | Turns | Right | Cost |\n|---|---|---|---|---|---|---|`);
const sums: Record<string, Record<string, number>> = {};
for (const v of variants) {
  const s = (f: string) => tasks.reduce((n, t) => n + median(of(v, t).map((x) => x[f])), 0);
  sums[v] = { read: s("toolResultTokens"), input: s("inputTotal"), output: s("outputTotal"), turns: s("turns"), cost: s("costUsd"), first: median(of(v).map((x) => x.firstContext)) };
  const all = of(v);
  console.log(`| ${v} | ${k(sums[v]!.read)} | ${k(sums[v]!.input)} | ${k(sums[v]!.output)} | ${sums[v]!.turns} | ${all.filter((x) => x.ok).length}/${all.length} | $${sums[v]!.cost.toFixed(2)} |`);
}
if (other) {
  const a = sums[other]!;
  const b = sums[base]!;
  console.log(`\n${other} vs ${base}: read from repo ${pct(a.read, b.read)}, total input ${pct(a.input, b.input)}, turns ${pct(a.turns, b.turns)}, cost ${pct(a.cost, b.cost)}. Starting context ${k(b.first)} vs ${k(a.first)}.`);
}
console.log(`\n"Read from repo" = text returned by tools (Read, Bash, Grep…), about 4 characters per token. "Total input" = every token sent to the model over all turns, cache included.`);
