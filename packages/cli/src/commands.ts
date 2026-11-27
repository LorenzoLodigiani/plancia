import {
  blocks,
  dueOf,
  fieldKey,
  isClosed,
  isInProgress,
  isOpen,
  matches,
  parseDueDate,
  parseMarkdown,
  readItems,
  roleOf,
  type Commit,
  type Diagnostic,
  type Index,
  type Item,
  type Relation,
  type Schema,
} from "@plancia/core";
import picomatch from "picomatch";

/**
 * What the `plancia` command prints. Pure functions on the index: no disk, no network, so they are tested.
 * Every answer is compact text: the agent pays for what it reads.
 */

const DAY = 86_400_000;
const plain = (s: string) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`~]+/g, "").replace(/\s+/g, " ").trim();
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const where = (o: { path: string; line: number }) => `${o.path}:${o.line}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The keys of the rows superseded by a newer row with the same ID. */
function supersededKeys(ix: Index): Set<string> {
  return new Set(ix.relations.filter((l) => l.kind === "supersedes").map((l) => l.to));
}

function label(ix: Index, key: string): string {
  if (key.startsWith("doc:")) return key.slice(4);
  if (key.startsWith("id:")) return `${key.slice(3)} (unresolved)`;
  const o = ix.items.find((x) => x.key === key);
  if (!o) return key;
  return `${o.type} ${o.id ?? ""} ${cut(plain(o.title), 60)}`.replace(/\s+/g, " ").trim();
}

function line(o: Item): string {
  const due = dueOf(o);
  const owner = typeof o.fields.owner === "string" ? ` — ${o.fields.owner}` : "";
  return `  ${(o.id ?? "·").padEnd(6)} ${(o.status ?? "").padEnd(12)} ${cut(plain(o.title), 70)}${owner}${typeof due === "string" ? ` · due ${due}` : ""}  ${where(o)}`;
}

// ---------------------------------------------------------------- resolve

export type Ref =
  | { kind: "item"; items: Item[] }
  | { kind: "document"; path: string; key: string }
  | { kind: "unresolved"; key: string }
  | null;

/** What a reference means: an item key, an ID, the path of a document, or an ID that is only cited. */
export function resolveRef(ix: Index, ref: string): Ref {
  const doc = ix.documents.find((d) => d.path === ref || d.key === ref);
  if (doc) return { kind: "document", path: doc.path, key: doc.key };
  const byKey = ix.items.find((o) => o.key === ref);
  if (byKey) return { kind: "item", items: [byKey] };
  const superseded = supersededKeys(ix);
  const byId = ix.items.filter((o) => o.id?.toLowerCase() === ref.toLowerCase() && !superseded.has(o.key));
  if (byId.length) return { kind: "item", items: byId };
  const cited = ix.relations.find((l) => l.to.toLowerCase() === `id:${ref.toLowerCase()}`);
  return cited ? { kind: "unresolved", key: cited.to } : null;
}

// ---------------------------------------------------------------- radius

const CITING: Relation["kind"][] = ["cites", "link", "field", "supersedes"];

/** Who cites a key: one row per source and place, the sources that cite it most first. */
export function citers(ix: Index, key: string): Relation[] {
  return ix.relations.filter((l) => l.to === key && CITING.includes(l.kind));
}

function radiusLines(ix: Index, key: string, max: number): string[] {
  const list = citers(ix, key);
  if (list.length === 0) return ["  nothing cites it"];
  const bySource = new Map<string, Relation[]>();
  for (const l of list) bySource.set(l.from, [...(bySource.get(l.from) ?? []), l]);
  const sources = [...bySource].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const out = sources.slice(0, max).map(([from, ls]) => {
    const places = ls.slice(0, 3).map((l) => `${l.path}:${l.line}`).join(", ");
    return `  ${places}${ls.length > 3 ? ` (+${ls.length - 3})` : ""}  ${from.startsWith("doc:") ? "" : label(ix, from)}`.trimEnd();
  });
  if (sources.length > max) out.push(`  … and ${sources.length - max} more sources`);
  return out;
}

export function radius(ix: Index, ref: string, max = 30): string {
  const r = resolveRef(ix, ref);
  if (!r) return `${ref}: no item, document or cited ID with this name`;
  const keys = r.kind === "item" ? r.items.map((o) => o.key) : [r.key];
  const out: string[] = [];
  for (const key of keys) {
    const list = citers(ix, key);
    const files = new Set(list.map((l) => l.path)).size;
    out.push(`${label(ix, key)}: cited ${plural(list.length, "time")} in ${plural(files, "file")}`);
    out.push(...radiusLines(ix, key, max));
  }
  return out.join("\n");
}

// ---------------------------------------------------------------- show

export function show(ix: Index, ref: string, fileLines: (path: string) => string[] | undefined): string {
  const r = resolveRef(ix, ref);
  if (!r) return `${ref}: no item, document or cited ID with this name`;
  if (r.kind === "unresolved") return `${ref} is cited but matches no item (closed and removed, mistyped, or of a type the schema does not declare).\n${radius(ix, ref, 10)}`;
  if (r.kind === "document") {
    const d = ix.documents.find((x) => x.path === r.path)!;
    const inside = ix.items.filter((o) => o.path === d.path);
    return [
      `${d.path} · ${d.title} · ~${d.tokens} tokens${d.area ? ` · ${d.area}` : ""}`,
      `Headings: ${d.headings.filter((h) => h.level <= 2).map((h) => h.text).slice(0, 12).join(" · ") || "—"}`,
      `Items inside: ${inside.length}${inside.length ? ` (${[...new Set(inside.map((o) => o.type))].join(", ")})` : ""}`,
      `Cited by ${plural(new Set(citers(ix, d.key).map((l) => l.from)).size, "source")}:`,
      ...radiusLines(ix, d.key, 10),
    ].join("\n");
  }
  const out: string[] = [];
  for (const o of r.items) {
    out.push(`${o.id ?? o.key} · ${o.type}${o.status ? ` · ${o.status}` : ""} · ${where(o)}${o.endLine > o.line ? `–${o.endLine}` : ""}`);
    out.push(plain(o.title));
    const fields = Object.entries(o.fields).filter(([k, v]) => !["id", "title", "titolo", "status", "stato"].includes(k) && v !== null && v !== "" && plain(String(v)) !== plain(o.title));
    if (fields.length) out.push(fields.map(([k, v]) => `${k}: ${cut(plain(Array.isArray(v) ? v.join(", ") : String(v)), 160)}`).join(" · "));
    for (const a of o.elsewhere ?? []) out.push(`also in ${where(a)}`);
    const text = fileLines(o.path)?.slice(o.line, Math.min(o.endLine, o.line + 20));
    if (text?.length) out.push(...text.map((t) => `  | ${t}`), ...(o.endLine - o.line > 20 ? [`  | … (${o.endLine - o.line - 20} more lines)`] : []));
    const cites = ix.relations.filter((l) => l.from === o.key && CITING.includes(l.kind));
    if (cites.length) out.push(`Cites: ${[...new Set(cites.map((l) => (l.to.startsWith("doc:") ? l.to.slice(4) : l.to.startsWith("id:") ? `${l.to.slice(3)}?` : (ix.items.find((x) => x.key === l.to)?.id ?? l.to))))].slice(0, 15).join(", ")}`);
    const list = citers(ix, o.key);
    out.push(`Cited ${plural(list.length, "time")} in ${plural(new Set(list.map((l) => l.path)).size, "file")}:`, ...radiusLines(ix, o.key, 10));
    if (r.items.length > 1) out.push("");
  }
  return out.join("\n").trimEnd();
}

// ---------------------------------------------------------------- today

export interface TodayOptions {
  now?: Date;
  days?: number;
  /** Only the tasks whose owner contains this text. */
  owner?: string;
  commits?: Commit[];
  /** Notes left for the agent in `.plancia/inbox/`: path and first line. */
  inbox?: { path: string; text: string }[];
}

export function today(ix: Index, { now = new Date(), days = 14, owner, commits = [], inbox = [] }: TodayOptions = {}): string {
  const roles = ix.roles ?? {};
  const role = (o: Item) => roleOf(o.type, roles);
  const mine = (o: Item) => !owner || String(o.fields.owner ?? "").toLowerCase().includes(owner.toLowerCase());
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const tasks = ix.items.filter((o) => role(o) === "task" && !isClosed(o) && mine(o));
  const due = tasks
    .map((o) => ({ o, date: parseDueDate(dueOf(o)) }))
    .filter((x): x is { o: Item; date: Date } => x.date !== null)
    .map((x) => ({ o: x.o, days: Math.round((x.date.getTime() - midnight) / DAY) }))
    .filter((x) => x.days <= days)
    .sort((a, b) => a.days - b.days);
  const blockers = ix.items.filter((o) => blocks(o, roles) && mine(o));
  const decisions = ix.items.filter((o) => role(o) === "decision" && isOpen(o));
  const doing = tasks.filter((o) => isInProgress(o));
  const dueLabel = (d: number) => (d < 0 ? `${-d}d overdue` : d === 0 ? "today" : `in ${d}d`);

  const out: string[] = [`${ix.project} · ${now.toISOString().slice(0, 10)}${owner ? ` · owner ~ ${owner}` : ""}`];
  const section = (title: string, list: string[], max = 12) => {
    if (list.length === 0) return;
    out.push("", title, ...list.slice(0, max));
    if (list.length > max) out.push(`  … and ${list.length - max} more`);
  };
  section(`Notes for you in .plancia/inbox (${inbox.length}): do them or turn them into tasks, then delete the file`, inbox.map((n) => `  ${n.path}  ${cut(n.text, 100)}`));
  section(
    `Due within ${days} days (${due.length}, ${due.filter((x) => x.days < 0).length} overdue)`,
    due.map((x) => `  ${(x.o.id ?? "·").padEnd(6)} ${dueLabel(x.days).padEnd(12)} ${cut(plain(x.o.title), 70)}${typeof x.o.fields.owner === "string" ? ` — ${x.o.fields.owner}` : ""}  ${where(x.o)}`),
  );
  section(`Blocked tasks and open blockers (${blockers.length})`, blockers.map(line));
  section(`Decisions to take (${decisions.length})`, decisions.map(line));
  section(`In progress (${doing.length})`, doing.map(line));
  const since = midnight - DAY;
  const recent = commits.filter((c) => new Date(c.date).getTime() >= since);
  section(`Commits since yesterday (${recent.length})`, recent.map((c) => `  ${c.author}: ${cut(c.message, 100)}`), 8);
  const problems = ix.diagnostics.filter((d) => d.level !== "info").length;
  if (problems) out.push("", `Check: ${plural(problems, "problem")} to fix in the repo (plancia check)`);
  if (out.length === 1) out.push("", "Nothing due, blocked or to decide.");
  return out.join("\n");
}

// ---------------------------------------------------------------- find

export interface FindOptions {
  where?: string;
  fields?: string[];
  /** Only the items that are not closed. */
  open?: boolean;
}

export function find(ix: Index, type: string | undefined, { where: filter, fields, open }: FindOptions = {}): string {
  const types = [...new Set(ix.items.map((o) => o.type))];
  if (!type) return `Types: ${types.map((t) => `${t} (${ix.items.filter((o) => o.type === t).length})`).join(", ")}`;
  if (!types.includes(type)) return `No items of type "${type}". Types: ${types.join(", ")}`;
  const superseded = supersededKeys(ix);
  const list = ix.items.filter((o) => o.type === type && !superseded.has(o.key) && matches(o, filter) && (!open || !isClosed(o)));
  if (list.length === 0) return `No ${type} matches.`;
  const cols = fields?.map(fieldKey);
  const rows = list.map((o) => {
    const extra = cols ? cols.map((c) => cut(plain(String(o.fields[c] ?? "—")), 50)) : [];
    return [o.id ?? "·", o.status ?? "—", cut(plain(o.title), cols ? 50 : 80), ...extra, where(o)].join(" | ");
  });
  return [`${plural(list.length, type)}${filter ? ` where ${filter}` : ""}${open ? ", open" : ""}`, ["id", "status", "title", ...(cols ?? []), "where"].join(" | "), ...rows].join("\n");
}

// ---------------------------------------------------------------- check

export function check(ix: Index, { file, all = false }: { file?: string; all?: boolean } = {}): { text: string; problems: number } {
  const list = ix.diagnostics.filter((d) => !file || d.path === file);
  const problems = list.filter((d) => d.level !== "info");
  const notes = list.filter((d) => d.level === "info");
  const out: string[] = [];
  const row = (d: Diagnostic) => `  ${d.level === "info" ? "note" : d.level.toUpperCase()}  ${d.code}  ${d.path ? `${d.path}:${d.line ?? 1}  ` : ""}${d.message}`;
  out.push(`${plural(problems.length, "problem")}, ${plural(notes.length, "note")}${file ? ` in ${file}` : ""} · ${ix.items.length} items, ${ix.documents.length} documents`);
  out.push(...problems.map(row));
  const byCode = new Map<string, Diagnostic[]>();
  for (const d of notes) byCode.set(d.code, [...(byCode.get(d.code) ?? []), d]);
  for (const [, ds] of byCode) {
    const max = all ? ds.length : 8;
    out.push(...ds.slice(0, max).map(row));
    if (ds.length > max) out.push(`  … and ${ds.length - max} more ${ds[0]!.code} (--all)`);
  }
  return { text: out.join("\n"), problems: problems.length };
}

// ---------------------------------------------------------------- map

/** The repo as a map with the cost of every part: where things are and what it costs to read them. */
export function map(ix: Index, top = 12): string {
  const total = ix.documents.reduce((s, d) => s + d.tokens, 0);
  const byArea = new Map<string, { docs: number; tokens: number }>();
  for (const d of ix.documents) {
    const a = byArea.get(d.area ?? "(no area)") ?? { docs: 0, tokens: 0 };
    byArea.set(d.area ?? "(no area)", { docs: a.docs + 1, tokens: a.tokens + d.tokens });
  }
  const k = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`);
  const cited = new Map<string, Set<string>>();
  for (const l of ix.relations) if (CITING.includes(l.kind)) cited.set(l.to, (cited.get(l.to) ?? new Set()).add(l.from));
  const out = [`${ix.project}: ${ix.documents.length} documents, ~${k(total)} tokens to read everything`, "", "By area"];
  for (const [a, v] of [...byArea].sort((x, y) => y[1].tokens - x[1].tokens)) out.push(`  ${a.padEnd(14)} ${String(v.docs).padStart(4)} docs  ~${k(v.tokens)} tokens`);
  out.push("", "Items", `  ${[...new Set(ix.items.map((o) => o.type))].map((t) => `${t} ${ix.items.filter((o) => o.type === t).length}`).join(" · ")}`);
  out.push("", `Heaviest documents (cost in tokens · sources that cite it)`);
  for (const d of [...ix.documents].sort((a, b) => b.tokens - a.tokens).slice(0, top)) out.push(`  ~${k(d.tokens).padStart(5)} · ${String(cited.get(d.key)?.size ?? 0).padStart(3)}  ${d.path}`);
  return out.join("\n");
}

// ---------------------------------------------------------------- impact

export interface Impact {
  /** Items of the file whose status changed since the last commit, or that are gone. */
  changes: { id: string; type: string; before: string | null; after: string | null; removed: boolean; movedTo?: string; cited: Relation[] }[];
  /** IDs cited in the file that match no item. */
  unresolved: { id: string; line: number }[];
  problems: Diagnostic[];
}

/**
 * What an edit to a file touches elsewhere: for the items whose status changed (or that disappeared) since
 * `before`, who cites them; plus the citations and links of the file that lead nowhere.
 * `before` is the content of the file at the last commit, or null when the file is new.
 */
export function impact(ix: Index, schema: Schema, path: string, before: string | null): Impact {
  const now = ix.items.filter((o) => o.path === path || o.elsewhere?.some((a) => a.path === path));
  const changes: Impact["changes"] = [];
  if (before !== null) {
    const parsed = parseMarkdown(before);
    const superseded = supersededKeys(ix);
    for (const [type, cfg] of Object.entries(schema.types)) {
      if (cfg.format === "document" || !picomatch(cfg.source, { dot: true })(path)) continue;
      // The same ID twice in the old file (a decision taken and reopened): the last row is the one that counted.
      const old = new Map<string, { status: string | null }>();
      for (const o of readItems(type, cfg, path, parsed)) if (o.id) old.set(o.id, { status: o.status });
      for (const [id, o] of old) {
        const here = now.find((x) => x.type === type && x.id === id && !superseded.has(x.key));
        if (here) {
          if ((here.status ?? null) !== (o.status ?? null)) changes.push({ id, type, before: o.status, after: here.status, removed: false, cited: citers(ix, here.key) });
          continue;
        }
        const elsewhere = ix.items.find((x) => x.type === type && x.id === id && !superseded.has(x.key));
        // Moved to another file (the archive, usually) with the same status: nothing to say.
        if (elsewhere && (elsewhere.status ?? null) === (o.status ?? null)) continue;
        const cited = elsewhere ? citers(ix, elsewhere.key) : ix.relations.filter((l) => l.to === `id:${id}`);
        changes.push({ id, type, before: o.status, after: elsewhere?.status ?? null, removed: !elsewhere, ...(elsewhere ? { movedTo: elsewhere.path } : {}), cited });
      }
    }
  }
  const seen = new Set<string>();
  const unresolved = ix.relations
    .filter((l) => l.path === path && !l.resolved && l.to.startsWith("id:"))
    .map((l) => ({ id: l.to.slice(3), line: l.line }))
    .filter((u) => !seen.has(u.id) && seen.add(u.id));
  const problems = ix.diagnostics.filter((d) => d.path === path && d.level !== "info");
  return { changes, unresolved, problems };
}

/** The impact as a short text for the agent; empty when there is nothing to say. */
export function impactText(path: string, i: Impact, max = 8): string {
  const out: string[] = [];
  for (const c of i.changes) {
    const others = c.cited.filter((l) => l.path !== path);
    const what = c.removed ? `${c.id} (${c.type}) is no longer in ${path} nor anywhere else` : `${c.id} (${c.type}) went from "${c.before ?? "no status"}" to "${c.after ?? "no status"}"${c.movedTo ? ` (now in ${c.movedTo})` : ""}`;
    if (others.length === 0) {
      if (c.removed) out.push(`${what}; nothing else cites it.`);
      continue;
    }
    const places = [...new Set(others.map((l) => `${l.path}:${l.line}`))];
    out.push(`${what}. It is cited in ${plural(places.length, "place")} outside this file: ${places.slice(0, max).join(", ")}${places.length > max ? ` (+${places.length - max}, see: plancia radius ${c.id})` : ""}. Check whether they still hold.`);
  }
  if (i.unresolved.length) {
    out.push(`${path} cites ${plural(i.unresolved.length, "ID")} that ${i.unresolved.length === 1 ? "matches" : "match"} no item: ${i.unresolved.slice(0, max).map((u) => `${u.id} (line ${u.line})`).join(", ")}${i.unresolved.length > max ? ` (+${i.unresolved.length - max})` : ""}. Closed and archived, mistyped, or missing from the schema.`);
  }
  for (const d of i.problems.slice(0, max)) out.push(`${d.code} at ${path}:${d.line ?? 1}: ${d.message}`);
  return out.join("\n");
}

// ---------------------------------------------------------------- items (for other readers of the same formats)

/** The items as the indexer reads them, one per line: what a second reader of the formats must agree with. */
export function itemsJson(ix: Index): string {
  const superseded = supersededKeys(ix);
  return JSON.stringify(
    ix.items.map((o) => ({ type: o.type, id: o.id, status: o.status, kind: o.kind ?? null, path: o.path, line: o.line, title: plain(o.title), superseded: superseded.has(o.key), elsewhere: (o.elsewhere ?? []).map((a) => `${a.path}:${a.line}`) })),
    null,
    1,
  );
}
