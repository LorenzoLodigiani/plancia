import type { Item } from "./model.ts";

/** The status field, under its English or Italian name. */
const isStatusField = (field: string) => field === "status" || field === "stato";
/** The fields every item has besides its own: what `matches` reads when the item has no field of that name. */
export const BUILT_IN_FIELDS = ["status", "stato", "type", "tipo", "id", "title", "titolo"];

/**
 * The `where` filter of a view, also used by `plancia find`: `field~text` (contains, case-insensitive,
 * also inside a list) or `field=value` (equal). Without a filter everything passes; a malformed filter
 * lets nothing through. `title` is the item's title, as `find` shows it, unless the item has a field of that name.
 */
export function matches(o: Item, where: string | undefined): boolean {
  if (!where?.trim()) return true;
  const m = /^\s*([\p{L}\p{N}_-]+)\s*(~|=)\s*(.+?)\s*$/u.exec(where);
  if (!m) return false;
  const [, field, op, expected] = m as unknown as [string, string, string, string];
  const v = isStatusField(field) ? o.status : field === "type" || field === "tipo" ? o.type : field === "id" ? o.id : field in o.fields ? o.fields[field] : field === "title" || field === "titolo" ? o.title : undefined;
  const values = (Array.isArray(v) ? v : [v]).filter((x) => x !== undefined && x !== null).map((x) => String(x).toLowerCase());
  const a = expected.toLowerCase();
  return op === "~" ? values.some((x) => x.includes(a)) : values.some((x) => x === a);
}
