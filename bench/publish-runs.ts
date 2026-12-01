/**
 * Copies the measurements of runs into results/runs/<timestamp>/, which git keeps: config.json without any
 * path of the machine that ran them, and results.jsonl (one line per run: answer, right or not, tokens,
 * turns, cost), questions.json, the questions as they were asked, and calls.jsonl: for every run, the model
 * and the Claude Code version that answered and each tool call with its input, paths made relative to the
 * run's copy of the repo. The rest of the transcripts stays out: they hold the system prompt and the whole session.
 *
 *   npx tsx bench/publish-runs.ts bench/runs/<timestamp> [bench/runs/<timestamp>…]
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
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
  writeFileSync(path.join(out, "calls.jsonl"), callsOf(dir));
  console.log(out);
}

/** One line per run (and per step of a session): who answered, and the tool calls, without local paths. */
function callsOf(dir: string): string {
  const lines: string[] = [];
  for (const run of readdirSync(dir).sort()) {
    const runDir = path.join(dir, run);
    if (!statSync(runDir).isDirectory() || run === "bin") continue;
    const streams = readdirSync(runDir).filter((f) => /^stream(-\d+)?\.jsonl$/.test(f)).sort((a, b) => Number(/\d+/.exec(a)?.[0] ?? 0) - Number(/\d+/.exec(b)?.[0] ?? 0));
    for (const f of streams) {
      let model: string | null = null;
      let claudeVersion: string | null = null;
      let root: string | null = null;
      const calls: { tool: string; input: Record<string, unknown> }[] = [];
      for (const raw of readFileSync(path.join(runDir, f), "utf8").split("\n")) {
        if (!raw.trim()) continue;
        let e: any;
        try {
          e = JSON.parse(raw);
        } catch {
          continue;
        }
        if (e.type === "system" && e.subtype === "init") {
          model = e.model ?? null;
          claudeVersion = e.claude_code_version ?? null;
          root = e.cwd ?? null;
        }
        if (e.type !== "assistant") continue;
        for (const b of e.message?.content ?? []) {
          if (b.type !== "tool_use") continue;
          const input: Record<string, unknown> = {};
          for (const k of ["command", "file_path", "path", "pattern", "glob", "offset", "limit"]) if (b.input?.[k] !== undefined) input[k] = clean(b.input[k], root);
          calls.push({ tool: b.name, input });
        }
      }
      const step = /-(\d+)\.jsonl$/.exec(f)?.[1];
      lines.push(JSON.stringify({ run, ...(step ? { step: Number(step) } : {}), model, claudeVersion, calls }));
    }
  }
  return lines.length ? `${lines.join("\n")}\n` : "";
}

/** A value of a tool input with the run's absolute paths taken out: `repo/` stands for the copy of the repo. */
function clean(v: unknown, root: string | null): unknown {
  if (typeof v !== "string") return v;
  let s = v;
  if (root) s = s.split(`${root}/`).join("").split(root).join(".");
  // The agent's scratchpad lives under the temp folder, named after the user's path: `$TMP`.
  s = s.replace(/\/(?:private\/)?(?:tmp|var\/folders)\/[^\s"']*?scratchpad/g, "$TMP/scratchpad");
  s = s.replace(/\/(?:Users|home)\/[^/\s"']+/g, "~");
  return s.length > 600 ? `${s.slice(0, 600)}…` : s;
}
