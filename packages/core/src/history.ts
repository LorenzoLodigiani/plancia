import { field } from "./conventions.ts";
import type { Item, Relation } from "./model.ts";

/**
 * The history of an item: the versions linked by `supersedes`, oldest first. Nothing is written for it:
 * it comes from what the repo already keeps (a decision reopened in a new row, a source with `superseded_by`).
 */

export interface Version {
  item: Item;
  /** The date written on the version (`date`, `data`), as written: "2026-11-09", "2026-09". */
  date: string | null;
  /** The version nothing supersedes. */
  current: boolean;
  /** What this version cites that the versions it supersedes did not: often what made it change. */
  brought: string[];
}

const CITING = new Set(["cites", "field"]);

const dateOf = (o: Item): string | null => /\d{4}-\d{2}(?:-\d{2})?/.exec(String(field(o.fields, "date", "data") ?? ""))?.[0] ?? null;

/** The versions of the item with this key, oldest first; empty when nothing supersedes it and it supersedes nothing. */
export function history(key: string, items: Item[], relations: Relation[]): Version[] {
  const byKey = new Map(items.map((o) => [o.key, o]));
  const newer = new Map<string, string[]>();
  const older = new Map<string, string[]>();
  for (const l of relations) {
    if (l.kind !== "supersedes" || !l.resolved || !byKey.has(l.from) || !byKey.has(l.to)) continue;
    newer.set(l.to, [...(newer.get(l.to) ?? []), l.from]);
    older.set(l.from, [...(older.get(l.from) ?? []), l.to]);
  }
  if (!newer.has(key) && !older.has(key)) return [];

  // Every version reachable from this one, in both directions.
  const chain = new Set([key]);
  const queue = [key];
  while (queue.length) {
    const k = queue.pop()!;
    for (const n of [...(newer.get(k) ?? []), ...(older.get(k) ?? [])]) {
      if (chain.has(n)) continue;
      chain.add(n);
      queue.push(n);
    }
  }

  // Oldest first: a version comes after the ones it supersedes; between free ones, by date, then by place.
  const before = (a: Item, b: Item) =>
    (dateOf(a) ?? "").localeCompare(dateOf(b) ?? "") || a.path.localeCompare(b.path) || a.line - b.line;
  const waiting = new Map([...chain].map((k) => [k, (older.get(k) ?? []).filter((o) => chain.has(o)).length]));
  const order: Item[] = [];
  while (waiting.size) {
    let ready = [...waiting].filter(([, n]) => n === 0).map(([k]) => byKey.get(k)!);
    // A cycle (A supersedes B, B supersedes A) is a mistake in the repo: it is broken at the oldest.
    if (!ready.length) ready = [...waiting.keys()].map((k) => byKey.get(k)!);
    const next = ready.sort(before)[0]!;
    order.push(next);
    waiting.delete(next.key);
    for (const n of newer.get(next.key) ?? []) if (waiting.has(n)) waiting.set(n, waiting.get(n)! - 1);
  }

  const citesOf = (k: string) =>
    new Set(relations.filter((l) => l.from === k && CITING.has(l.kind) && l.resolved && !chain.has(l.to)).map((l) => l.to));
  return order.map((o) => {
    const previous = new Set((older.get(o.key) ?? []).flatMap((k) => [...citesOf(k)]));
    const supersedes = older.get(o.key)?.some((k) => chain.has(k)) ?? false;
    return {
      item: o,
      date: dateOf(o),
      current: !(newer.get(o.key) ?? []).some((k) => chain.has(k)),
      brought: supersedes ? [...citesOf(o.key)].filter((k) => !previous.has(k)).sort() : [],
    };
  });
}
