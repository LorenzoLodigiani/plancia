import type { Item, Relation, View } from "@plancia/core";
import type { DocumentSummary } from "./data";
import { countStatuses, type Category, type Count } from "./today";

/**
 * The schema's `roadmap` view: one file per phase, steps grouped by section of the file,
 * sub-items under the item that contains them. Steps moved to an archive stay in their phase
 * (`home`, from the index), in a group of their own at the end.
 */

/** The group of the steps of a phase that sit in another file. */
export const ARCHIVED = "Done (archived)";
/** The group of the steps outside any section. Both are named on screen in the viewer's language. */
export const NO_SECTION = "No section";

/** The file an item belongs to: its own, or the phase it was archived from. */
export const homeOf = (o: Item) => o.home ?? o.path;

export interface Entry {
  item: Item;
  /** Every sub-item, at any depth, in file order; level 1 = direct child. */
  children: { item: Item; level: number }[];
  /** How many distinct documents and items cite the entry or are cited by it (sub-items excluded). */
  links: number;
}

export interface PhaseGroup {
  section: string;
  entries: Entry[];
  count: Count;
}

export interface Phase {
  path: string;
  /** "Phase 2" when the title is "Phase 2 · Territory", otherwise null. */
  tag: string | null;
  name: string;
  count: Count;
  category: Category;
  groups: PhaseGroup[];
}

/** "Phase 2 · Territory + forms — 🟡" → tag "Phase 2", name "Territory + forms". */
export function phaseName(title: string): { tag: string | null; name: string } {
  const clean = title.replace(/\s*[—–-]\s*[\p{Extended_Pictographic}⬜✅⛔️]+\s*$/u, "").trim();
  const m = /^(.{1,24}?)\s+[·:|–—-]\s+(.+)$/.exec(clean);
  return m ? { tag: m[1]!.trim(), name: m[2]!.trim() } : { tag: null, name: clean };
}

/** The status of a phase from its steps: done if all are done, in progress if something moved. */
export function phaseCategory(c: Count): Category {
  if (c.total > 0 && c.done === c.total) return "done";
  if (c.done + c.inProgress + c.blocked > 0) return c.inProgress === 0 && c.blocked > 0 ? "blocked" : "inProgress";
  return "todo";
}

export function linksByKey(relations: Relation[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  const add = (k: string, other: string) => m.set(k, (m.get(k) ?? new Set()).add(other));
  for (const l of relations) {
    if (l.kind === "contains" || l.from === l.to) continue;
    add(l.from, l.to);
    add(l.to, l.from);
  }
  return m;
}

export function roadmapPhases(view: View, items: Item[], documents: DocumentSummary[], relations: Relation[]): Phase[] {
  const types = new Set(view.of);
  const own = items.filter((o) => types.has(o.type));
  const keys = new Set(own.map((o) => o.key));
  const byKey = new Map(own.map((o) => [o.key, o]));
  // Sub-items: `contains` relations between two steps of the roadmap.
  const parentOf = new Map<string, string>();
  for (const l of relations) if (l.kind === "contains" && keys.has(l.from) && keys.has(l.to)) parentOf.set(l.to, l.from);
  const linked = linksByKey(relations);
  const titles = new Map(documents.map((d) => [d.path, d.title]));

  const byFile = new Map<string, Item[]>();
  for (const o of own) byFile.set(homeOf(o), [...(byFile.get(homeOf(o)) ?? []), o]);

  return [...byFile]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([path, list]) => {
      // The steps still in the phase file first, in file order; then the archived ones.
      list.sort((a, b) => (a.path === path ? 0 : 1) - (b.path === path ? 0 : 1) || a.path.localeCompare(b.path) || a.line - b.line);
      const childrenOf = new Map<string, Item[]>();
      for (const o of list) {
        const p = parentOf.get(o.key);
        if (p) childrenOf.set(p, [...(childrenOf.get(p) ?? []), o]);
      }
      const groups: PhaseGroup[] = [];
      for (const o of list) {
        if (parentOf.has(o.key) && byKey.has(parentOf.get(o.key)!)) continue;
        const section = o.path !== path ? ARCHIVED : (o.section ?? NO_SECTION);
        let g = groups.at(-1);
        if (!g || g.section !== section) groups.push((g = { section, entries: [], count: countStatuses([]) }));
        const descendants: Entry["children"] = [];
        const descend = (k: string, level: number) => {
          for (const f of childrenOf.get(k) ?? []) {
            descendants.push({ item: f, level });
            descend(f.key, level + 1);
          }
        };
        descend(o.key, 1);
        g.entries.push({ item: o, children: descendants, links: linked.get(o.key)?.size ?? 0 });
      }
      for (const g of groups) g.count = countStatuses(g.entries.flatMap((v) => [v.item, ...v.children.map((f) => f.item)]));
      const count = countStatuses(list);
      return { path, ...phaseName(titles.get(path) ?? path), count, category: phaseCategory(count), groups };
    });
}

/** The phase to open when the address does not ask for one: the first in progress, then the first not finished. */
export function initialPhase(phases: Phase[]): Phase | undefined {
  return phases.find((f) => f.category === "inProgress" || f.category === "blocked") ?? phases.find((f) => f.category !== "done") ?? phases[0];
}
