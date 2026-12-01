import picomatch from "picomatch";
import { bareTitle, readItems } from "./formats.ts";
import { schemaRoles } from "./build.ts";
import { field, isClosed, statusKind } from "./conventions.ts";
import { parseMarkdown } from "./markdown.ts";
import type { Index, Item } from "./model.ts";
import type { Schema } from "./schema.ts";

/**
 * The changelog (D27): the tasks closed and the decisions taken, by date. Nobody writes it: the agent already
 * closes steps and records decisions, and the history of their files says when. The same rule gives the
 * changelog page of a site, the CHANGELOG of a release and `plancia changelog`.
 */

/** A file as a commit left it; `content` null when the commit deleted it. */
export interface FileVersion {
  path: string;
  content: string | null;
}

/** A commit that touched the files of the item types, with those files as it left them. */
export interface CommitFiles {
  sha: string;
  /** ISO 8601 */
  date: string;
  message: string;
  files: FileVersion[];
}

/** The history the changelog reads, oldest commit first. */
export interface ItemHistory {
  commits: CommitFiles[];
  /**
   * The history starts at a cut (a shallow clone): what is already done in the first commit was closed
   * before it, at a date nobody knows.
   */
  shallow: boolean;
}

/** When an item became done, as far as the history says. */
export interface Closing {
  /** YYYY-MM-DD */
  date: string;
  sha: string;
  message: string;
}

export interface ChangelogEntry {
  key: string;
  type: string;
  role: "task" | "decision";
  id: string | null;
  title: string;
  /**
   * YYYY-MM-DD. A decision's own date when it carries one (`date`), otherwise the day of the commit that
   * closed the item. Null when nothing says: not committed yet, or closed before a shallow history.
   */
  date: string | null;
  /** The commit that closed it, when the history has it. */
  sha: string | null;
  /** The title of the document the item belongs to ("Phase 2 · Open source release", "Decisions"). */
  group: string | null;
}

/** What identifies an item across versions of a file: its ID, or its title when it has none. */
const identity = (type: string, id: string | null, title: string) => `${type}\u0000${id ?? title}`;

/** The globs a history of the item types needs: the sources of the types that have a role (archives included). */
export function changelogPaths(schema: Schema): string[] {
  const roles = schemaRoles(schema);
  return [...new Set(Object.entries(schema.types).filter(([name, t]) => roles[name] && roles[name] !== "blocker" && t.format !== "document").flatMap(([, t]) => t.source))];
}

/**
 * When each item became done: walks the commits oldest first, reads the files of the item types as each
 * commit left them, and notes the commit where an item enters the done ones. An item moved from a phase to
 * its archive stays done; one reopened and closed again takes the later date. An item that first appears
 * already done, in a file the commit creates, has no date. Keyed by `identity`.
 */
export function closings(schema: Schema, history: ItemHistory): Map<string, Closing> {
  const roles = schemaRoles(schema);
  const types = Object.entries(schema.types)
    .filter(([name, t]) => roles[name] && roles[name] !== "blocker" && t.format !== "document")
    .map(([name, cfg]) => ({ name, cfg, source: picomatch(cfg.source, { dot: true }) }));
  const exclude = picomatch(schema.exclude, { dot: true });

  const doneIn = new Map<string, Set<string>>();
  const seen = new Set<string>();
  const out = new Map<string, Closing>();
  let before = new Set<string>();
  history.commits.forEach((c, n) => {
    // Done items in a file this commit creates, never seen before: they were closed in a file the schema did
    // not read then (a roadmap restructured, an older format), at a date the history does not tell.
    const unknown = new Set<string>();
    const seenBefore = new Set(seen);
    for (const f of c.files) {
      const mine = exclude(f.path) ? [] : types.filter((t) => t.source(f.path));
      if (!mine.length) continue;
      if (f.content === null) {
        doneIn.delete(f.path);
        continue;
      }
      const created = !doneIn.has(f.path);
      let parsed: ReturnType<typeof parseMarkdown>;
      try {
        parsed = parseMarkdown(f.content);
      } catch {
        continue; // an old version that cannot be parsed tells nothing about what closed
      }
      const done = new Set<string>();
      for (const t of mine) {
        for (const o of readItems(t.name, t.cfg, f.path, parsed)) {
          const k = identity(t.name, o.id, o.title);
          seen.add(k);
          if (o.status === null || statusKind(o.status, schema.status_words) !== "done") continue;
          done.add(k);
          if (created && !seenBefore.has(k)) unknown.add(k);
        }
      }
      doneIn.set(f.path, done);
    }
    const now = new Set([...doneIn.values()].flatMap((s) => [...s]));
    for (const k of now) {
      if (before.has(k) || unknown.has(k)) continue;
      // In the first commit of a cut history, done means "done at some point before".
      if (n === 0 && history.shallow) continue;
      out.set(k, { date: c.date.slice(0, 10), sha: c.sha, message: c.message });
    }
    for (const k of before) if (!now.has(k)) out.delete(k);
    before = now;
  });
  return out;
}

const writtenDate = (o: Item): string | null => /\d{4}-\d{2}-\d{2}/.exec(String(field(o.fields, "date", "data") ?? ""))?.[0] ?? null;

/**
 * The changelog of an index: its done tasks and taken decisions, newest first, each with the date it closed.
 * Items without a date come last. `since` (YYYY-MM-DD) keeps only what closed from that day on.
 */
export function changelog(index: Index, closed: Map<string, Closing>, { since }: { since?: string } = {}): ChangelogEntry[] {
  const roles = index.roles ?? {};
  const titles = new Map(index.documents.map((d) => [d.path, bareTitle(d.title)]));
  const entries: ChangelogEntry[] = [];
  for (const o of index.items) {
    const role = roles[o.type];
    if ((role !== "task" && role !== "decision") || !isClosed(o)) continue;
    // An older row of the same ID (a decision reopened in a new row) has a positional key: the current one speaks.
    if (o.id && o.key !== `${o.type}:${o.id}`) continue;
    const c = closed.get(identity(o.type, o.id, o.title));
    const date = (role === "decision" ? writtenDate(o) : null) ?? c?.date ?? null;
    if (since && (!date || date < since)) continue;
    entries.push({ key: o.key, type: o.type, role, id: o.id, title: o.title, date, sha: c?.sha ?? null, group: titles.get(o.home ?? o.path) ?? null });
  }
  const order = (a: ChangelogEntry, b: ChangelogEntry) =>
    (b.date ?? "").localeCompare(a.date ?? "") ||
    (a.role === b.role ? 0 : a.role === "task" ? -1 : 1) ||
    (a.id ?? a.title).localeCompare(b.id ?? b.title, undefined, { numeric: true });
  return entries.sort(order);
}

/** The changelog as Markdown, one section per day: for a CHANGELOG file or a page. */
export function changelogMarkdown(entries: ChangelogEntry[], { title = "Changelog", undated = "Earlier" }: { title?: string; undated?: string } = {}): string {
  const out = [`# ${title}`];
  let day: string | null | undefined;
  for (const e of entries) {
    if (e.date !== day) {
      day = e.date;
      out.push("", `## ${day ?? undated}`, "");
    }
    // A step's ID (1.9) reads like a version on its own: it says it is a step.
    const label = e.id ? (/^\d+(?:\.\d+)+$/.test(e.id) ? `Step ${e.id}` : e.id) : null;
    out.push(`- ${label ? `**${label}** ` : ""}${e.title}`);
  }
  return `${out.join("\n")}\n`;
}
