import { fieldKey, type Item, type Relation, type View } from "@plancia/core";
import { matches, plainTitle } from "./work";

/**
 * The schema's `registry` views (people, companies…): one page each, with search,
 * filters on the fields and the links with the other registries.
 */

export interface RegistryView {
  view: View;
  /** The last piece of the address: "People" → "people". */
  slug: string;
}

export const registrySlug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "registry";

export function registriesOf(views: View[]): RegistryView[] {
  const seen = new Set<string>();
  return views
    .filter((v) => v.type === "registry")
    .map((view) => {
      let slug = registrySlug(view.name);
      for (let n = 2; seen.has(slug); n++) slug = `${registrySlug(view.name)}-${n}`;
      seen.add(slug);
      return { view, slug };
    });
}

export const registryItems = (view: View, items: Item[]) => items.filter((o) => view.of.includes(o.type) && matches(o, view.where));

/** The status field, under its English or Italian name. */
const isStatusField = (f: string) => f === "status" || f === "stato";

/** The value of a field: from the main row, otherwise from the first row in the other files that has it. */
export function fieldOf(o: Item, field: string): unknown {
  for (const c of [o.fields, ...(o.elsewhere ?? []).map((a) => a.fields)]) if (!empty(c[field])) return c[field];
  return undefined;
}

const empty = (v: unknown) => v === undefined || v === null || (typeof v === "string" && ["", "—", "-"].includes(v.trim()));

/** A field that repeats the title (the "Name" column) is not a column to show. */
function repeatsTitle(items: Item[], field: string): boolean {
  const filled = items.filter((o) => !empty(fieldOf(o, field)));
  return filled.length > 0 && filled.every((o) => plainTitle(String(fieldOf(o, field))) === plainTitle(o.title));
}

/** The fields present in the items, in order of appearance, without title, ID and status. */
function presentFields(items: Item[]): string[] {
  const order: string[] = [];
  for (const o of items) for (const c of [o.fields, ...(o.elsewhere ?? []).map((a) => a.fields)]) for (const k of Object.keys(c)) if (!order.includes(k)) order.push(k);
  return order.filter((k) => !["id", "title", "titolo", "status", "stato"].includes(k) && !repeatsTitle(items, k));
}

/** The table columns: the view's, otherwise the first fields filled in at least half of the rows. */
export function registryColumns(view: View, items: Item[], max = 4): string[] {
  if (view.fields?.length) return view.fields.map(fieldKey);
  return presentFields(items)
    .filter((k) => items.filter((o) => !empty(fieldOf(o, k))).length * 2 >= items.length)
    .slice(0, max);
}

/** The values of a field for the filters: lists and "a, b" cells give several values. */
export function filterValues(o: Item, field: string): string[] {
  return filterLabels(o, field).map((x) => x.toLowerCase());
}

/** Like `filterValues`, but as written: to show them. Every row of the item counts. */
function filterLabels(o: Item, field: string): string[] {
  const sources = isStatusField(field) ? [o.status] : [o.fields, ...(o.elsewhere ?? []).map((a) => a.fields)].map((c) => c[field]);
  const values = sources
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .filter((x) => !empty(x))
    .flatMap((x) => plainTitle(String(x)).split(/\s*[,;·]\s*/))
    .map((x) => x.trim())
    .filter((x) => x && x !== "—");
  const seen = new Set<string>();
  return values.filter((x) => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
}

export interface RegistryFilter {
  field: string;
  /** `value` lowercase (it goes in the address), `name` as first written. */
  values: { value: string; name: string; count: number }[];
}

/**
 * The filters: the view's, otherwise the status and the fields with few short values
 * (category, stage, via), not the notes.
 */
export function registryFilters(view: View, items: Item[]): RegistryFilter[] {
  const candidates = view.filters?.length ? view.filters.map((f) => (isStatusField(f) ? "status" : fieldKey(f))) : ["status", ...presentFields(items)];
  const filters: RegistryFilter[] = [];
  for (const field of candidates) {
    const count = new Map<string, number>();
    const names = new Map<string, string>();
    for (const o of items)
      for (const e of filterLabels(o, field)) {
        const v = e.toLowerCase();
        count.set(v, (count.get(v) ?? 0) + 1);
        if (!names.has(v)) names.set(v, e);
      }
    const values = [...count].map(([value, n]) => ({ value, name: names.get(value)!, count: n })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
    if (!view.filters?.length) {
      const covered = items.filter((o) => filterValues(o, field).length > 0).length;
      const short = values.every((v) => v.value.length <= 32);
      if (values.length < 2 || values.length > 10 || !short || covered * 2 < items.length) continue;
      // A field where every value appears once is free text, not a category.
      if (values.every((v) => v.count === 1)) continue;
    }
    if (values.length) filters.push({ field, values });
  }
  return filters;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** The text the registry search looks in: title, fields and the fields of the other rows of the same item. */
function searchText(o: Item): string {
  const fields = [o.fields, ...(o.elsewhere ?? []).map((a) => a.fields)].flatMap((c) => Object.values(c));
  return fold([o.title, o.status ?? "", ...fields.flat().map((v) => (empty(v) ? "" : String(v)))].join(" "));
}

export function filterRegistry(items: Item[], q: string | null, chosen: Record<string, string>): Item[] {
  const words = q ? fold(q).split(/\s+/).filter(Boolean) : [];
  return items.filter((o) => {
    for (const [field, value] of Object.entries(chosen)) if (!filterValues(o, field).includes(value.toLowerCase())) return false;
    if (words.length === 0) return true;
    const t = searchText(o);
    return words.every((p) => t.includes(p));
  });
}

export interface RegistryLinks {
  /** The items of the linked registries (people ↔ companies), most cited first. */
  registries: string[];
  /** The other linked documents and items, counted by type ("document" for documents), most present type first. */
  others: { type: string; count: number }[];
}

const typeOfKey = (k: string) => (k.startsWith("doc:") ? "document" : k.split(":")[0]!);

/** For every registry item, what it is linked to: the other registries apart, the rest counted. */
export function registryLinks(keys: string[], relations: Relation[], registryKeys: Set<string>): Map<string, RegistryLinks> {
  const neighbours = new Map<string, Map<string, number>>(keys.map((k) => [k, new Map()]));
  const count = (k: string, other: string) => {
    const m = neighbours.get(k);
    if (m && other !== k) m.set(other, (m.get(other) ?? 0) + 1);
  };
  for (const l of relations) {
    if (l.kind === "contains" || !l.resolved) continue;
    count(l.from, l.to);
    count(l.to, l.from);
  }
  return new Map(
    [...neighbours].map(([k, m]) => {
      const sorted = [...m].sort((a, b) => b[1] - a[1]).map(([c]) => c);
      const byType = new Map<string, number>();
      for (const c of sorted) if (!registryKeys.has(c) && !c.startsWith("id:")) byType.set(typeOfKey(c), (byType.get(typeOfKey(c)) ?? 0) + 1);
      const others = [...byType].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
      return [k, { registries: sorted.filter((c) => registryKeys.has(c)), others }];
    }),
  );
}
