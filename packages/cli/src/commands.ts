import {
  type IdsPlan,
  blocks,
  dueOf,
  fieldKey,
  isClosed,
  isInProgress,
  isOpen,
  matches,
  BUILT_IN_FIELDS,
  parseDueDate,
  parseMarkdown,
  readItems,
  roleOf,
  rollupRows,
  diagnosticText,
  history,
  type ArchivePlan,
  type ChangelogEntry,
  type Commit,
  type Diagnostic,
  type Index,
  type Item,
  type ItemChange,
  type Lang,
  type OverviewProject,
  type Relation,
  type RollupRow,
  type Schema,
} from "@plancia/core";
import picomatch from "picomatch";
import { count, TEXT, type Text } from "./text.ts";

/**
 * What the `plancia` command prints. Pure functions on the index: no disk, no network, so they are tested.
 * Every answer is compact text: the agent pays for what it reads.
 */

const DAY = 86_400_000;
const plain = (s: string) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`~]+/g, "").replace(/\s+/g, " ").trim();
export const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const where = (o: { path: string; line: number }) => `${o.path}:${o.line}`;
const textOf = (lang: Lang = "en"): Text => TEXT[lang] ?? TEXT.en;

/** The keys of the rows superseded by a newer row with the same ID. */
function supersededKeys(ix: Index): Set<string> {
  return new Set(ix.relations.filter((l) => l.kind === "supersedes").map((l) => l.to));
}

function label(ix: Index, key: string, t: Text): string {
  if (key.startsWith("doc:")) return key.slice(4);
  if (key.startsWith("id:")) return `${key.slice(3)} ${t.unresolvedSuffix}`;
  const o = ix.items.find((x) => x.key === key);
  if (!o) return key;
  return `${o.type} ${o.id ?? ""} ${cut(plain(o.title), 60)}`.replace(/\s+/g, " ").trim();
}

function line(o: Item, t: Text): string {
  const due = dueOf(o);
  const owner = typeof o.fields.owner === "string" ? ` — ${o.fields.owner}` : "";
  return `  ${(o.id ?? "·").padEnd(6)} ${(o.status ?? "").padEnd(12)} ${cut(plain(o.title), 70)}${owner}${typeof due === "string" ? ` · ${t.due} ${due}` : ""}  ${where(o)}`;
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
  // The current version of an ID; a version that is only history (D4 superseded by D2) is still found by its ID.
  const superseded = supersededKeys(ix);
  const all = ix.items.filter((o) => o.id?.toLowerCase() === ref.toLowerCase());
  const byId = all.some((o) => !superseded.has(o.key)) ? all.filter((o) => !superseded.has(o.key)) : all;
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

function radiusLines(ix: Index, key: string, max: number, t: Text): string[] {
  const list = citers(ix, key);
  if (list.length === 0) return [t.nothingCites];
  const bySource = new Map<string, Relation[]>();
  for (const l of list) bySource.set(l.from, [...(bySource.get(l.from) ?? []), l]);
  const sources = [...bySource].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const out = sources.slice(0, max).map(([from, ls]) => {
    const places = ls.slice(0, 3).map((l) => `${l.path}:${l.line}`).join(", ");
    return `  ${places}${ls.length > 3 ? ` (+${ls.length - 3})` : ""}  ${from.startsWith("doc:") ? "" : label(ix, from, t)}`.trimEnd();
  });
  if (sources.length > max) out.push(t.moreSources(sources.length - max));
  return out;
}

export function radius(ix: Index, ref: string, max = 30, lang?: Lang): string {
  const t = textOf(lang);
  const r = resolveRef(ix, ref);
  if (!r) return t.noSuchRef(ref);
  const keys = r.kind === "item" ? r.items.map((o) => o.key) : [r.key];
  const out: string[] = [];
  for (const key of keys) {
    const list = citers(ix, key);
    const files = new Set(list.map((l) => l.path)).size;
    out.push(t.cited(label(ix, key, t), count(t, list.length, "time"), count(t, files, "file")));
    out.push(...radiusLines(ix, key, max, t));
  }
  return out.join("\n");
}

// ---------------------------------------------------------------- show

export function show(ix: Index, ref: string, fileLines: (path: string) => string[] | undefined, lang?: Lang): string {
  const t = textOf(lang);
  const r = resolveRef(ix, ref);
  if (!r) return t.noSuchRef(ref);
  if (r.kind === "unresolved") return `${t.citedNoItem(ref)}\n${radius(ix, ref, 10, lang)}`;
  if (r.kind === "document") {
    const d = ix.documents.find((x) => x.path === r.path)!;
    const inside = ix.items.filter((o) => o.path === d.path);
    return [
      `${d.path} · ${d.title} · ~${d.tokens} ${t.tokens}${d.area ? ` · ${d.area}` : ""}`,
      `${t.headings}: ${d.headings.filter((h) => h.level <= 2).map((h) => h.text).slice(0, 12).join(" · ") || "—"}`,
      `${t.itemsInside}: ${inside.length}${inside.length ? ` (${[...new Set(inside.map((o) => o.type))].join(", ")})` : ""}`,
      t.citedBy(count(t, new Set(citers(ix, d.key).map((l) => l.from)).size, "source")),
      ...radiusLines(ix, d.key, 10, t),
    ].join("\n");
  }
  const out: string[] = [];
  for (const o of r.items) {
    out.push(`${o.id ?? o.key} · ${o.type}${o.status ? ` · ${o.status}` : ""} · ${where(o)}${o.endLine > o.line ? `–${o.endLine}` : ""}`);
    out.push(plain(o.title));
    const fields = Object.entries(o.fields).filter(([k, v]) => !["id", "title", "titolo", "status", "stato"].includes(k) && v !== null && v !== "" && plain(String(v)) !== plain(o.title));
    if (fields.length) out.push(fields.map(([k, v]) => `${k}: ${cut(plain(Array.isArray(v) ? v.join(", ") : String(v)), 160)}`).join(" · "));
    for (const a of o.elsewhere ?? []) out.push(`${t.alsoIn} ${where(a)}`);
    const text = fileLines(o.path)?.slice(o.line, Math.min(o.endLine, o.line + 20));
    if (text?.length) out.push(...text.map((t) => `  | ${t}`), ...(o.endLine - o.line > 20 ? [`  | ${t.moreLines(o.endLine - o.line - 20)}`] : []));
    const cites = ix.relations.filter((l) => l.from === o.key && CITING.includes(l.kind));
    if (cites.length) out.push(`${t.cites}: ${[...new Set(cites.map((l) => (l.to.startsWith("doc:") ? l.to.slice(4) : l.to.startsWith("id:") ? `${l.to.slice(3)}?` : (ix.items.find((x) => x.key === l.to)?.id ?? l.to))))].slice(0, 15).join(", ")}`);
    const versions = history(o.key, ix.items, ix.relations);
    if (versions.length) {
      out.push(t.history(versions.length));
      for (const v of versions) {
        const mark = v.item.key === o.key ? `  ← ${t.thisOne}` : v.current ? `  ← ${t.current}` : "";
        const brought = v.brought.length ? ` · ${t.brought} ${v.brought.map((k) => ix.items.find((x) => x.key === k)?.id ?? k.replace(/^doc:/, "")).join(", ")}` : "";
        out.push(`  ${(v.date ?? "—").padEnd(10)} ${(v.item.status ?? "").padEnd(11)} ${cut(plain(v.item.title), 60)}  ${where(v.item)}${brought}${mark}`);
      }
    }
    const list = citers(ix, o.key);
    out.push(t.citedIn(count(t, list.length, "time"), count(t, new Set(list.map((l) => l.path)).size, "file")), ...radiusLines(ix, o.key, 10, t));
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
  /** Items changed by other people, newest first. */
  changes?: ItemChange[];
  /** Mirrors of outside tools not refreshed for a while. */
  mirrors?: { tool: string; refreshed: string; days: number }[];
  /** With it, the files under way of every type spread over several files (a roadmap's phases), with what blocks in each. */
  schema?: Schema;
  /** Every line of every list, none cut. */
  all?: boolean;
  lang?: Lang;
}

export function today(ix: Index, { now = new Date(), days = 7, owner, commits = [], inbox = [], changes = [], mirrors = [], schema, all = false, lang }: TodayOptions = {}): string {
  const t = textOf(lang);
  const roles = ix.roles ?? {};
  const role = (o: Item) => roleOf(o.type, roles);
  const mine = (o: Item) => !owner || String(o.fields.owner ?? "").toLowerCase().includes(owner.toLowerCase());
  // Days on the local clock, like the session start: at 00:30 in Rome it is already tomorrow.
  const midnight = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  // A version a newer one replaced is history, not work: not due, not blocking, not to decide.
  const superseded = supersededKeys(ix);
  const current = (o: Item) => !superseded.has(o.key);
  const tasks = ix.items.filter((o) => current(o) && role(o) === "task" && !isClosed(o) && mine(o));
  const due = tasks
    .map((o) => ({ o, date: parseDueDate(dueOf(o)) }))
    .filter((x): x is { o: Item; date: Date } => x.date !== null)
    .map((x) => ({ o: x.o, days: Math.round((x.date.getTime() - midnight) / DAY) }))
    .filter((x) => x.days <= days)
    .sort((a, b) => a.days - b.days);
  const blockers = ix.items.filter((o) => current(o) && blocks(o, roles) && mine(o));
  const decisions = ix.items.filter((o) => current(o) && role(o) === "decision" && isOpen(o));
  const doing = tasks.filter((o) => isInProgress(o));
  const dueLabel = (d: number) => (d < 0 ? t.overdue(-d) : d === 0 ? t.today : t.inDays(d));

  const out: string[] = [`${ix.project} · ${day}${owner ? ` · ${t.owner} ~ ${owner}` : ""}`];
  const section = (title: string, list: string[], max = 12) => {
    if (list.length === 0) return;
    const shown = all ? list.length : max;
    out.push("", title, ...list.slice(0, shown));
    if (list.length > shown) out.push(t.moreAll(list.length - shown));
  };
  section(t.inbox(inbox.length), inbox.map((n) => `  ${n.path}  ${cut(n.text, 100)}`));
  section(t.staleMirrors(mirrors.length), mirrors.map((m) => t.mirrorAge(m.tool, m.refreshed, m.days)));
  section(
    t.dueWithin(days, due.length, due.filter((x) => x.days < 0).length),
    due.map((x) => `  ${(x.o.id ?? "·").padEnd(6)} ${dueLabel(x.days).padEnd(12)} ${cut(plain(x.o.title), 70)}${typeof x.o.fields.owner === "string" ? ` — ${x.o.fields.owner}` : ""}  ${where(x.o)}`),
  );
  section(t.blocked(blockers.length), blockers.map((o) => line(o, t)));
  section(t.decisions(decisions.length), decisions.map((o) => line(o, t)));
  section(t.inProgress(doing.length), doing.map((o) => line(o, t)));
  if (schema) {
    for (const [type, under] of underWay(ix, schema)) {
      section(
        t.underWay(schema.types[type]?.label ?? type, under.length),
        under.map(({ row, blocked }) => `  ${row.status} ${cut(plain(row.title), 50)} · ${row.done}/${row.total}${row.next ? ` · ${t.next} ${row.next.id ?? cut(plain(row.next.title), 40)}` : ""}${blocked.length ? ` · ${t.blockedHere} ${blocked.join(", ")}` : ""}  ${row.path}`),
      );
    }
  }
  const since = midnight - DAY;
  // What others changed since yesterday, one line per item: the last change counts.
  const seenItems = new Set<string>();
  const changed = changes.filter((c) => new Date(c.date).getTime() >= since && !seenItems.has(`${c.type}:${c.id}`) && seenItems.add(`${c.type}:${c.id}`));
  section(
    t.changedByOthers(changed.length),
    changed.map((c) => `  ${c.id.padEnd(6)} ${cut(transition(c, t), 22).padEnd(22)} ${c.author} · ${whenText(c.date, now, t)}${c.pulled ? "" : ` · ${t.notPulled}`}  ${cut(plain(c.title), 60)}`),
  );
  const recent = commits.filter((c) => new Date(c.date).getTime() >= since);
  section(t.commits(recent.length), recent.map((c) => `  ${c.author}: ${cut(c.message, 100)}`), 8);
  const problems = ix.diagnostics.filter((d) => d.level !== "info").length;
  if (problems) out.push("", t.checkLine(count(t, problems, "problem")));
  if (out.length === 1) out.push("", t.nothingToday);
  return out.join("\n");
}

/**
 * The files under way of every `lines` type spread over several files and not tasks, decisions or blockers (a
 * roadmap in one file per phase): where the rollups say each stands, with the IDs of what is blocked in it.
 */
function underWay(ix: Index, schema: Schema): [string, { row: RollupRow; blocked: string[] }[]][] {
  const out: [string, { row: RollupRow; blocked: string[] }[]][] = [];
  for (const [type, cfg] of Object.entries(schema.types)) {
    // One item per line, over several files: a file per record is a record, not a phase.
    if (cfg.format !== "lines" || cfg.registry || roleOf(type, ix.roles ?? {}) !== null) continue;
    const rows = rollupRows(ix, schema, type);
    if (!rows || rows.length < 2) continue;
    const under = rows
      .filter((r) => r.kind === "inProgress" || r.kind === "blocked")
      .map((row) => ({
        row,
        blocked: ix.items.filter((o) => o.type === type && (o.home ?? o.path) === row.path && !o.key.includes("@") && o.kind === "blocked").map((o) => o.id ?? cut(plain(o.title), 30)),
      }));
    if (under.length) out.push([type, under]);
  }
  return out;
}

// ---------------------------------------------------------------- overview

export interface OverviewOptions {
  now?: Date;
  /** Deadlines up to this many days ahead (overdue ones always). */
  days?: number;
  /** `owner/repo` of a project to leave out (lower case): in `today`, the repo it already describes. */
  exclude?: string | null;
  /** Blockers and deadlines shown per project. */
  perProject?: number;
  /** As a section of `today`: its own title, no header line. */
  inToday?: boolean;
  lang?: Lang;
}

/**
 * Every project of the person's account, a few lines each: what it counts, what blocks, what is due.
 * From the summaries the instance keeps (`OverviewProject`), never from the items: one call for all of them.
 */
export function overview(projects: OverviewProject[], { now = new Date(), days = 7, exclude = null, perProject = 3, inToday = false, lang }: OverviewOptions = {}): string {
  const t = textOf(lang);
  const o = t.overview;
  const midnight = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const list = projects.filter((p) => !exclude || p.repo.toLowerCase() !== exclude);
  const out: string[] = [inToday ? o.inToday(list.length) : o.head(list.length)];
  if (list.length === 0) {
    out.push(`  ${o.none}`);
    return out.join("\n");
  }
  const width = Math.min(24, Math.max(...list.map((p) => p.name.length)));
  for (const p of list) {
    const s = p.summary;
    const parts: string[] = [p.indexedAt ? o.indexed(whenText(p.indexedAt, now, t)) : o.never];
    if (s) {
      const tasks = s.statuses.filter((x) => x.role === "task");
      const sum = (k: "todo" | "inProgress" | "blocked") => (tasks.length ? tasks : s.statuses).reduce((n, x) => n + x.count[k], 0);
      parts.push(o.counts(sum("todo"), sum("inProgress"), sum("blocked")));
      if (s.openDecisions) parts.push(o.decisions(s.openDecisions));
    }
    out.push(`  ${cut(p.name, width).padEnd(width)}  ${parts.join(" · ")}`);
    if (p.indexError) out.push(`    ${o.error(cut(p.indexError, 90))}`);
    if (!s) continue;
    const entry = (e: { id: string | null; title: string; owner: string | null }) => `${(e.id ?? "·").padEnd(6)} ${cut(plain(e.title), 60)}${e.owner ? ` — ${e.owner}` : ""}`;
    for (const b of s.blockers.slice(0, perProject)) out.push(`    ${o.blocked.padEnd(13)} ${entry(b)}`);
    if (s.blockers.length > perProject) out.push(`    ${t.more(s.blockers.length - perProject).trim()}`);
    const due = s.deadlines
      .map((d) => ({ d, left: Math.round((Date.parse(`${d.due}T00:00:00Z`) - midnight) / DAY) }))
      .filter((x) => x.left <= days);
    for (const { d, left } of due.slice(0, perProject)) out.push(`    ${(left < 0 ? t.overdue(-left) : left === 0 ? t.today : t.inDays(left)).padEnd(13)} ${entry(d)}`);
    if (due.length > perProject) out.push(`    ${t.more(due.length - perProject).trim()}`);
  }
  return out.join("\n");
}

// ---------------------------------------------------------------- find

export interface FindOptions {
  where?: string;
  fields?: string[];
  /** Only the items that are not closed. */
  open?: boolean;
  lang?: Lang;
}

export function find(ix: Index, type: string | undefined, { where: filter, fields, open, lang }: FindOptions = {}): string {
  const t = textOf(lang);
  const types = [...new Set(ix.items.map((o) => o.type))];
  if (!type) return `${t.types}: ${types.map((x) => `${x} (${ix.items.filter((o) => o.type === x).length})`).join(", ")}`;
  if (!types.includes(type)) return t.noType(type, types.join(", "));
  const superseded = supersededKeys(ix);
  const list = ix.items.filter((o) => o.type === type && !superseded.has(o.key) && matches(o, filter) && (!open || !isClosed(o)));
  if (list.length === 0) {
    // A field no item of the type has matches nothing: say which fields there are, not just "no match".
    const field = /^\s*([\p{L}\p{N}_-]+)\s*[~=]/u.exec(filter ?? "")?.[1];
    const known = [...new Set(ix.items.filter((o) => o.type === type).flatMap((o) => Object.keys(o.fields)))];
    if (field && !BUILT_IN_FIELDS.includes(field) && !known.includes(field)) return t.unknownField(type, field, ["status", "title", ...known.filter((k) => k !== "status" && k !== "title")].join(", "));
    return t.noMatch(type);
  }
  const cols = fields?.map(fieldKey);
  const rows = list.map((o) => {
    const extra = cols ? cols.map((c) => cut(plain(String(o.fields[c] ?? "—")), 50)) : [];
    return [o.id ?? "·", o.status ?? "—", cut(plain(o.title), cols ? 50 : 80), ...extra, where(o)].join(" | ");
  });
  const [id, status, title, place] = t.columns;
  return [t.findHead(count(t, list.length, type), filter, Boolean(open)), [id, status, title, ...(cols ?? []), place].join(" | "), ...rows].join("\n");
}

// ---------------------------------------------------------------- check

export function check(ix: Index, { file, all = false, lang }: { file?: string; all?: boolean; lang?: Lang } = {}): { text: string; problems: number } {
  const t = textOf(lang);
  const list = ix.diagnostics.filter((d) => !file || d.path === file);
  const problems = list.filter((d) => d.level !== "info");
  const notes = list.filter((d) => d.level === "info");
  const out: string[] = [];
  const row = (d: Diagnostic) => `  ${t.levels[d.level] ?? d.level}  ${d.code}  ${d.path ? `${d.path}:${d.line ?? 1}  ` : ""}${diagnosticText(d, lang ?? "en")}`;
  out.push(t.checkHead(count(t, problems.length, "problem"), count(t, notes.length, "note"), file, ix.items.length, ix.documents.length));
  out.push(...problems.map(row));
  const byCode = new Map<string, Diagnostic[]>();
  for (const d of notes) byCode.set(d.code, [...(byCode.get(d.code) ?? []), d]);
  for (const [, ds] of byCode) {
    const max = all ? ds.length : 8;
    out.push(...ds.slice(0, max).map(row));
    if (ds.length > max) out.push(t.moreCode(ds.length - max, ds[0]!.code));
  }
  return { text: out.join("\n"), problems: problems.length };
}

// ---------------------------------------------------------------- map

/** The repo as a map with the cost of every part: where things are and what it costs to read them. */
export function map(ix: Index, top = 12, lang?: Lang): string {
  const t = textOf(lang);
  const total = ix.documents.reduce((s, d) => s + d.tokens, 0);
  const byArea = new Map<string, { docs: number; tokens: number }>();
  for (const d of ix.documents) {
    const a = byArea.get(d.area ?? t.noArea) ?? { docs: 0, tokens: 0 };
    byArea.set(d.area ?? t.noArea, { docs: a.docs + 1, tokens: a.tokens + d.tokens });
  }
  const k = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`);
  const cited = new Map<string, Set<string>>();
  for (const l of ix.relations) if (CITING.includes(l.kind)) cited.set(l.to, (cited.get(l.to) ?? new Set()).add(l.from));
  const out = [t.mapHead(ix.project, ix.documents.length, k(total)), "", t.byArea];
  for (const [a, v] of [...byArea].sort((x, y) => y[1].tokens - x[1].tokens)) out.push(`  ${a.padEnd(14)} ${String(v.docs).padStart(4)} ${t.docs}  ~${k(v.tokens)} ${t.tokens}`);
  out.push("", t.items, `  ${[...new Set(ix.items.map((o) => o.type))].map((x) => `${x} ${ix.items.filter((o) => o.type === x).length}`).join(" · ")}`);
  out.push("", t.heaviest);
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
  /**
   * Items this edit touches that cite something another person changed recently: the work in
   * front of the agent may rest on a version that no longer holds.
   */
  others: { item: string; cited: string; change: ItemChange }[];
}

/** "open → taken", "new", "removed", "edited": what a change did to an item. */
export function transition(c: ItemChange, t: Text): string {
  if (c.added) return t.changeNew;
  if (c.removed) return t.changeRemoved;
  if ((c.before ?? null) !== (c.after ?? null)) return `${c.before ?? t.noStatus} → ${c.after ?? t.noStatus}`;
  return t.changeEdited;
}

/** "today", "yesterday" or the day, for the date of a change. */
function whenText(date: string, now: Date, t: Text): string {
  const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const day = local(new Date(date));
  if (day === local(now)) return t.today;
  if (day === local(new Date(now.getTime() - DAY))) return t.yesterday;
  return t.onDay(day);
}

/**
 * What an edit to a file touches elsewhere: for the items whose status changed (or that disappeared) since
 * `before`, who cites them; plus the citations and links of the file that lead nowhere.
 * `before` is the content of the file at the last commit, or null when the file is new.
 */
export function impact(ix: Index, schema: Schema, path: string, before: string | null, recent: ItemChange[] = []): Impact {
  const now = ix.items.filter((o) => o.path === path || o.elsewhere?.some((a) => a.path === path));
  const changes: Impact["changes"] = [];
  // Every item of the file as the last commit had it, to tell which ones this edit touched.
  const old = new Map<string, string>();
  const version = (o: { status: string | null; title: string; fields: Record<string, unknown> }) => JSON.stringify([o.status, o.title, Object.entries(o.fields).sort(([a], [b]) => a.localeCompare(b))]);
  if (before !== null) {
    const parsed = parseMarkdown(before);
    for (const [type, cfg] of Object.entries(schema.types)) {
      if (cfg.format === "document" || !picomatch(cfg.source, { dot: true })(path)) continue;
      for (const o of readItems(type, cfg, path, parsed)) if (o.id) old.set(`${type}:${o.id}`, version(o));
    }
  }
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

  // The items this edit touched (new, or different from the last commit) that cite an item someone else changed.
  const others: Impact["others"] = [];
  if (recent.length) {
    const byKey = new Map(ix.items.map((o) => [o.key, o]));
    const touched = now.filter((o) => o.id && o.path === path && old.get(`${o.type}:${o.id}`) !== version(o));
    for (const o of touched) {
      const cited = new Set(ix.relations.filter((l) => l.from === o.key && l.resolved && (l.kind === "cites" || l.kind === "field")).map((l) => l.to));
      for (const k of cited) {
        const target = byKey.get(k);
        if (!target?.id) continue;
        // `recent` is newest first: the last change is the one to look at.
        // A new item is not a change to what the edit relied on.
        const change = recent.find((c) => c.type === target.type && c.id === target.id);
        if (change?.added) continue;
        if (change) others.push({ item: o.id!, cited: target.id, change });
      }
    }
  }
  return { changes, unresolved, problems, others };
}

/** The impact as a short text for the agent; empty when there is nothing to say. */
export function impactText(path: string, i: Impact, max = 8, lang?: Lang, now = new Date()): string {
  const t = textOf(lang);
  const out: string[] = [];
  for (const o of i.others.slice(0, max)) {
    const c = o.change;
    out.push(t.othersChanged(o.item, o.cited, whenText(c.date, now, t), c.author, transition(c, t), c.pulled));
  }
  for (const c of i.changes) {
    const others = c.cited.filter((l) => l.path !== path);
    const what = c.removed ? t.goneEverywhere(c.id, c.type, path) : t.wentFrom(c.id, c.type, c.before ?? t.noStatus, c.after ?? t.noStatus, c.movedTo);
    if (others.length === 0) {
      if (c.removed) out.push(`${what}${t.nothingElse}`);
      continue;
    }
    const places = [...new Set(others.map((l) => `${l.path}:${l.line}`))];
    out.push(`${what}${t.citedOutside(count(t, places.length, "place"), places.slice(0, max).join(", "), places.length > max ? t.seeRadius(places.length - max, c.id) : "")}`);
  }
  if (i.unresolved.length) {
    const list = `${i.unresolved.slice(0, max).map((u) => `${u.id} (${t.line} ${u.line})`).join(", ")}${i.unresolved.length > max ? ` (+${i.unresolved.length - max})` : ""}`;
    out.push(t.unresolvedIds(path, count(t, i.unresolved.length, "id"), i.unresolved.length === 1, list));
  }
  for (const d of i.problems.slice(0, max)) out.push(`${d.code} ${t.at} ${path}:${d.line ?? 1}: ${diagnosticText(d, lang ?? "en")}`);
  return out.join("\n");
}

// ---------------------------------------------------------------- items (for other readers of the same formats)

/** The items as the indexer reads them, one per line: what a second reader of the formats must agree with. */
/**
 * The index as JSON, for the tools that apply a project's own conventions on top of Plancia (the plugin's
 * checks, the archive of done steps): the schema, the files of every type, the items with their fields and
 * the diagnostics. They read the formats through this, never with a reader of their own.
 */
export function readJson(ix: Index, schema: Schema, lang?: Lang): string {
  const superseded = supersededKeys(ix);
  const docs = ix.documents.map((d) => d.path);
  const files: Record<string, string[]> = {};
  // In the order of the type's sources (the open to-do before its archive), then by name.
  for (const [name, cfg] of Object.entries(schema.types)) {
    const seen = new Set<string>();
    for (const glob of cfg.source) {
      const match = picomatch(glob, { dot: true });
      for (const p of docs.filter((d) => match(d)).sort()) seen.add(p);
    }
    files[name] = [...seen];
  }
  return JSON.stringify({
    project: ix.project,
    schema,
    files,
    items: ix.items.map((o) => ({
      type: o.type,
      id: o.id,
      title: plain(o.title),
      status: o.status,
      kind: o.kind ?? null,
      fields: o.fields,
      path: o.path,
      line: o.line,
      endLine: o.endLine,
      superseded: superseded.has(o.key),
      elsewhere: (o.elsewhere ?? []).map((a) => ({ path: a.path, line: a.line, fields: a.fields })),
    })),
    diagnostics: ix.diagnostics.map((d) => ({ level: d.level, code: d.code, message: diagnosticText(d, lang ?? "en"), path: d.path ?? null, line: d.line ?? null })),
  });
}

// ---------------------------------------------------------------- archive

/** What `plancia archive` moves (or moved, with `--write`), and the files left with nothing open. */
export function archiveText(plan: ArchivePlan, schema: Schema, written: boolean, lang?: Lang): string {
  const t = textOf(lang);
  if (plan.moves.length === 0) return t.nothingToArchive;
  const out = [written ? t.archived(count(t, plan.moves.length, "item")) : t.toArchive(count(t, plan.moves.length, "item"))];
  for (const m of plan.moves) out.push(`  ${(m.id ?? "·").padEnd(6)} ${cut(plain(m.title), 60)}  ${m.from}:${m.line} → ${m.to}`);
  for (const e of plan.emptied) out.push(t.emptied(e.path, schema.types[e.type]?.status_section?.[0]));
  for (const o of plan.openInside ?? []) out.push(t.openInside(o.id ?? plain(o.title), o.open));
  if (!written) out.push(t.writeHint);
  return out.join("\n");
}

// ---------------------------------------------------------------- changelog

/** `plancia ids`: the IDs to add, or added, and what keeps none. */
export function idsText(plan: IdsPlan, written: boolean, lang?: Lang): string {
  const t = textOf(lang);
  const out: string[] = [];
  if (!plan.proposals.length && !plan.left.length && !plan.others.length) out.push(t.ids.none);
  if (plan.proposals.length) {
    out.push(written ? t.ids.written(count(t, plan.proposals.length, "id")) : t.ids.toAdd(count(t, plan.proposals.length, "id")));
    for (const p of plan.proposals) out.push(`  ${p.id.padEnd(7)} ${p.path}:${p.line}  ${cut(plain(p.title), 60)}`);
  }
  const noScheme = plan.left.filter((l) => l.problem === "no-scheme");
  const byHand = plan.left.filter((l) => l.problem === "by-hand");
  if (noScheme.length) out.push(t.ids.noScheme(noScheme.length), ...noScheme.slice(0, 8).map((l) => `  ·       ${l.path}:${l.line}  ${cut(plain(l.title), 60)}`));
  if (byHand.length) out.push(t.ids.byHand(byHand.length), ...byHand.slice(0, 8).map((l) => `  ·       ${l.path}:${l.line}  ${cut(plain(l.title), 60)}`));
  for (const o of plan.others) out.push(t.ids.others(o.type, o.count));
  if (plan.nested) out.push(t.ids.nested(plan.nested));
  if (plan.proposals.length && !written) out.push(t.ids.writeHint);
  return out.join("\n");
}

/** `plancia changelog`: what closed, one block per day, newest first; the undated at the end. */
export function changelogText(project: string, entries: ChangelogEntry[], { since, lang }: { since?: string; lang?: Lang } = {}): string {
  const t = textOf(lang);
  if (entries.length === 0) return t.changelogNone(since);
  const out = [t.changelogHead(project, count(t, entries.length, "item"), since)];
  const width = Math.min(8, Math.max(...entries.map((e) => (e.id ?? "·").length)));
  let day: string | null | undefined;
  for (const e of entries) {
    if (e.date !== day) {
      day = e.date;
      out.push("", day ?? t.undated);
    }
    out.push(`  ${(e.id ?? "·").padEnd(width)}  ${cut(plain(e.title), 90)}`);
  }
  return out.join("\n");
}
