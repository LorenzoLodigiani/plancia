import type { Item } from "./model.ts";

/**
 * How Plancia reads statuses, roles and due dates, whatever they are called in the schema.
 * Used by the overview summary (here) and by the web app's screens: one implementation.
 * Status words are recognised in English and in Italian, so older schemas keep working; a project adds
 * its own with `status_words` in the schema, and the indexer writes the result on every item (`kind`).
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

/** What a status means, whatever it is called: the screens colour and count by this. */
export const STATUS_KINDS = ["done", "inProgress", "blocked", "open", "todo"] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];

/**
 * The status names a project adds to the built-in ones (`status_words` in the schema):
 * `done: [shipped]`, `in_progress: [review]`, `blocked: [waiting]`, `open: [proposed]`.
 */
export interface StatusWords {
  done?: string[];
  in_progress?: string[];
  blocked?: string[];
  open?: string[];
}

// A status matches a word when it is the word, or starts with it and goes on with something that is not a
// letter or a digit: "superseded by D22", "done: 2026-03-14", "blocked (waiting on D6)". Never the middle of a word.
const NEXT = String.raw`(?![\p{L}\p{N}])`;
const BUILT_IN: [StatusKind, RegExp][] = [
  // The words of the usual tools too (Linear, Jira, GitHub): "Completed" or "Cancelled" mirrored from them is not open work.
  ["done", new RegExp(`^(done|closed|taken|archived|resolved|solved|superseded|replaced|completed?|finished|cancell?ed|won'?t (?:do|fix)|duplicate|accepted|approved|rejected|deprecated|fatt[oa]|chius[oa]|pres[oa]|archiviat[oa]|risolt[oa]|superat[oa]|sostituit[oa])${NEXT}`, "iu")],
  ["blocked", new RegExp(`^(blocked|bloccat[oa])${NEXT}`, "iu")],
  ["inProgress", new RegExp(`^(in[ _-]progress|doing|started|in review|wip|in corso)${NEXT}`, "iu")],
  // "Proposed" is how ADRs say a decision is still to take.
  ["open", new RegExp(`^(open|proposed|apert[oa]|propost[oa])${NEXT}`, "iu")],
];
const startsWithWord = (s: string, word: string) => {
  const w = word.trim().toLowerCase();
  return s === w || (s.startsWith(w) && !/^[\p{L}\p{N}]/u.test(s.slice(w.length)));
};
const WORD_KEYS: [keyof StatusWords, StatusKind][] = [["done", "done"], ["blocked", "blocked"], ["in_progress", "inProgress"], ["open", "open"]];

/**
 * The kind of a status name: the project's words first, then the built-in English and Italian ones. A status
 * that starts with a word and adds to it ("superseded by D22") has that word's kind.
 */
export function statusKind(status: string | null | undefined, words?: StatusWords): StatusKind {
  const s = (status ?? "").trim().toLowerCase();
  if (!s) return "todo";
  if (words) for (const [key, kind] of WORD_KEYS) if (words[key]?.some((w) => startsWithWord(s, w))) return kind;
  for (const [kind, re] of BUILT_IN) if (re.test(s)) return kind;
  return "todo";
}

/** Anything with a status: an item (which carries its `kind` from the index) or just the status name. */
export type WithStatus = string | null | undefined | { status: string | null; kind?: StatusKind | null };

/** The kind of an item: the one the indexer gave it (it knows the schema), otherwise from the name. */
export function kindOf(x: WithStatus): StatusKind {
  if (x && typeof x === "object") return x.kind ?? statusKind(x.status);
  return statusKind(x);
}

export const isClosed = (x: WithStatus) => kindOf(x) === "done";
export const isBlocked = (x: WithStatus) => kindOf(x) === "blocked";
export const isInProgress = (x: WithStatus) => kindOf(x) === "inProgress";
export const isOpen = (x: WithStatus) => kindOf(x) === "open";

/** The four categories statuses are coloured by. */
export type Category = "done" | "inProgress" | "todo" | "blocked";
export const CATEGORIES: Category[] = ["done", "inProgress", "blocked", "todo"];

export function category(x: WithStatus): Category {
  const k = kindOf(x);
  return k === "open" ? "todo" : k;
}

export type Count = Record<Category, number> & { total: number };

export function countStatuses(items: Pick<Item, "status" | "kind">[]): Count {
  const c: Count = { done: 0, inProgress: 0, todo: 0, blocked: 0, total: 0 };
  for (const o of items) {
    c[category(o)]++;
    c.total++;
  }
  return c;
}

/** An item that blocks: blocked, or a blocker not yet closed. */
export const blocks = (o: Pick<Item, "type" | "status" | "kind">, roles?: Record<string, Role>) =>
  isBlocked(o) || (roleOf(o.type, roles) === "blocker" && !isClosed(o));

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
/** A day that exists: 2026-02-30 is a typo, not the 2nd of March. */
function realDate(y: number, m: number, d: number): Date | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
}

export function parseDueDate(text: unknown): Date | null {
  if (typeof text !== "string") return null;
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return realDate(+iso[1]!, +iso[2]!, +iso[3]!);
  const dmy = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(text);
  if (dmy) return realDate(+dmy[3]!, +dmy[2]!, +dmy[1]!);
  const names = MONTHS.flat().join("|");
  const month = new RegExp(`\\b(${names})\\s+(\\d{4})\\b`, "i").exec(text);
  if (month) {
    const i = MONTHS.findIndex((m) => m.includes(month[1]!.toLowerCase()));
    return new Date(Date.UTC(+month[2]!, i + 1, 0));
  }
  return null;
}
