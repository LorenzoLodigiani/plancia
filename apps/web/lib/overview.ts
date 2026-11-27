import type { Commit, Count, SummaryEntry } from "@plancia/core";
import type { Indexing, Workspace } from "./data";
import { daysTo } from "./view";

/**
 * The overview of all projects: one row per project and the entries to look at, all together.
 * It reads only the summary of the latest indexing run and the recent commits, never the items.
 */

export const NO_CATEGORY = "no category";
/** Beyond these days without commits a project is idle. */
export const IDLE_DAYS = 14;

export interface Project {
  ws: Workspace;
  latest: Indexing | null;
  /** The recent commits (the last 30 days are enough). */
  commits: Commit[];
}

export interface ProjectRow {
  ws: Workspace;
  category: string | null;
  /** The tasks of every type with the task role, added up. */
  tasks: Count;
  /** The other types with a status (phases, steps…), by type. */
  others: { type: string; count: Count }[];
  blockers: number;
  overdue: number;
  /** Open tasks due from today to `days`. */
  upcoming: number;
  decisions: number;
  lastCommit: Date | null;
  commitsThisWeek: number;
  /** Indexed but without summary: the index was sent by an older Action. */
  noSummary: boolean;
  indexed: boolean;
}

const EMPTY: Count = { done: 0, inProgress: 0, todo: 0, blocked: 0, total: 0 };

function add(counts: Count[]): Count {
  return counts.reduce((a, c) => ({
    done: a.done + c.done,
    inProgress: a.inProgress + c.inProgress,
    todo: a.todo + c.todo,
    blocked: a.blocked + c.blocked,
    total: a.total + c.total,
  }), EMPTY);
}

/** Days from today to an entry's due date (negative if past); null without a date. */
export const entryDays = (v: SummaryEntry, today = new Date()) => (v.due ? daysTo(new Date(`${v.due}T00:00:00Z`), today) : null);

export function projectRow({ ws, latest, commits }: Project, today = new Date(), days = 14): ProjectRow {
  const s = latest?.summary ?? null;
  const dueDays = (s?.deadlines ?? []).map((v) => entryDays(v, today)!);
  const week = today.getTime() - 7 * 86_400_000;
  const last = commits.reduce<string | null>((m, c) => (m === null || c.date > m ? c.date : m), null);
  return {
    ws,
    category: latest?.category ?? null,
    tasks: add((s?.statuses ?? []).filter((x) => x.role === "task").map((x) => x.count)),
    others: (s?.statuses ?? []).filter((x) => x.role !== "task").map(({ type, count }) => ({ type, count })),
    blockers: s?.blockers.length ?? 0,
    overdue: dueDays.filter((g) => g < 0).length,
    upcoming: dueDays.filter((g) => g >= 0 && g <= days).length,
    decisions: s?.openDecisions ?? 0,
    lastCommit: last ? new Date(last) : null,
    commitsThisWeek: commits.filter((c) => new Date(c.date).getTime() >= week).length,
    noSummary: !!latest && !s,
    indexed: !!latest,
  };
}

/** The categories present, alphabetically; projects without a category last. */
export function categories(rows: ProjectRow[]): string[] {
  const names = [...new Set(rows.map((r) => r.category ?? NO_CATEGORY))];
  return names.sort((a, b) => (a === NO_CATEGORY ? 1 : 0) - (b === NO_CATEGORY ? 1 : 0) || a.localeCompare(b));
}

/** Rows grouped by category, in the order of `categories()`; within, by name. */
export function byCategory(rows: ProjectRow[]): [string, ProjectRow[]][] {
  return categories(rows).map((c) => [
    c,
    rows.filter((r) => (r.category ?? NO_CATEGORY) === c).sort((a, b) => a.ws.name.localeCompare(b.ws.name)),
  ]);
}

export interface WatchEntry {
  ws: Workspace;
  entry: SummaryEntry;
  blocked: boolean;
  days: number | null;
}

/**
 * What to look at across projects: blockers first, then deadlines within `days` (overdue included),
 * nearest first. A task that is both blocked and due appears once, among the blockers.
 */
export function toWatch(projects: Project[], today = new Date(), days = 14): WatchEntry[] {
  const entries: WatchEntry[] = [];
  const seen = new Set<string>();
  for (const { ws, latest } of projects) {
    for (const v of latest?.summary?.blockers ?? []) {
      seen.add(`${ws.id}|${v.key}`);
      entries.push({ ws, entry: v, blocked: true, days: entryDays(v, today) });
    }
  }
  for (const { ws, latest } of projects) {
    for (const v of latest?.summary?.deadlines ?? []) {
      const g = entryDays(v, today);
      if (g === null || g > days || seen.has(`${ws.id}|${v.key}`)) continue;
      entries.push({ ws, entry: v, blocked: false, days: g });
    }
  }
  const order = (x: WatchEntry) => x.days ?? Infinity;
  return entries.sort((a, b) => (a.blocked === b.blocked ? 0 : a.blocked ? -1 : 1) || order(a) - order(b) || a.ws.name.localeCompare(b.ws.name));
}

/** Totals across projects, for the row of figures at the top. */
export function totals(rows: ProjectRow[], today = new Date()) {
  return {
    tasks: add(rows.map((r) => r.tasks)),
    blockers: rows.reduce((n, r) => n + r.blockers, 0),
    overdue: rows.reduce((n, r) => n + r.overdue, 0),
    upcoming: rows.reduce((n, r) => n + r.upcoming, 0),
    decisions: rows.reduce((n, r) => n + r.decisions, 0),
    idle: rows.filter((r) => idle(r, today)).length,
  };
}

/** An idle project: no commit for more than IDLE_DAYS days (or none known). */
export function idle(r: ProjectRow, today = new Date()): boolean {
  return !r.lastCommit || today.getTime() - r.lastCommit.getTime() > IDLE_DAYS * 86_400_000;
}
