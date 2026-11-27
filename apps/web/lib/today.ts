import type { Commit, Item } from "@plancia/core";
import { countStatuses, type Category, type Count } from "@plancia/core/conventions";
import type { DocumentSummary } from "./data";
import { isInProgress } from "./conventions";
import { people, TIME_ZONE } from "./view";

/** The four categories Today colours statuses by, whatever they are called in the schema: they live in core. */
export { category, CATEGORIES, countStatuses, type Category, type Count } from "@plancia/core/conventions";

/** Status colours, the same across the app: green done, yellow in progress, red blocked, grey to do. */
export const CATEGORY_COLOR: Record<Category, string> = {
  done: "bg-emerald-500",
  inProgress: "bg-amber-400",
  blocked: "bg-rose-500",
  todo: "bg-zinc-200",
};

/** The calendar day ("2026-11-13") of an instant, in a time zone. */
export function localDay(date: Date, timeZone = TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** The area of the commits that touch no indexed document; the screens give it a name (`t.today.outsideIndex`). */
export const OUTSIDE_INDEX = "outside the index";

export interface ActivityDay {
  day: string;
  /** Commits by area: each commit goes to the area where it touched most indexed documents. */
  byArea: Record<string, number>;
  total: number;
}

/**
 * The commits of the last `days` days, one column per day, from the oldest to today.
 * Areas in decreasing commit order; commits that touch no indexed document last.
 */
export function activityByDay(
  commits: Commit[],
  documents: DocumentSummary[],
  days: number,
  now = new Date(),
  timeZone = TIME_ZONE,
): { days: ActivityDay[]; areas: string[] } {
  const area = new Map(documents.map((d) => [d.path, d.area ?? OTHER_AREA]));
  const columns: ActivityDay[] = [];
  // At UTC noon the local day does not jump with daylight saving.
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12);
  const today = localDay(now, timeZone);
  const shift = localDay(new Date(base), timeZone) === today ? 0 : today > localDay(new Date(base), timeZone) ? 1 : -1;
  for (let i = days - 1; i >= 0; i--) {
    columns.push({ day: localDay(new Date(base + (shift - i) * 86_400_000), timeZone), byArea: {}, total: 0 });
  }
  const byDay = new Map(columns.map((c) => [c.day, c]));
  const totals = new Map<string, number>();
  for (const c of commits) {
    const column = byDay.get(localDay(new Date(c.date), timeZone));
    if (!column) continue;
    const count = new Map<string, number>();
    for (const f of new Set(c.files)) if (area.has(f)) count.set(area.get(f)!, (count.get(area.get(f)!) ?? 0) + 1);
    const a = [...count].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0]?.[0] ?? OUTSIDE_INDEX;
    column.byArea[a] = (column.byArea[a] ?? 0) + 1;
    column.total++;
    totals.set(a, (totals.get(a) ?? 0) + 1);
  }
  const areas = [...totals]
    .sort((x, y) => (x[0] === OUTSIDE_INDEX ? 1 : 0) - (y[0] === OUTSIDE_INDEX ? 1 : 0) || y[1] - x[1] || x[0].localeCompare(y[0]))
    .map(([a]) => a);
  return { days: columns, areas };
}

/** The area of the documents the schema puts in no area; the screens give it a name (`t.today.otherArea`). */
export const OTHER_AREA = "other";

/** The owner of the tasks without one; the screens give it a name (`t.today.noOwner`). */
export const NO_OWNER = "no owner";

/** Open tasks per person named in the owner field; a task of two people counts for both. */
export function loadByOwner(tasks: Item[]): { person: string; count: Count }[] {
  const byPerson = new Map<string, Item[]>();
  for (const t of tasks) {
    const who = people(t.fields.owner);
    for (const p of who.length ? who : [NO_OWNER]) byPerson.set(p, [...(byPerson.get(p) ?? []), t]);
  }
  return [...byPerson]
    .map(([person, list]) => ({ person, count: countStatuses(list) }))
    .sort((a, b) => (a.person === NO_OWNER ? 1 : 0) - (b.person === NO_OWNER ? 1 : 0) || b.count.total - a.count.total || a.person.localeCompare(b.person));
}

/**
 * Tasks with a due date on the timeline: one column for the overdue ones, then one per day from today to `days`.
 * Within a column, the ones in progress first.
 */
export function deadlineColumns<T extends { item: Item; days: number | null }>(entries: T[], days = 14): { overdue: T[]; byDay: T[][] } {
  const sort = (a: T, b: T) => (isInProgress(b.item) ? 1 : 0) - (isInProgress(a.item) ? 1 : 0) || (a.days ?? 0) - (b.days ?? 0);
  const overdue = entries.filter((v) => v.days !== null && v.days < 0).sort(sort);
  const byDay = Array.from({ length: days + 1 }, (_, g) => entries.filter((v) => v.days === g).sort(sort));
  return { overdue, byDay };
}
