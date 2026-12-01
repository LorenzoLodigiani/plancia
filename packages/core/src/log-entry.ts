import picomatch from "picomatch";
import { statusKind } from "./conventions.ts";
import { readItems } from "./formats.ts";
import { parseMarkdown } from "./markdown.ts";
import type { Schema } from "./schema.ts";

/**
 * The skeleton of a log entry (1.31): what the session closed and committed, from git, so the agent writes
 * only the sentences. `plancia log` gathers the versions of the files; the rules are here.
 */

export interface ClosedItem {
  type: string;
  id: string;
  title: string;
}

/**
 * The items done in `after` that were not done in `before`: closed, taken, or new and done already (a decision
 * written as taken). Each map holds the files one change touched, as they were and as they are (null: absent).
 * A done item that only moved (to its archive) is not new.
 */
export function closedBetween(schema: Schema, before: Map<string, string | null>, after: Map<string, string | null>): ClosedItem[] {
  const done = (files: Map<string, string | null>) => {
    const out = new Map<string, ClosedItem>();
    for (const [type, cfg] of Object.entries(schema.types)) {
      if (cfg.format === "document" || cfg.registry) continue;
      const match = picomatch(cfg.source, { dot: true });
      for (const [p, text] of files) {
        if (text === null || !/\.md$/i.test(p) || !(match(p) || p === cfg.archive)) continue;
        let items;
        try {
          items = readItems(type, cfg, p, parseMarkdown(text));
        } catch {
          continue;
        }
        for (const o of items) if (o.id && statusKind(o.status, schema.status_words) === "done") out.set(`${type}:${o.id}`, { type, id: o.id, title: o.title });
      }
    }
    return out;
  };
  const was = done(before);
  return [...done(after)].filter(([k]) => !was.has(k)).map(([, v]) => v);
}

export interface LogSkeletonInput {
  date: string;
  /** HH:MM */
  time: string;
  author: string;
  /** Today's log as it is, or null when it does not exist yet. */
  log: string | null;
  /** Commits of the session not cited in the log yet, oldest first, each with the items it closed. */
  commits: { sha: string; subject: string; closed: ClosedItem[] }[];
  /** Items closed in the files not committed yet. */
  uncommitted: ClosedItem[];
  /** Files changed and not committed. */
  files: string[];
}

const cut = (s: string, n = 80) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, "")}…`);

const mentions = (log: string | null, word: string) => log !== null && new RegExp(`(?<![\\p{L}\\p{N}.])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}]|\\.\\d)`, "u").test(log);

/**
 * The entry to append to the day's log: its opening (`# Log <date>` for the first of the day, `---` for the
 * next), the heading, one line per item closed and per commit, the files not committed, and the next steps.
 * What the log already cites (an ID, a short sha) is left out. The `<…>` are the agent's to write.
 */
export function logSkeleton(input: LogSkeletonInput): string {
  const out: string[] = [];
  if (input.log === null || input.log.trim() === "") out.push(`# Log ${input.date}`, "");
  else out.push("---", "");
  out.push(`## ${input.time} · ${input.author}`, "");
  const seen = new Set<string>();
  for (const c of input.commits) {
    const short = c.sha.slice(0, 7);
    if (mentions(input.log, short)) continue;
    const closed = c.closed.filter((o) => !mentions(input.log, o.id) && !seen.has(o.id));
    for (const o of closed) seen.add(o.id);
    if (closed.length) out.push(`- ${closed.map((o) => o.id).join(", ")} in \`${short}\`: <what was done> (${closed.map((o) => `${o.id} ${cut(o.title)}`).join("; ")})`);
    else out.push(`- \`${short}\` ${c.subject}: <what was done>`);
  }
  for (const o of input.uncommitted) {
    if (mentions(input.log, o.id) || seen.has(o.id)) continue;
    seen.add(o.id);
    out.push(`- ${o.id}, not committed: <what was done> (${cut(o.title)})`);
  }
  if (input.files.length) out.push(`- Not committed: ${input.files.length > 6 ? `${input.files.slice(0, 6).join(", ")} +${input.files.length - 6}` : input.files.join(", ")}`);
  if (out[out.length - 1] === "") out.push("- <what was done>");
  out.push("", "### Next steps", "- <the next action, with the file to open>", "");
  return out.join("\n");
}
