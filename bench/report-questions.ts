/**
 * Summarises runs of the wider question set (questions.ts): right answers by kind of question, layout and
 * model, with the cost of getting them, and every wrong answer next to the expected one.
 *
 *   npx tsx bench/report-questions.ts bench/runs/<timestamp> [bench/runs/<timestamp>…]
 *
 * Only the questions of bench/out/questions.json count, matched by their text. When a question was asked
 * in more than one of the runs given for the same model and layout, the later run counts.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const dirs = process.argv.slice(2);
if (!dirs.length) throw new Error("usage: report-questions.ts bench/runs/<timestamp>…");

interface Row { variant: string; task: string; rep: number; ok: boolean; answer: unknown; toolResultTokens: number; inputTotal: number; turns: number; costUsd: number; calls: Record<string, number>; error?: string }
type Scored = Row & { model: string; group: string; expected: unknown; prompt: string; usedPlancia: boolean };
const current = new Map((JSON.parse(readFileSync("bench/out/questions.json", "utf8")).tasks as { id: string; group: string; expected: unknown; prompt: string; messy?: { expected: unknown } | null }[]).map((q) => [q.prompt, q]));
const latest = new Map<string, Scored>();
/** Whether a tool call of the run ran the plancia command. */
const usedPlancia = (dir: string, r: Row) => {
  const f = path.join(dir, `${r.variant}-${r.task}-${r.rep}`, "stream.jsonl");
  if (!existsSync(f)) return false;
  return readFileSync(f, "utf8").split("\n").some((l) => l.includes('"tool_use"') && /\bplancia (show|find|radius|today|read|map|check)\b/.test(l));
};
for (const dir of dirs) {
  const config = JSON.parse(readFileSync(path.join(dir, "config.json"), "utf8"));
  const asked = existsSync(path.join(dir, "questions.json")) ? path.join(dir, "questions.json") : config.questions;
  const qs = new Map((JSON.parse(readFileSync(asked, "utf8")).tasks as { id: string; group: string; expected: unknown; prompt: string; messy?: { expected: unknown } | null }[]).map((q) => [q.id, q]));
  for (const line of readFileSync(path.join(dir, "results.jsonl"), "utf8").trim().split("\n")) {
    const r = JSON.parse(line) as Row;
    const q = current.get(qs.get(r.task)!.prompt);
    if (!q) continue; // a question since dropped from the set
    latest.set(`${config.model}|${r.variant}|${q.prompt}`, { ...r, task: q.id, model: config.model, group: q.group, expected: r.variant === "messy" && q.messy ? q.messy.expected : q.expected, prompt: q.prompt, usedPlancia: usedPlancia(dir, r) });
  }
}
const all = [...latest.values()];

const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");
const right = (rs: Row[]) => `${rs.filter((r) => r.ok).length}/${rs.length}`;
const mean = (rs: Row[], f: (r: Row) => number) => rs.reduce((s, r) => s + f(r), 0) / Math.max(1, rs.length);
/** 95% Wilson interval of a proportion, as "a-b%". */
const wilson = (ok: number, n: number) => {
  if (!n) return "–";
  const z = 1.96, p = ok / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return `${Math.round(100 * Math.max(0, c - h))}-${Math.round(100 * Math.min(1, c + h))}%`;
};

const groups = [...new Set(all.map((r) => r.group))];
const runs = [...new Set(all.map((r) => `${r.model}|${r.variant}`))];
console.log(`# Questions: ${current.size}, fewer where a layout does not hold the fact (messy: no phase of a task, no date of an open decision)\n`);
console.log(`One run per question, layout and model. Right = the answer after "ANSWER:" equals the expected one (case, punctuation and order of lists do not count). The interval is the 95% Wilson interval over the questions.\n`);
console.log(`| Model | Layout | ${groups.join(" | ")} | All | 95% interval | Read (mean) | Turns (mean) | Used plancia | Cost |`);
console.log(`|---|---|${groups.map(() => "---").join("|")}|---|---|---|---|---|---|`);
for (const key of runs) {
  const [model, variant] = key.split("|");
  const rs = all.filter((r) => r.model === model && r.variant === variant);
  const used = rs.filter((r) => r.usedPlancia).length;
  const ok = rs.filter((r) => r.ok).length;
  console.log(`| ${model} | ${variant} | ${groups.map((g) => right(rs.filter((r) => r.group === g))).join(" | ")} | **${ok}/${rs.length} (${pct(ok, rs.length)})** | ${wilson(ok, rs.length)} | ${(mean(rs, (r) => r.toolResultTokens) / 1000).toFixed(1)}k | ${mean(rs, (r) => r.turns).toFixed(1)} | ${variant === "plancia" ? `${used}/${rs.length}` : "–"} | $${rs.reduce((s, r) => s + r.costUsd, 0).toFixed(2)} |`);
}
console.log(`\n"Read" = text returned by tools per question, about 4 characters per token.`);

const wrong = all.filter((r) => !r.ok);
if (wrong.length) {
  console.log(`\n## Wrong answers (${wrong.length})\n`);
  console.log(`| Model | Layout | Question | Answer | Expected |\n|---|---|---|---|---|`);
  const cell = (v: unknown) => `\`${JSON.stringify(v ?? null).slice(0, 80).replace(/\|/g, "\\|")}\``;
  for (const r of wrong.sort((a, b) => a.task.localeCompare(b.task) || a.model.localeCompare(b.model) || a.variant.localeCompare(b.variant))) {
    console.log(`| ${r.model} | ${r.variant} | ${r.task} | ${r.error ? `error: ${r.error.slice(0, 40)}` : cell(r.answer)} | ${cell(r.expected)} |`);
  }
}
