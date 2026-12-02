import { blocks, countStatuses, dueOf, isClosed, isOpen, parseDueDate, roleOf, type Count, type Role, type StatusKind } from "./conventions.ts";
import type { Item } from "./model.ts";

/**
 * The summary of a project for the overview of all projects: a few numbers and the entries to look at.
 * It is computed with the index, so the overview reads one row per project and not every item.
 * Due dates stay dates: the days left are counted when you look.
 */

export interface SummaryEntry {
  key: string;
  type: string;
  id: string | null;
  title: string;
  status: string | null;
  kind?: StatusKind | null;
  owner: string | null;
  /** The due date read from the `due` field, as an ISO day ("2026-11-26"); null when there is no date. */
  due: string | null;
}

export interface Summary {
  /** The items with a status, by type: first the types with the task role, then the others in schema order. */
  statuses: { type: string; role: Role | null; count: Count }[];
  openDecisions: number;
  /** Blocked tasks and open blockers. */
  blockers: SummaryEntry[];
  /** Open tasks with a date in the `due` field, nearest first (overdue ones first). */
  deadlines: SummaryEntry[];
}

export const MAX_ENTRIES = 50;

/**
 * `types`: the types that count for the status, in schema order (registries, like people and companies, do not).
 * Without it, every type with a status counts.
 */
export function summarize(items: Item[], roles: Record<string, Role>, types?: string[], superseded: Set<string> = new Set()): Summary {
  const role = (o: Item) => roleOf(o.type, roles);
  // A version a newer one replaced is history: it is not to decide, due or blocking any more.
  const current = (o: Item) => !superseded.has(o.key);
  const order = types ?? [];
  const position = (t: string) => (order.includes(t) ? order.indexOf(t) : order.length);
  const counts = (t: string) => !types || types.includes(t);

  const byType = new Map<string, Item[]>();
  for (const o of items) if (counts(o.type) && (o.status !== null || role(o) === "task")) byType.set(o.type, [...(byType.get(o.type) ?? []), o]);
  const statuses = [...byType]
    .map(([type, list]) => ({ type, role: roleOf(type, roles), count: countStatuses(list) }))
    .sort((a, b) => (a.role === "task" ? 0 : 1) - (b.role === "task" ? 0 : 1) || position(a.type) - position(b.type) || a.type.localeCompare(b.type));

  const entry = (o: Item): SummaryEntry => {
    const date = parseDueDate(dueOf(o));
    return {
      key: o.key,
      type: o.type,
      id: o.id,
      title: o.title,
      status: o.status,
      ...(o.kind ? { kind: o.kind } : {}),
      owner: typeof o.fields.owner === "string" ? o.fields.owner : null,
      due: date ? date.toISOString().slice(0, 10) : null,
    };
  };

  const blockers = items.filter((o) => current(o) && blocks(o, roles)).slice(0, MAX_ENTRIES).map(entry);
  const deadlines = items
    .filter((o) => current(o) && role(o) === "task" && !isClosed(o))
    .map(entry)
    .filter((v) => v.due !== null)
    .sort((a, b) => a.due!.localeCompare(b.due!))
    .slice(0, MAX_ENTRIES);
  const openDecisions = items.filter((o) => current(o) && role(o) === "decision" && isOpen(o)).length;

  return { statuses, openDecisions, blockers, deadlines };
}

/** The format of the overview `GET /api/overview` answers with; a reader that finds another one says so. */
export const OVERVIEW_FORMAT = 1;

/** One project of the overview an agent reads with a personal token: the latest indexing run, no items. */
export interface OverviewProject {
  name: string;
  /** `owner/repo`, as linked. */
  repo: string;
  branch: string;
  /** When the latest index was received; null for a workspace never indexed. */
  indexedAt: string | null;
  commit: string | null;
  category: string | null;
  /** Null for a workspace never indexed, or indexed before summaries existed. */
  summary: Summary | null;
  /** Why the last push was not indexed, when it was not. */
  indexError: string | null;
  indexErrorAt: string | null;
}

export interface Overview {
  format: number;
  projects: OverviewProject[];
}
