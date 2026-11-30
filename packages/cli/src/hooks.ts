/**
 * The rules of the plugin's hooks (D26), as pure functions: what a session has done, when it should write
 * its log, which command is a push. `main.ts` reads the event and the files and calls these.
 */
import { isClosed, logDate, type Index, type Schema } from "@plancia/core";

/** When the stop hook asks for the log: enough work, and not too soon after the last entry or request. */
export const LOG_RULES = { minFiles: 3, workMinutes: 45, pauseMinutes: 30, keepDays: 14 };

/** What one session of the agent has done, kept in `.git/plancia/sessions/<id>.json`. Times in ms. */
export interface Session {
  start: number;
  /** Items already closed when the session started: what closes later is the session's work. */
  closedAtStart: string[];
  /** Items closed in this session that a log entry already covers. */
  closedLogged: string[];
  /** File → time of the last edit by the agent in this session. */
  edits: Record<string, number>;
  lastLog: number | null;
  lastAsk: number | null;
  /** A later session has already said this one left work without a log. */
  reported: boolean;
}

/** Items done or taken, by key; versions superseded by a newer row do not count. */
export function closedKeys(index: Pick<Index, "items">): Set<string> {
  return new Set(index.items.filter((i) => i.id && !i.key.includes("@") && isClosed(i)).map((i) => i.key));
}

export function newSession(now: number, closed: Set<string>): Session {
  return { start: now, closedAtStart: [...closed].sort(), closedLogged: [], edits: {}, lastLog: null, lastAsk: null, reported: false };
}

/** The log of the schema, or `log/YYYY-MM-DD.md` when the schema does not declare one. */
export function isLog(schema: Pick<Schema, "log">, rel: string): boolean {
  return logDate({ log: schema.log ?? "log/YYYY-MM-DD.md" }, rel) !== null;
}

/** An edit by the agent: a log entry covers what is closed so far; any other file waits for one. */
export function recordEdit(s: Session, rel: string, now: number, log: boolean, closed: Set<string>): Session {
  if (log) return { ...s, lastLog: now, closedLogged: [...closed].filter((k) => !s.closedAtStart.includes(k)).sort() };
  return { ...s, edits: { ...s.edits, [rel]: now } };
}

/** The files edited after the last entry, oldest first, and the IDs closed in the session and not logged. */
export function pending(s: Session, closed: Set<string>): { files: string[]; ids: string[] } {
  const after = s.lastLog ?? 0;
  const files = Object.entries(s.edits)
    .filter(([, t]) => t > after)
    .sort((a, b) => a[1] - b[1])
    .map(([f]) => f);
  const ids = [...closed]
    .filter((k) => !s.closedAtStart.includes(k) && !s.closedLogged.includes(k))
    .map((k) => k.slice(k.indexOf(":") + 1))
    .sort();
  return { files, ids: [...new Set(ids)] };
}

/** Whether the stop hook should ask for the log now. Never twice in a row (`stopHookActive`), never in the pause. */
export function needsLog(s: Session, closed: Set<string>, now: number, stopHookActive: boolean): { files: string[]; ids: string[] } | null {
  if (stopHookActive) return null;
  const minute = 60_000;
  if (now - Math.max(s.lastLog ?? 0, s.lastAsk ?? 0) < LOG_RULES.pauseMinutes * minute) return null;
  const { files, ids } = pending(s, closed);
  if (!files.length) return null;
  const first = Math.min(...files.map((f) => s.edits[f]!));
  if (ids.length || files.length >= LOG_RULES.minFiles || now - first >= LOG_RULES.workMinutes * minute) return { files, ids };
  return null;
}

/** A short list: the first few, then how many more. */
export function listShort(xs: string[], n = 4, more: (k: number) => string = (k) => `+${k}`): string {
  return xs.slice(0, n).join(", ") + (xs.length > n ? ` ${more(xs.length - n)}` : "");
}

/**
 * The folder a `git push` in a shell command runs in, or null when the command does not push. Follows
 * `git -C <dir>` and the last `cd <dir>` before the push. `PLANCIA_PUSH_UNCHECKED=1` in the command skips it.
 */
export function pushFolder(command: string, cwd: string, home?: string): string | null {
  if (!/\bpush\b/.test(command) || command.includes("PLANCIA_PUSH_UNCHECKED=1")) return null;
  const m = /(?:^|[;&|(\s])git((?:\s+-C\s+\S+|\s+-c\s+\S+|\s+--?[\w-]+(?:=\S+)?)*)\s+push\b/.exec(command);
  if (!m) return null;
  const unquote = (s: string) => s.replace(/^(["'])(.*)\1$/, "$2");
  const join = (dir: string) => (dir.startsWith("/") ? dir : dir.startsWith("~/") && home ? `${home}/${dir.slice(2)}` : `${cwd.replace(/\/$/, "")}/${dir}`);
  const c = /-C\s+(\S+)/.exec(m[1] ?? "");
  if (c) return join(unquote(c[1]!));
  const before = command.slice(0, m.index + 1);
  const cds = [...before.matchAll(/(?:^|[;&|(]\s*)cd\s+("[^"]+"|'[^']+'|\S+)/g)];
  return cds.length ? join(unquote(cds[cds.length - 1]![1]!)) : cwd;
}
