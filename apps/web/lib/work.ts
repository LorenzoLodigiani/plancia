import type { Item, Relation } from "@plancia/core";
import { isClosed, kindOf, sortStatuses, type StatusKind } from "./conventions";
import { people } from "./view";

/** Pure helpers of the Work, Decisions and Item screens. */

/** Removes the most common Markdown syntax from a title: `code`, **bold**, ~~strike~~, [text](link). */
export function plainTitle(s: string): string {
  return s
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .trim();
}

const escapeRegex = (s: string) => s.replace(/[.*+?^$|()[\]\\{}]/g, "\\$&");

/** Removes from the title a prefix equal to the ID ("D1: the contract…" → "The contract…"), already shown apart. */
export function withoutIdPrefix(title: string, id: string | null): string {
  if (!id) return title;
  const prefix = new RegExp("^" + escapeRegex(id) + "\\s*[:·—–-]\\s*");
  const t = title.replace(prefix, "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : title;
}

/** "Ana" → "An", "Clinical lead" → "CL", "CEO" → "Ce". */
export function initials(name: string): string {
  // "Claude (draft)" → "Claude": parentheses are notes, not names.
  const words = name.replace(/\([^)]*\)/g, " ").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length >= 2) return (words[0]![0]! + words[1]![0]!).toUpperCase();
  return (words[0] ?? "?").slice(0, 2).toUpperCase().replace(/^(.)(.)$/, (_, a: string, b: string) => a + b.toLowerCase());
}

export interface WorkFilters {
  type: string | null;
  owner: string | null;
  area: string | null;
}

/** Work items: those with a status, minus the types that have a screen of their own. */
export function workItems(items: Item[], excluded: (type: string) => boolean): Item[] {
  return items.filter((o) => o.status && !excluded(o.type));
}

export function filter(items: Item[], f: WorkFilters): Item[] {
  return items.filter(
    (o) =>
      (!f.type || o.type === f.type) &&
      (!f.area || o.area === f.area) &&
      (!f.owner || people(o.fields["owner"]).some((p) => p.toLowerCase() === f.owner!.toLowerCase())),
  );
}

export interface Column {
  status: string;
  closed: boolean;
  /** What the status means, when the columns are statuses; null for other fields (a pipeline stage). */
  kind: StatusKind | null;
  items: Item[];
}

/** The status field, under its English or Italian name. */
const isStatusField = (field: string) => field === "status" || field === "stato";

/** The value of a field for the columns of a view: `status` is the status; lists give their first element. */
export function fieldValue(o: Item, field: string): string | null {
  if (isStatusField(field)) return o.status;
  const v = o.fields[field];
  const first = Array.isArray(v) ? v[0] : v;
  return first === undefined || first === null || first === "" ? null : String(first);
}

export const NO_VALUE = "—";

/**
 * The kanban columns: by status in status order; by another field (the stage of a pipeline, for example)
 * in the order the values appear in the repo. Items without a value go to a "—" column at the end.
 */
export function columns(items: Item[], field = "status"): Column[] {
  const values = items.map((o) => fieldValue(o, field) ?? NO_VALUE);
  const present = values.filter((v) => v !== NO_VALUE);
  // What each status name means here, from the first item that has it.
  const kinds = new Map<string, Item>();
  for (const o of items) if (o.status && !kinds.has(o.status)) kinds.set(o.status, o);
  const order = isStatusField(field) ? sortStatuses(present, kinds) : [...new Set(present)];
  if (values.includes(NO_VALUE)) order.push(NO_VALUE);
  return order.map((status) => ({
    status,
    closed: isStatusField(field) && isClosed(kinds.get(status) ?? status),
    kind: isStatusField(field) ? kindOf(kinds.get(status) ?? status) : null,
    items: items.filter((o) => (fieldValue(o, field) ?? NO_VALUE) === status),
  }));
}

/**
 * The `where` filter of a view: `field~text` (contains, case-insensitive, also inside a list)
 * or `field=value` (equal). Without a filter everything passes; a malformed filter lets nothing through.
 */
export function matches(o: Item, where: string | undefined): boolean {
  if (!where?.trim()) return true;
  const m = /^\s*([\p{L}\p{N}_-]+)\s*(~|=)\s*(.+?)\s*$/u.exec(where);
  if (!m) return false;
  const [, field, op, expected] = m as unknown as [string, string, string, string];
  const v = isStatusField(field) ? o.status : field === "type" || field === "tipo" ? o.type : o.fields[field];
  const values = (Array.isArray(v) ? v : [v]).filter((x) => x !== undefined && x !== null).map((x) => String(x).toLowerCase());
  const a = expected.toLowerCase();
  return op === "~" ? values.some((x) => x.includes(a)) : values.some((x) => x === a);
}

/** Distinct values of a list, sorted, without empty ones. */
export function distinct(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b));
}

export type DueTone = "overdue" | "soon" | "normal";
export function dueTone(days: number): DueTone {
  return days < 0 ? "overdue" : days <= 7 ? "soon" : "normal";
}

/** "today", "tomorrow", "in 5 days", "3 days ago". */
export function when(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/** Supersessions: what is superseded by what, and what supersedes what (`supersedes` relations go from new to old). */
export function supersessions(relations: Relation[]): { supersededBy: Map<string, string>; supersedes: Map<string, string[]> } {
  const supersededBy = new Map<string, string>();
  const supersedes = new Map<string, string[]>();
  for (const l of relations) {
    if (l.kind !== "supersedes") continue;
    supersededBy.set(l.to, l.from);
    supersedes.set(l.from, [...(supersedes.get(l.from) ?? []), l.to]);
  }
  return { supersededBy, supersedes };
}

export type Piece = { text: string } | { id: string };

/** Splits a text into pieces, isolating known IDs (whole words) to render them as links. */
export function splitIds(text: string, ids: Set<string>): Piece[] {
  if (ids.size === 0) return [{ text }];
  const pieces: Piece[] = [];
  const re = /[\p{L}\p{N}.]+/gu;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const word = m[0].replace(/\.+$/, "");
    if (!ids.has(word)) continue;
    if (m.index! > last) pieces.push({ text: text.slice(last, m.index) });
    pieces.push({ id: word });
    last = m.index! + word.length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
}

/** A `date` field as readable text, when it holds an ISO date. */
export function readableDate(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (!m) return v.trim() || null;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  const text = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return v.replace(m[0], text).trim();
}
