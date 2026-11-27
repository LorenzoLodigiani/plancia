/**
 * Conventions on type and status names, in one place. A project's schema can name its types as it likes
 * and declare their role; these are the words the screens recognise.
 */

/** The role of a type (`task`, `decision`, `blocker`) and the statuses: they live in core, the summary uses them too. */
import { kindOf, type StatusKind, type WithStatus } from "@plancia/core/conventions";

export { blocks, field, dueOf, isBlocked, isClosed, isInProgress, isOpen, kindOf, roleOf, type Role, type StatusKind, type WithStatus } from "@plancia/core/conventions";

/** Column order in the kanban, by name. Italian names keep older schemas in order. */
const STATUS_RANK: Record<string, number> = {
  "to do": 0, "da fare": 0,
  "in progress": 1, "in corso": 1,
  blocked: 2, bloccata: 2, bloccato: 2,
  "to approve": 3, "da approvare": 3,
  open: 4, aperta: 4, aperto: 4,
  done: 5, fatta: 5, fatto: 5,
  taken: 6, presa: 6,
  closed: 7, chiusa: 7, chiuso: 7,
};

/** Where a status the list above does not name goes: with the others of its kind. */
const KIND_RANK: Record<StatusKind, number> = { todo: 0, inProgress: 1, blocked: 2, open: 4, done: 5 };

/**
 * Statuses in kanban order. `kinds` says what each name means in this project (from the items):
 * a status of the project's own ("shipped") goes with the done ones; a name nobody knows goes last.
 */
export function sortStatuses(statuses: string[], kinds?: Map<string, WithStatus>): string[] {
  const pos = (s: string) => STATUS_RANK[s.toLowerCase()] ?? (kinds?.has(s) ? KIND_RANK[kindOf(kinds.get(s))] + 0.5 : 99);
  return [...new Set(statuses)].sort((a, b) => pos(a) - pos(b) || a.localeCompare(b));
}
