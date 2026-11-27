import type { Item, Relation, RelationKind, StatusKind } from "@plancia/core";
import type { DocumentSummary } from "./data";

/** Pure functions the screens use on the index data. No network: they are tested. */

export interface Node {
  key: string;
  /** The item type, `document` for a file, `id` for an unresolved ID. */
  type: string;
  title: string;
  id: string | null;
  status: string | null;
  /** What the status means, from the index (items only). */
  kind?: StatusKind | null;
  path: string | null;
  area: string | null;
}

/** Every node of the index by key: gives a name to both ends of a relation. */
export function nodesByKey(documents: DocumentSummary[], items: Item[]): Map<string, Node> {
  const m = new Map<string, Node>();
  for (const d of documents) m.set(d.key, { key: d.key, type: d.type ?? "document", title: d.title, id: null, status: null, path: d.path, area: d.area });
  for (const o of items) m.set(o.key, { key: o.key, type: o.type, title: o.title, id: o.id, status: o.status, kind: o.kind, path: o.path, area: o.area });
  return m;
}

export function nodeOf(nodes: Map<string, Node>, key: string): Node {
  const n = nodes.get(key);
  if (n) return n;
  if (key.startsWith("id:")) return { key, type: "id", title: key.slice(3), id: key.slice(3), status: null, path: null, area: null };
  return { key, type: "unknown", title: key, id: null, status: null, path: null, area: null };
}

export interface Group {
  type: string;
  entries: { node: Node; relations: Relation[] }[];
}

const DEFAULT_KINDS: RelationKind[] = ["cites", "link", "field", "supersedes"];

/**
 * The radius of a node: what cites it, links to it or depends on it (incoming relations, `contains` excluded),
 * grouped by the type of what points to it, with occurrences gathered by source.
 */
export function radius(key: string, relations: Relation[], nodes: Map<string, Node>, kinds: RelationKind[] = DEFAULT_KINDS): Group[] {
  return group(relations.filter((l) => l.to === key && kinds.includes(l.kind)), (l) => l.from, nodes);
}

/** What a node cites or links to (outgoing relations, `contains` excluded). */
export function outgoing(key: string, relations: Relation[], nodes: Map<string, Node>, kinds: RelationKind[] = DEFAULT_KINDS): Group[] {
  return group(relations.filter((l) => l.from === key && kinds.includes(l.kind)), (l) => l.to, nodes);
}

function group(list: Relation[], end: (l: Relation) => string, nodes: Map<string, Node>): Group[] {
  const byNode = new Map<string, Relation[]>();
  for (const l of list) byNode.set(end(l), [...(byNode.get(end(l)) ?? []), l]);
  const byType = new Map<string, Group>();
  for (const [k, ls] of byNode) {
    const node = nodeOf(nodes, k);
    const g = byType.get(node.type) ?? { type: node.type, entries: [] };
    g.entries.push({ node, relations: ls });
    byType.set(node.type, g);
  }
  const groups = [...byType.values()];
  for (const g of groups) g.entries.sort((a, b) => b.relations.length - a.relations.length || a.node.title.localeCompare(b.node.title));
  return groups.sort((a, b) => b.entries.length - a.entries.length);
}

/** How many distinct sources cite each key (`cites`, `link`, `field` relations). */
export function countCitations(relations: Relation[]): Map<string, number> {
  const sources = new Map<string, Set<string>>();
  for (const l of relations) {
    if (l.kind === "contains" || l.kind === "supersedes") continue;
    sources.set(l.to, (sources.get(l.to) ?? new Set()).add(l.from));
  }
  return new Map([...sources].map(([k, s]) => [k, s.size]));
}

/** Hand-written due dates ("26/11/2026", "January 2027"): the rule lives in core, the summary uses it too. */
export { parseDueDate } from "@plancia/core/conventions";

/** Days from today to the date (negative if past), at UTC midnight. */
export function daysTo(date: Date, today = new Date()): number {
  const a = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((date.getTime() - a) / 86_400_000);
}

/** The days to a due date in words: "3 days overdue", "today", "tomorrow", "in 5 days". */
export function daysLabel(g: number): string {
  if (g < -1) return `${-g} days overdue`;
  if (g === -1) return "overdue since yesterday";
  if (g === 0) return "today";
  if (g === 1) return "tomorrow";
  return `in ${g} days`;
}

/** How long ago, in calendar days: "today", "yesterday", "5 days ago". */
export function daysAgo(date: Date, today = new Date()): string {
  const g = -daysTo(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())), today);
  return g <= 0 ? "today" : g === 1 ? "yesterday" : `${g} days ago`;
}

/** Whether an owner field ("Ana + Ben", "CEO + Claude") names the person, by first name. */
export function names(owner: unknown, name: string): boolean {
  if (typeof owner !== "string" || !name.trim()) return false;
  const first = name.trim().split(/\s+/)[0]!.toLowerCase();
  return owner.toLowerCase().split(/[^\p{L}]+/u).includes(first);
}

/** The people in an owner field, separated by + , / "and" (or the Italian "e"). */
export function people(owner: unknown): string[] {
  if (typeof owner !== "string") return [];
  return owner.split(/\s*(?:\+|,|\/|\band\b|\be\b)\s*/).map((s) => s.trim()).filter(Boolean);
}

/** An excerpt of the text around the first occurrence, for search results. */
export function excerpt(text: string, query: string, width = 90): string | null {
  const i = text.toLowerCase().indexOf(query.toLowerCase());
  if (i === -1) return null;
  const from = Math.max(0, i - width);
  const to = Math.min(text.length, i + query.length + width);
  return `${from > 0 ? "…" : ""}${text.slice(from, to).replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim()}${to < text.length ? "…" : ""}`;
}

/** The text of a Markdown line without syntax: "**Budget (B1)** and `numbers.md`" → "Budget (B1) and numbers.md". */
export function plain(md: string): string {
  return md
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** The time zone used for "since yesterday": `PLANCIA_TIME_ZONE`, UTC by default. */
export const TIME_ZONE = process.env.PLANCIA_TIME_ZONE || "UTC";

/** Midnight at the start of yesterday in a time zone, as an absolute instant. "What changed since yesterday" starts here. */
export function startOfYesterday(now = new Date(), timeZone = TIME_ZONE): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  // Offset between the time zone and UTC at this instant, then local midnight of yesterday.
  const localAsUtc = Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!);
  const offset = localAsUtc - Math.floor(now.getTime() / 60_000) * 60_000;
  return new Date(Date.UTC(+parts.year!, +parts.month! - 1, +parts.day! - 1) - offset);
}
