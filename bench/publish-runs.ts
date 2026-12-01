/**
 * Copies the measurements of runs into results/runs/<timestamp>/, which git keeps: config.json without any
 * path of the machine that ran them, and results.jsonl (one line per run: answer, right or not, tokens,
 * turns, cost), and questions.json, the questions as they were asked. The transcripts stay out: they hold the system prompt and the whole session.
 *
 *   npx tsx bench/publish-runs.ts bench/runs/<timestamp> [bench/runs/<timestamp>…]
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dirs = process.argv.slice(2);
if (!dirs.length) throw new Error("usage: publish-runs.ts bench/runs/<timestamp>…");
for (const dir of dirs) {
  const name = path.basename(dir);
  const out = path.join("bench/results/runs", name);
  mkdirSync(out, { recursive: true });
  const { bin: _bin, questions, ...config } = JSON.parse(readFileSync(path.join(dir, "config.json"), "utf8"));
  const q = typeof questions === "string" ? path.basename(questions) : questions;
  writeFileSync(path.join(out, "config.json"), `${JSON.stringify({ ...config, ...(q ? { questions: q } : {}) }, null, 2)}\n`);
  writeFileSync(path.join(out, "results.jsonl"), readFileSync(path.join(dir, "results.jsonl"), "utf8"));
  if (existsSync(path.join(dir, "questions.json"))) copyFileSync(path.join(dir, "questions.json"), path.join(out, "questions.json"));
  console.log(out);
}
