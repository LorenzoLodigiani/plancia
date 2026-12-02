/**
 * The handoff from one session of the agent to the next: a note in `.plancia/inbox/` whose facts the command
 * checks, so the session that hands over writes only what it alone knows. And the way back to everything
 * else: the conversation that wrote the note, searched a few lines at a time, never loaded whole.
 *
 * Pure functions: `main.ts` gathers git, the session record and the transcript, and writes the file.
 */
import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ClosedItem } from "@plancia/core";

export const INBOX = ".plancia/inbox";

export interface HandoffInput {
  project: string;
  /** YYYY-MM-DD and HH:MM, local time. */
  date: string;
  time: string;
  /** The session that writes the note, when the agent says it (Claude Code: CLAUDE_CODE_SESSION_ID). */
  session?: string;
  /** Whether that session's conversation can be searched on this machine. */
  searchable: boolean;
  /** The name of the session the note is for. */
  to?: string;
  branch: string | null;
  /** Commits not pushed and not pulled, when the branch has an upstream. */
  ahead: number | null;
  behind: number | null;
  /** The session's commits, oldest first, with the items each closed. */
  commits: { sha: string; subject: string; closed: ClosedItem[] }[];
  /** Whether those are every commit of the author since the session began, those of parallel sessions included. */
  allCommits: boolean;
  /** Items closed in files not committed yet. */
  uncommitted: ClosedItem[];
  /** Files changed and not committed. */
  files: string[];
  /** Files the session edited, oldest first. */
  edited: string[];
}

export interface HandoffText {
  title: string;
  opening: (project: string) => string;
  readOnly: string;
  readOnlyLine: string;
  whereWeStand: string;
  checked: (time: string) => string;
  branch: (branch: string, ahead: number | null, behind: number | null) => string;
  commits: string;
  closedIn: (ids: string) => string;
  notCommitted: string;
  closedNotCommitted: string;
  edited: string;
  allCommits: string;
  goal: string;
  discarded: string;
  discardedLine: string;
  userSaid: string;
  userSaidLine: string;
  waiting: string;
  decisions: string;
  technical: string;
  technicalLine: string;
  missing: string;
  search: (id: string) => string;
  noSearch: string;
}

const list = (xs: string[], n = 12) => (xs.length > n ? [...xs.slice(0, n), `+${xs.length - n}`] : xs).join(", ");

/** The first characters of a session's ID: enough to find its conversation, short enough to type. */
export const shortId = (id: string) => id.slice(0, 8);

/**
 * The commits of the session among the author's: those that touch a file it edited. Another session open in
 * parallel commits as the same author; its commits touch none of these files. Without the files the session
 * edited (no record of the hooks, or nothing recorded), every commit is kept and `all` says so.
 */
export function sessionCommits<C extends { files: string[] }>(commits: C[], edited: string[]): { commits: C[]; all: boolean } {
  if (!edited.length) return { commits, all: true };
  const mine = new Set(edited);
  return { commits: commits.filter((c) => c.files.some((f) => mine.has(f))), all: false };
}

/**
 * The note: front matter, a first line `plancia today` shows, the sections the agent writes (`<…>`), and the
 * facts the command checked. The agent deletes the sections it leaves empty.
 */
export function handoffSkeleton(input: HandoffInput, t: HandoffText): string {
  const front = ["---", "kind: handoff", ...(input.session ? [`from: ${input.session}`] : []), ...(input.to ? [`to: ${input.to}`] : []), `written: ${input.date} ${input.time}`, "---"];
  // A blank line after every heading: Markdown wants one before the list that follows.
  const section = (title: string, ...lines: string[]) => [`## ${title}`, "", ...lines, ""];
  const checked: string[] = [];
  if (input.branch) checked.push(`- ${t.branch(input.branch, input.ahead, input.behind)}`);
  for (const c of input.commits) {
    const closed = c.closed.length ? ` (${t.closedIn(c.closed.map((o) => o.id).join(", "))})` : "";
    checked.push(`- ${t.commits} \`${c.sha.slice(0, 7)}\` ${c.subject}${closed}`);
  }
  if (input.allCommits && input.commits.length) checked.push(`- ${t.allCommits}`);
  if (input.uncommitted.length) checked.push(`- ${t.closedNotCommitted}: ${input.uncommitted.map((o) => `${o.id} ${o.title}`).join("; ")}`);
  if (input.files.length) checked.push(`- ${t.notCommitted}: ${list(input.files)}`);
  if (input.edited.length) checked.push(`- ${t.edited}: ${list(input.edited)}`);
  const out = [
    ...front,
    `# ${t.title}`,
    "",
    t.opening(input.project),
    "",
    ...section(t.readOnly, t.readOnlyLine),
    ...section(t.whereWeStand, "<…>"),
    ...(checked.length ? section(t.checked(input.time), ...checked) : [`## ${t.checked(input.time)}`, ""]),
    ...section(t.goal, "<…>"),
    ...section(t.discarded, t.discardedLine),
    ...section(t.userSaid, t.userSaidLine),
    ...section(t.waiting, "<…>"),
    ...section(t.decisions, "<…>"),
    ...section(t.technical, t.technicalLine),
    ...section(t.missing, input.session && input.searchable ? t.search(shortId(input.session)) : t.noSearch),
  ];
  return out.join("\n");
}

/** The note's file: `.plancia/inbox/<date>-handoff-<to | HHMM>.md`, with a number when that one is taken. */
export function handoffPath(date: string, time: string, to: string | undefined, taken: (p: string) => boolean): string {
  const slug = (to ?? time.replace(":", "")).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || time.replace(":", "");
  const base = `${INBOX}/${date}-handoff-${slug}`;
  if (!taken(`${base}.md`)) return `${base}.md`;
  for (let n = 2; ; n++) if (!taken(`${base}-${n}.md`)) return `${base}-${n}.md`;
}

/** Whether a note of the inbox is a handoff: `kind: handoff` in its front matter. */
export function isHandoff(text: string): boolean {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  return Boolean(m && /^kind:\s*["']?handoff["']?\s*$/m.test(m[1]!));
}

// ---------------------------------------------------------------- the conversation behind a note

/** One message of a conversation: who wrote it (the person, the agent, a call to a tool, its result) and its text. */
export interface Entry {
  n: number;
  /** ISO time, when the transcript has it. */
  time: string | null;
  role: "user" | "agent" | "call" | "tool";
  text: string;
}

type Block = { type?: string; text?: unknown; content?: unknown; name?: unknown; input?: unknown };

const textOf = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(textOf).filter(Boolean).join("\n");
  if (v && typeof v === "object") {
    const b = v as Block;
    if (typeof b.text === "string") return b.text;
    if (b.content !== undefined) return textOf(b.content);
  }
  return "";
};

/**
 * The messages of a Claude Code transcript (one JSON object per line), numbered from 1 in order. What the
 * agent's tools injected (`isMeta`) and its thinking are left out; every other line that is not a message too.
 */
export function transcriptEntries(jsonl: string): Entry[] {
  const out: Entry[] = [];
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    let raw: { type?: unknown; isMeta?: unknown; timestamp?: unknown; message?: { content?: unknown } };
    try {
      raw = JSON.parse(line);
    } catch {
      continue;
    }
    if ((raw.type !== "user" && raw.type !== "assistant") || raw.isMeta === true) continue;
    const time = typeof raw.timestamp === "string" ? raw.timestamp : null;
    const content = raw.message?.content;
    const blocks: Block[] = typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? (content as Block[]) : [];
    let role: Entry["role"] | null = null;
    const parts: string[] = [];
    for (const b of blocks) {
      if (b.type === "text" && typeof b.text === "string") {
        role ??= raw.type === "user" ? "user" : "agent";
        parts.push(b.text);
      } else if (b.type === "tool_use") {
        role ??= "call";
        parts.push(`${typeof b.name === "string" ? b.name : "tool"} ${JSON.stringify(b.input ?? {})}`);
      } else if (b.type === "tool_result") {
        role ??= "tool";
        parts.push(textOf(b.content));
      }
    }
    const text = parts.join("\n").trim();
    if (role && text) out.push({ n: out.length + 1, time, role, text });
  }
  return out;
}

/** When a conversation started: the first time its transcript records, read from its first lines. */
export function transcriptStart(head: string): Date | null {
  for (const line of head.split("\n")) {
    const m = /"timestamp"\s*:\s*"([^"]+)"/.exec(line);
    if (m && !Number.isNaN(Date.parse(m[1]!))) return new Date(m[1]!);
  }
  return null;
}

export interface Match {
  entry: Entry;
  snippet: string;
}

/**
 * The entries that hold every word asked (case ignored), oldest first, each with the text around the first
 * word: `width` characters at most, on one line.
 */
export function searchEntries(entries: Entry[], words: string[], width = 240): Match[] {
  const asked = words.map((w) => w.toLowerCase()).filter(Boolean);
  if (!asked.length) return [];
  const out: Match[] = [];
  for (const entry of entries) {
    const low = entry.text.toLowerCase();
    if (!asked.every((w) => low.includes(w))) continue;
    const at = low.indexOf(asked[0]!);
    const from = Math.max(0, at - Math.floor(width / 3));
    const flat = entry.text.slice(from, from + width).replace(/\s+/g, " ").trim();
    out.push({ entry, snippet: `${from > 0 ? "…" : ""}${flat}${from + width < entry.text.length ? "…" : ""}` });
  }
  return out;
}

/** HH:MM of an entry, in local time. */
export const clockOf = (iso: string | null) => (iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toTimeString().slice(0, 5) : "--:--");

/** Where Claude Code keeps its conversations: `$CLAUDE_CONFIG_DIR/projects`, otherwise `~/.claude/projects`. */
export function transcriptRoot(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  return path.join(env.CLAUDE_CONFIG_DIR?.trim() || path.join(home, ".claude"), "projects");
}

/** The transcripts whose session ID starts with `id`, in every project folder. */
export function findTranscripts(id: string, root = transcriptRoot()): string[] {
  if (!/^[A-Za-z0-9_-]{4,}$/.test(id) || !existsSync(root)) return [];
  const out: string[] = [];
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    let files: string[];
    try {
      files = readdirSync(path.join(root, dir.name));
    } catch {
      continue;
    }
    for (const f of files) if (f.startsWith(id) && f.endsWith(".jsonl")) out.push(path.join(root, dir.name, f));
  }
  return out.sort();
}
