import type { Item } from "./model.ts";

/**
 * How Plancia reads statuses, roles and due dates, whatever they are called in the schema.
 * Used by the overview summary (here) and by the web app's screens: one implementation.
 * Status words are recognised in English and in Italian, so older schemas keep working.
 */

/** The roles the screens know. A type takes one from the schema (`role:`) or from its name. */
export const ROLES = ["task", "decision", "blocker"] as const;
export type Role = (typeof ROLES)[number];

/** Italian role names accepted in older schemas and indexes. */
const ROLE_ALIASES: Record<string, Role> = { decisione: "decision", bloccante: "blocker" };

/** The role of a type: the one declared in the index, otherwise the type name itself if it is a role. */
export function roleOf(type: string, roles?: Record<string, Role>): Role | null {
  if (roles && type in roles) return roles[type]!;
  if ((ROLES as readonly string[]).includes(type)) return type as Role;
  return ROLE_ALIASES[type] ?? null;
}

export const isClosed = (status: string | null) => /^(done|closed|taken|archived|resolved|solved|fatt[oa]|chius[oa]|pres[oa]|archiviat[oa]|risolt[oa])$/i.test(status ?? "");
export const isBlocked = (status: string | null) => /^(blocked|bloccat[oa])$/i.test(status ?? "");
export const isInProgress = (status: string | null) => /^(in progress|doing|in corso)$/i.test(status ?? "");
export const isOpen = (status: string | null) => /^(open|apert[oa])$/i.test(status ?? "");

/** The four categories statuses are coloured by. */
export type Category = "done" | "inProgress" | "todo" | "blocked";
export const CATEGORIES: Category[] = ["done", "inProgress", "blocked", "todo"];

export function category(status: string | null): Category {
  if (isClosed(status)) return "done";
  if (isBlocked(status)) return "blocked";
  if (isInProgress(status)) return "inProgress";
  return "todo";
}

export type Count = Record<Category, number> & { total: number };

export function countStatuses(items: Pick<Item, "status">[]): Count {
  const c: Count = { done: 0, inProgress: 0, todo: 0, blocked: 0, total: 0 };
  for (const o of items) {
    c[category(o.status)]++;
    c.total++;
  }
  return c;
}

/** An item that blocks: blocked, or a blocker not yet closed. */
export const blocks = (o: Pick<Item, "type" | "status">, roles?: Record<string, Role>) =>
  isBlocked(o.status) || (roleOf(o.type, roles) === "blocker" && !isClosed(o.status));

/** The value of a field under its English name or its Italian one (older schemas): `field(f, "due", "entro")`. */
export function field(fields: Record<string, unknown>, ...names: string[]): unknown {
  for (const n of names) if (fields[n] !== undefined && fields[n] !== null) return fields[n];
  return undefined;
}

/** The due date of an item, from `due` (or the Italian `entro`). */
export const dueOf = (o: Pick<Item, "fields">) => field(o.fields, "due", "entro");

const MONTHS = [
  ["january", "gennaio"], ["february", "febbraio"], ["march", "marzo"], ["april", "aprile"], ["may", "maggio"], ["june", "giugno"],
  ["july", "luglio"], ["august", "agosto"], ["september", "settembre"], ["october", "ottobre"], ["november", "novembre"], ["december", "dicembre"],
];

/**
 * The date in a hand-written due date: "2026-11-26 (proposed)", "26/11/2026" (day first), "January 2027"
 * (end of the month). Null when the text has no date ("before the first HR call").
 */
export function parseDueDate(text: unknown): Date | null {
  if (typeof text !== "string") return null;
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return new Date(Date.UTC(+iso[1]!, +iso[2]! - 1, +iso[3]!));
  const dmy = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(text);
  if (dmy) return new Date(Date.UTC(+dmy[3]!, +dmy[2]! - 1, +dmy[1]!));
  const names = MONTHS.flat().join("|");
  const month = new RegExp(`\\b(${names})\\s+(\\d{4})\\b`, "i").exec(text);
  if (month) {
    const i = MONTHS.findIndex((m) => m.includes(month[1]!.toLowerCase()));
    return new Date(Date.UTC(+month[2]!, i + 1, 0));
  }
  return null;
}
