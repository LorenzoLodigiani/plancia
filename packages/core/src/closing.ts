import picomatch from "picomatch";
import { planArchive, type ArchiveMove, type ArchiveOptions, type FileEdit } from "./archive.ts";
import { statusKind, type StatusWords } from "./conventions.ts";
import { readItems, type ParsedItem } from "./formats.ts";
import { parseMarkdown } from "./markdown.ts";
import { compile, type Schema, type TypeConfig } from "./schema.ts";
import type { Source } from "./source.ts";

/**
 * Closings (1.22, D40). Agents that work in parallel, each in its own git worktree, would all edit the same
 * lines to close an item: its status, the archive, the Status section, the row of the index. Their branches
 * conflict at merge. So an agent in a worktree does not touch those files: it writes what it closed in a file
 * of its own branch, `.plancia/closing/<branch>.md`, one line per item (`- 1.7 · what the Status should say`).
 * Files of different branches never conflict. After the merge, on the main checkout, `plancia closing --write`
 * sets the statuses and archives in one go, and the agent rewrites the Status sections once. Until then the
 * index already counts those items as done: the repo says so.
 */

export const CLOSING_ROOT = ".plancia/closing";

export interface ClosingEntry {
  id: string;
  /** What the item's closing should say in the Status section or the log. */
  note: string | null;
  /** The closing file and the line of this entry. */
  path: string;
  line: number;
}

export const isClosingPath = (p: string) => p.startsWith(`${CLOSING_ROOT}/`) && /\.md$/i.test(p) && !/\/readme\.md$/i.test(p);

/** The file of a branch: its name made safe for a path (`agent/fix-oven` → `agent-fix-oven.md`). */
export function closingPath(branch: string): string {
  const slug = branch
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return `${CLOSING_ROOT}/${slug || "worktree"}.md`;
}

const ENTRY = /^\s*[-*]\s+(?:[✅x]\s+)?([^\s·—]+)(?:\s+[·—]\s+(.*?))?\s*$/u;

/** The entries of a closing file: `- <ID>`, optionally followed by ` · ` and the note. */
export function parseClosings(p: string, text: string): ClosingEntry[] {
  const out: ClosingEntry[] = [];
  text.split(/\r?\n/).forEach((l, i) => {
    const m = ENTRY.exec(l);
    if (m) out.push({ id: m[1]!, note: m[2]?.trim() || null, path: p, line: i + 1 });
  });
  return out;
}

/** The closing file with one more entry; the same ID again replaces its line (a better note). */
export function addClosing(text: string | null, branch: string, id: string, note: string | null): string {
  const entry = `- ${id}${note ? ` · ${note.replace(/\s+/g, " ").trim()}` : ""}`;
  const lines = text === null ? [`# Closed in ${branch}`, "", "Applied on the main checkout after the merge: `plancia closing --write`.", ""] : text.replace(/\n+$/, "").split("\n");
  const at = lines.findIndex((l) => ENTRY.exec(l)?.[1] === id);
  if (at >= 0) lines[at] = entry;
  else lines.push(entry);
  return `${lines.join("\n")}\n`;
}

/** The status a type writes for done: the token of its `statuses` that means done, otherwise the word. */
export function doneStatus(cfg: TypeConfig, words?: StatusWords): { token: string; label: string } | null {
  for (const [token, label] of Object.entries(cfg.statuses ?? {})) if (statusKind(label, words) === "done") return { token, label };
  if (cfg.statuses && Object.keys(cfg.statuses).length) return null;
  const w = words?.done?.[0] ?? "done";
  return { token: w, label: w };
}

/** Items of the `lines` types whose status became done between two versions of a file (by ID). */
export function newlyDone(schema: Schema, file: string, before: string | null, after: string): string[] {
  const out: string[] = [];
  for (const [type, cfg] of Object.entries(schema.types)) {
    if (cfg.format !== "lines" || !picomatch(cfg.source, { dot: true })(file)) continue;
    const was = new Map<string, string | null>();
    if (before !== null) for (const o of readItems(type, cfg, file, parseMarkdown(before))) if (o.id) was.set(o.id, o.status);
    for (const o of readItems(type, cfg, file, parseMarkdown(after))) {
      if (!o.id || statusKind(o.status, schema.status_words) !== "done") continue;
      if (was.has(o.id) && statusKind(was.get(o.id), schema.status_words) !== "done") out.push(o.id);
    }
  }
  return out;
}

export type ClosingProblem = "unknown" | "ambiguous" | "by-hand";

export interface ClosingPlan {
  /** Entries whose item is now done in its file. */
  applied: (ClosingEntry & { type: string; file: string; itemLine: number; title: string })[];
  /** Entries left in their file: no such item, an ID of two items, or a status to set by hand (not a `lines` type). */
  left: (ClosingEntry & { problem: ClosingProblem; where?: string })[];
  moves: ArchiveMove[];
  emptied: { type: string; path: string }[];
  edits: FileEdit[];
  /** ClosingEntry files with every entry applied. */
  removed: string[];
}

/**
 * What applying the closings does: the status of each item set to done in its line, then the archive of every
 * type that has one, then the closing files emptied of what was applied. Reads through the source, writes nothing.
 */
export async function planClosings(source: Source, schema: Schema, closings: ClosingEntry[], options: ArchiveOptions = {}): Promise<ClosingPlan> {
  const all = await source.list();
  const texts = new Map<string, string>();
  const read = async (p: string) => {
    if (!texts.has(p)) texts.set(p, await source.read(p));
    return texts.get(p)!;
  };
  const originals = new Map<string, string>();

  // Every item with an ID, of every type, as its file has it now.
  const found = new Map<string, { type: string; cfg: TypeConfig; item: ParsedItem }[]>();
  for (const [type, cfg] of Object.entries(schema.types)) {
    if (cfg.format === "document") continue;
    const match = picomatch(cfg.source, { dot: true });
    for (const p of all.filter((f) => /\.md$/i.test(f) && match(f))) {
      let items: ParsedItem[];
      try {
        items = readItems(type, cfg, p, parseMarkdown(await read(p)));
      } catch {
        continue; // a file that cannot be parsed has no item to close; `check` names it (file-not-read)
      }
      for (const item of items) {
        if (item.id) found.set(item.id, [...(found.get(item.id) ?? []), { type, cfg, item }]);
      }
    }
  }

  const applied: ClosingPlan["applied"] = [];
  const left: ClosingPlan["left"] = [];
  for (const c of closings) {
    // The same ID in a type's archive and in its file is one item: the archived copy is done already.
    const same = found.get(c.id) ?? [];
    const open = same.filter((x) => statusKind(x.item.status, schema.status_words) !== "done");
    const candidates = open.length ? open : same;
    const types = new Set(candidates.map((x) => x.type));
    if (candidates.length === 0) {
      left.push({ ...c, problem: "unknown" });
      continue;
    }
    if (types.size > 1 || candidates.length > 1) {
      left.push({ ...c, problem: "ambiguous", where: candidates.map((x) => `${x.item.path}:${x.item.line}`).join(", ") });
      continue;
    }
    const { type, cfg, item } = candidates[0]!;
    const base = { ...c, type, file: item.path, itemLine: item.line, title: item.title };
    if (statusKind(item.status, schema.status_words) === "done") {
      applied.push(base);
      continue;
    }
    const done = cfg.format === "lines" ? doneStatus(cfg, schema.status_words) : null;
    const text = await read(item.path);
    // A file with CRLF endings keeps them; its lines are matched without the \r.
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const lines = text.split(/\r?\n/);
    const at = item.line - 1;
    const m = done ? compile(cfg.pattern!, "d").exec(lines[at] ?? "") : null;
    const span = m?.indices?.groups?.["status"] ?? m?.indices?.groups?.["stato"];
    const line = done && span ? lines[at]!.slice(0, span[0]) + done.token + lines[at]!.slice(span[1]) : null;
    // The new line must still be an item of the type, and done: a status word the pattern refuses would
    // make the item vanish from the index without a word.
    const check = line === null ? null : compile(cfg.pattern!).exec(line);
    const status = check?.groups?.["status"] ?? check?.groups?.["stato"];
    if (line === null || !check || status === undefined || statusKind((cfg.statuses && Object.hasOwn(cfg.statuses, status) ? cfg.statuses[status] : undefined) ?? status, schema.status_words) !== "done") {
      left.push({ ...c, problem: "by-hand", where: `${item.path}:${item.line}` });
      continue;
    }
    if (!originals.has(item.path)) originals.set(item.path, text);
    lines[at] = line;
    texts.set(item.path, lines.join(eol));
    applied.push(base);
  }

  // The archive, on the files as they are after the statuses changed.
  const overlay: Source = { list: async () => all, read: (p) => (texts.has(p) ? Promise.resolve(texts.get(p)!) : source.read(p)) };
  const archive = await planArchive(overlay, schema, options);
  const after = new Map<string, { before: string | null; after: string }>();
  for (const [p, original] of originals) after.set(p, { before: original, after: texts.get(p)! });
  for (const e of archive.edits) after.set(e.path, { before: originals.get(e.path) ?? e.before, after: e.after });

  // The closing files: emptied of what was applied, removed when nothing is left.
  const removed: string[] = [];
  const gone = new Set(applied.map((a) => `${a.path}:${a.line}`));
  for (const p of [...new Set(closings.map((c) => c.path))]) {
    if (!isClosingPath(p)) continue;
    const text = await read(p);
    const rest = text.split("\n").filter((_, i) => !gone.has(`${p}:${i + 1}`));
    if (!rest.some((l) => ENTRY.test(l))) removed.push(p);
    else if (rest.length !== text.split("\n").length) after.set(p, { before: text, after: rest.join("\n") });
  }

  // The archives first: if a write fails halfway, a line is in two files, never in none (as in planArchive).
  const archives = new Set(Object.values(schema.types).map((t) => t.archive).filter(Boolean));
  const edits: FileEdit[] = [...after]
    .filter(([, e]) => e.after !== e.before)
    .map(([p, e]) => ({ path: p, ...e }))
    .sort((a, b) => Number(archives.has(b.path)) - Number(archives.has(a.path)));
  return { applied, left, moves: archive.moves, emptied: archive.emptied, edits, removed };
}

/** Every closing of the repo, from its files under `.plancia/closing/`. */
export async function readClosings(source: Source): Promise<ClosingEntry[]> {
  const out: ClosingEntry[] = [];
  for (const p of (await source.list()).filter(isClosingPath).sort()) out.push(...parseClosings(p, await source.read(p)));
  return out;
}
