import picomatch from "picomatch";
import { readItems } from "./formats.ts";
import { parseMarkdown } from "./markdown.ts";
import type { Schema } from "./schema.ts";

/**
 * What recent commits changed in the items, read with each type's own format: the change of status, title or
 * fields of an item, whatever the file looked like. It is what lets the agent of one person know that the
 * agent of another changed something the work in front of it relies on (1.17).
 */

/** A commit with the files of the item types as they were before and after it. */
export interface CommitChange {
  sha: string;
  author: string;
  /** ISO 8601 */
  date: string;
  message: string;
  /** False when the commit is upstream and not pulled yet. */
  pulled: boolean;
  files: { path: string; before: string | null; after: string | null }[];
}

export interface ItemChange {
  type: string;
  id: string;
  /** The title after the commit, or before it when the item was removed. */
  title: string;
  /** The status before and after; null when the item did not exist or had none. */
  before: string | null;
  after: string | null;
  added: boolean;
  removed: boolean;
  sha: string;
  author: string;
  date: string;
  message: string;
  pulled: boolean;
}

/** The globs of every file that holds items (archives included): what a history of item changes reads. */
export function itemPaths(schema: Schema): string[] {
  return [...new Set(Object.values(schema.types).filter((t) => t.format !== "document").flatMap((t) => t.source))];
}

interface Version {
  title: string;
  status: string | null;
  fields: string;
}

/** The items with an ID in some files, by `type\0id`; the last row of an ID is the one that counts. */
function itemsOf(schema: Schema, files: { path: string; content: string | null }[]): Map<string, Version> {
  const types = Object.entries(schema.types)
    .filter(([, t]) => t.format !== "document")
    .map(([name, cfg]) => ({ name, cfg, source: picomatch(cfg.source, { dot: true }) }));
  const exclude = picomatch(schema.exclude, { dot: true });
  const out = new Map<string, Version>();
  for (const f of files) {
    if (f.content === null || exclude(f.path)) continue;
    const mine = types.filter((t) => t.source(f.path));
    if (!mine.length) continue;
    let parsed: ReturnType<typeof parseMarkdown>;
    try {
      parsed = parseMarkdown(f.content);
    } catch {
      continue;
    }
    for (const t of mine) {
      for (const o of readItems(t.name, t.cfg, f.path, parsed)) {
        if (!o.id) continue;
        out.set(`${t.name}\u0000${o.id}`, { title: o.title, status: o.status, fields: JSON.stringify(Object.entries(o.fields).sort(([a], [b]) => a.localeCompare(b))) });
      }
    }
  }
  return out;
}

/**
 * The items each commit changed, in the order of the commits. Across the files of one commit: an item that
 * leaves a phase for its archive with the same fields has not changed.
 */
export function itemChanges(schema: Schema, commits: CommitChange[]): ItemChange[] {
  const out: ItemChange[] = [];
  for (const c of commits) {
    const before = itemsOf(schema, c.files.map((f) => ({ path: f.path, content: f.before })));
    const after = itemsOf(schema, c.files.map((f) => ({ path: f.path, content: f.after })));
    for (const k of new Set([...before.keys(), ...after.keys()])) {
      const b = before.get(k);
      const a = after.get(k);
      if (b && a && b.status === a.status && b.title === a.title && b.fields === a.fields) continue;
      const [type = "", id = ""] = k.split("\u0000");
      out.push({
        type,
        id,
        title: (a ?? b)!.title,
        before: b?.status ?? null,
        after: a?.status ?? null,
        added: !b,
        removed: !a,
        sha: c.sha,
        author: c.author,
        date: c.date,
        message: c.message,
        pulled: c.pulled,
      });
    }
  }
  return out;
}
