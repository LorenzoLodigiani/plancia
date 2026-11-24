/**
 * Summarises one or more benchmark runs: per task and layout, medians of tokens and turns, accuracy and
 * conventions kept; for sessions, the totals of a whole conversation. The first layout is the baseline.
 *
 *   npx tsx bench/report.ts bench/runs/<timestamp> [bench/runs/<timestamp>…]
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const dirs = process.argv.slice(2);
if (!dirs.length) throw new Error("usage: report.ts bench/runs/<timestamp>…");

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2) : 0;
};
const k = (n: number) => `${(n / 1000).toFixed(1)}k`;
const pct = (a: number, b: number) => (b ? `${a <= b ? "−" : "+"}${Math.abs(Math.round((1 - a / b) * 100))}%` : "–");

for (const dir of dirs) {
  const rows = readFileSync(path.join(dir, "results.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const config = JSON.parse(readFileSync(path.join(dir, "config.json"), "utf8"));
  const variants: string[] = config.variants;
  const tasks: string[] = config.tasks;
  const base = variants[0]!;
  const of = (v: string, t?: string) => rows.filter((r) => r.variant === v && (!t || r.task === t));
  const right = (rs: any[]) => `${rs.filter((x) => x.ok).length}/${rs.length}`;
  const kept = (rs: any[]) => `${rs.filter((x) => x.conventions).length}/${rs.length}`;

  if (config.session) {
    console.log(`# Long session ${path.basename(dir)}\n\nModel ${config.model}, ${config.reps} sessions per layout, ${tasks.length} requests each in one conversation (${tasks.join(", ")}). Medians over sessions.\n`);
    console.log(`| Layout | Read from repo | Total input | Context at the end | Turns | Right | Conventions kept | Cost |\n|---|---|---|---|---|---|---|---|`);
    const tot: Record<string, Record<string, number>> = {};
    for (const v of variants) {
      const sessions = [...new Set(of(v).map((r) => r.rep))].map((rep) => of(v).filter((r) => r.rep === rep).sort((a, b) => a.step - b.step));
      const sum = (f: string) => median(sessions.map((s) => s.reduce((n, r) => n + r[f], 0)));
      tot[v] = { read: sum("toolResultTokens"), input: sum("inputTotal"), turns: sum("turns"), cost: sum("costUsd"), end: median(sessions.map((s) => s.at(-1)!.firstContext)) };
      const all = of(v);
      console.log(`| ${v} | ${k(tot[v]!.read)} | ${k(tot[v]!.input)} | ${k(tot[v]!.end)} | ${tot[v]!.turns} | ${right(all)} | ${kept(all.filter((r) => r.task.startsWith("w")))} | $${tot[v]!.cost.toFixed(2)} |`);
    }
    for (const v of variants.slice(1)) console.log(`\n${v} vs ${base}: read ${pct(tot[v]!.read, tot[base]!.read)}, total input ${pct(tot[v]!.input, tot[base]!.input)}, turns ${pct(tot[v]!.turns, tot[base]!.turns)}, cost ${pct(tot[v]!.cost, tot[base]!.cost)}.`);
    console.log();
    continue;
  }

  console.log(`# Benchmark ${path.basename(dir)}\n\nModel ${config.model}, ${config.reps} runs per task and layout. Medians. Each cell: read from repo · total input · turns · right.\n`);
  console.log(`| Task | ${variants.join(" | ")} |\n|---|${variants.map(() => "---").join("|")}|`);
  for (const t of tasks) {
    const cells = variants.map((v) => {
      const r = of(v, t);
      return `${k(median(r.map((x) => x.toolResultTokens)))} · ${k(median(r.map((x) => x.inputTotal)))} · ${median(r.map((x) => x.turns))} · ${right(r)}`;
    });
    console.log(`| ${t} | ${cells.join(" | ")} |`);
  }
  console.log(`\n## Totals (sum of the per-task medians)\n\n| Layout | Read from repo | Total input | Output | Turns | Right | Conventions kept (writes) | Cost |\n|---|---|---|---|---|---|---|---|`);
  const sums: Record<string, Record<string, number>> = {};
  for (const v of variants) {
    const s = (f: string) => tasks.reduce((n, t) => n + median(of(v, t).map((x) => x[f])), 0);
    sums[v] = { read: s("toolResultTokens"), input: s("inputTotal"), output: s("outputTotal"), turns: s("turns"), cost: s("costUsd") };
    const all = of(v);
    console.log(`| ${v} | ${k(sums[v]!.read)} | ${k(sums[v]!.input)} | ${k(sums[v]!.output)} | ${sums[v]!.turns} | ${right(all)} | ${kept(all.filter((r) => r.task.startsWith("w")))} | $${sums[v]!.cost.toFixed(2)} |`);
  }
  for (const v of variants.slice(1)) console.log(`\n${v} vs ${base}: read ${pct(sums[v]!.read, sums[base]!.read)}, total input ${pct(sums[v]!.input, sums[base]!.input)}, turns ${pct(sums[v]!.turns, sums[base]!.turns)}, cost ${pct(sums[v]!.cost, sums[base]!.cost)}.`);
  console.log();
}
console.log(`"Read from repo" = text returned by tools (Read, Bash, Grep…), about 4 characters per token. "Total input" = every token sent to the model over all turns, cache included. "Conventions kept" = after a write, the repo's own rules were followed too (archive, panel, log, date).`);
