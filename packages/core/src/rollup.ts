import path from "node:path";
import picomatch from "picomatch";
import { statusKind, type StatusKind } from "./conventions.ts";
import type { Index, Item } from "./model.ts";
import type { Schema } from "./schema.ts";
import type { FileEdit } from "./archive.ts";
import type { Source } from "./source.ts";

/**
 * Rollups (1.30): the rows of an index that say where each file of a type stands (a roadmap's phases), written
 * by code instead of by the agent. A block between two comments is rewritten from the items:
 *
 *   <!-- plancia:rollup step -->
 *   | What | Status | Done | Next |
 *   …
 *   <!-- /plancia:rollup -->
 *
 * Optional: `columns="Phase,Status,Done,Next"` names the four columns in the repo's language. Nothing is
 * written outside the block, and only where someone put one (D11).
 */

export const ROLLUP_START = /^\s*<!--\s*plancia:rollup\s+([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*-->\s*$/;
export const ROLLUP_END = /^\s*<!--\s*\/plancia:rollup\s*-->\s*$/;
const DEFAULT_COLUMNS = ["What", "Status", "Done", "Next"];

export interface RollupRow {
  path: string;
  title: string;
  kind: StatusKind;
  /** The type's own mark for the kind (✅), or its name ("done"). */
  status: string;
  done: number;
  total: number;
  /** The first item under way in the file, or else its first open one. */
  next: { id: string | null; title: string } | null;
}

export interface RollupBlock {
  type: string;
  columns: string[];
  /** 1-based lines of the two comments. */
  start: number;
  end: number;
}

/** The blocks of a file; a start without its end is not a block. */
export function rollupBlocks(text: string): RollupBlock[] {
  const lines = text.split(/\r?\n/);
  const out: RollupBlock[] = [];
  // Comments inside a fenced code block are an example, not a block (a guide shows how to write one).
  const fenced = new Set<number>();
  let fence: string | null = null;
  lines.forEach((l, i) => {
    const f = /^\s*(`{3,}|~{3,})/.exec(l)?.[1];
    if (f && (fence === null || (f[0] === fence[0] && f.length >= fence.length))) {
      fence = fence === null ? f : null;
      fenced.add(i);
    } else if (fence !== null) fenced.add(i);
  });
  for (let i = 0; i < lines.length; i++) {
    if (fenced.has(i)) continue;
    const m = ROLLUP_START.exec(lines[i]!);
    if (!m) continue;
    const end = lines.findIndex((l, j) => j > i && !fenced.has(j) && ROLLUP_END.test(l));
    if (end === -1) break;
    const cols = /columns="([^"]*)"/.exec(m[2] ?? "")?.[1]?.split(",").map((c) => c.trim());
    out.push({ type: m[1]!, columns: cols && cols.length === 4 ? cols : DEFAULT_COLUMNS, start: i + 1, end: end + 1 });
    i = end;
  }
  return out;
}

/** One row per file of the type (its archived items counted with the file they came from), in path order. */
export function rollupRows(index: Pick<Index, "items" | "documents">, schema: Schema, type: string): RollupRow[] | null {
  const cfg = schema.types[type];
  if (!cfg || cfg.format === "document") return null;
  const match = picomatch(cfg.source, { dot: true });
  const files = index.documents
    .map((d) => d.path)
    .filter((p) => match(p) && p !== cfg.archive)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  // Current versions only, and no sub-item: a step's checklist is part of the step.
  const items = index.items.filter((o) => o.type === type && !o.key.includes("@"));
  const inside = (o: Item) => items.some((p) => p !== o && p.path === o.path && p.line < o.line && p.endLine >= o.line);
  const top = items.filter((o) => !inside(o));
  const kindOf = (o: Item): StatusKind => o.kind ?? statusKind(o.status, schema.status_words);

  return files.map((p) => {
    const mine = top.filter((o) => (o.home ?? o.path) === p);
    const kinds = mine.map(kindOf);
    const done = kinds.filter((k) => k === "done").length;
    // Blocked when everything left is blocked; under way when something is, or something is done already.
    const left = kinds.filter((k) => k !== "done");
    const kind: StatusKind =
      mine.length > 0 && left.length === 0
        ? "done"
        : left.every((k) => k === "blocked") && mine.length > 0
          ? "blocked"
          : kinds.includes("inProgress") || done > 0
            ? "inProgress"
            : "todo";
    // What is under way comes first, then the first open item in the file's order.
    const open = mine
      .filter((o) => o.path === p && kindOf(o) !== "done")
      .sort((a, b) => Number(kindOf(b) === "inProgress") - Number(kindOf(a) === "inProgress") || a.line - b.line)[0];
    return {
      path: p,
      title: index.documents.find((d) => d.path === p)?.title ?? path.posix.basename(p, ".md"),
      kind,
      status: markOf(schema, type, kind),
      done,
      total: mine.length,
      next: open ? { id: open.id, title: open.title } : null,
    };
  });
}

const KIND_NAMES: Record<StatusKind, string> = { done: "done", inProgress: "in progress", blocked: "blocked", open: "open", todo: "to do" };

/** The type's mark for a kind when it is a symbol (✅), otherwise its status name. */
function markOf(schema: Schema, type: string, kind: StatusKind): string {
  const statuses = schema.types[type]?.statuses ?? {};
  const hit = Object.entries(statuses).find(([, name]) => statusKind(name, schema.status_words) === kind);
  if (!hit) return KIND_NAMES[kind];
  return /^[^\p{L}\p{N}\s[\]]+$/u.test(hit[0]) ? hit[0] : hit[1];
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const short = (s: string, n = 72) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, "")}…`);

/** The table of a block, with links relative to the file that holds it. */
export function rollupTable(rows: RollupRow[], from: string, columns: string[] = DEFAULT_COLUMNS): string[] {
  const out = [`| ${columns.join(" | ")} |`, `|${columns.map(() => "---").join("|")}|`];
  for (const r of rows) {
    const link = path.posix.relative(path.posix.dirname(from), r.path) || path.posix.basename(r.path);
    const next = r.next ? short(`${r.next.id ? `${r.next.id} ` : ""}${r.next.title}`) : "—";
    out.push(`| [${cell(r.title)}](${link}) | ${r.status} | ${r.done}/${r.total} | ${cell(next)} |`);
  }
  return out;
}

/** The text with every block rewritten; the same text when nothing changes. Unknown types are left as they are. */
export function renderRollups(text: string, from: string, index: Pick<Index, "items" | "documents">, schema: Schema): string {
  const blocks = rollupBlocks(text);
  if (!blocks.length) return text;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  // From the last block up, so the line numbers of the others hold.
  for (const b of [...blocks].reverse()) {
    const rows = rollupRows(index, schema, b.type);
    if (!rows) continue;
    lines.splice(b.start, b.end - b.start - 1, ...rollupTable(rows, from, b.columns));
  }
  return lines.join(eol);
}

/** The files whose rollups say something else than the items: read through the source, written by the caller. */
export async function planRollups(source: Source, schema: Schema, index: Pick<Index, "items" | "documents">): Promise<FileEdit[]> {
  const edits: FileEdit[] = [];
  for (const d of index.documents) {
    if (!d.content.includes("plancia:rollup")) continue;
    const before = await source.read(d.path);
    const after = renderRollups(before, d.path, index, schema);
    if (after !== before) edits.push({ path: d.path, before, after });
  }
  return edits;
}
