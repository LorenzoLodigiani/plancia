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
  /** Items already closed when the session started. */
  closedAtStart: string[];
  /** Every item closed at the last look: what closes after it is new. */
  closedSeen?: string[];
  /**
   * Items this session closed: new closings in the files it edited. What a `git pull` or another person
   * closed elsewhere is not the session's work and needs no log entry from it.
   */
  closedHere?: string[];
  /** Items closed in this session that a log entry already covers. */
  closedLogged: string[];
  /** File → time of the last edit by the agent in this session. */
  edits: Record<string, number>;
  lastLog: number | null;
  lastAsk: number | null;
  /** A later session has already said this one left work without a log. */
  reported: boolean;
}

/**
 * Items done or taken, by key, each with the files it belongs to: where it is, and the file it came from
 * when it was moved to an archive. Versions superseded by a newer row do not count.
 */
export function closedKeys(index: Pick<Index, "items">): Map<string, string[]> {
  return new Map(index.items.filter((i) => i.id && !i.key.includes("@") && isClosed(i)).map((i) => [i.key, i.home ? [i.path, i.home] : [i.path]]));
}

export function newSession(now: number, closed: Map<string, string[]>): Session {
  const all = [...closed.keys()].sort();
  return { start: now, closedAtStart: all, closedSeen: all, closedHere: [], closedLogged: [], edits: {}, lastLog: null, lastAsk: null, reported: false };
}

/**
 * Looks at what is closed now: the new closings that live in `files` (the ones the session edited) are the
 * session's; the others (pulled, or closed by someone else) are only noted as seen.
 */
export function observe(s: Session, closed: Map<string, string[]>, files: Iterable<string>): Session {
  const seen = new Set(s.closedSeen ?? s.closedAtStart);
  const mine = new Set(files);
  const here = new Set(s.closedHere ?? []);
  for (const [k, where] of closed) if (!seen.has(k) && where.some((f) => mine.has(f))) here.add(k);
  return { ...s, closedSeen: [...closed.keys()].sort(), closedHere: [...here].sort() };
}

/** How the repo archives its done items (D43): `auto` when some type asks the hook to, `manual` when it only has an archive. */
export function archiving(schema: Pick<Schema, "types">): "auto" | "manual" | null {
  const types = Object.values(schema.types);
  if (types.some((ty) => ty.archive && ty.auto_archive)) return "auto";
  return types.some((ty) => ty.archive) ? "manual" : null;
}

/** The log of the schema, or `log/YYYY-MM-DD.md` when the schema does not declare one. */
export function isLog(schema: Pick<Schema, "log">, rel: string): boolean {
  return logDate({ log: schema.log ?? "log/YYYY-MM-DD.md" }, rel) !== null;
}

/** An edit by the agent: a log entry covers what the session closed so far; any other file waits for one. */
export function recordEdit(s: Session, rel: string, now: number, log: boolean, closed: Map<string, string[]>): Session {
  const seen = observe(s, closed, [...Object.keys(s.edits), rel]);
  if (log) return { ...seen, lastLog: now, closedLogged: [...(seen.closedHere ?? [])] };
  return { ...seen, edits: { ...seen.edits, [rel]: now } };
}

/** The files edited after the last entry, oldest first, and the IDs the session closed and did not log. */
export function pending(s: Session): { files: string[]; ids: string[] } {
  const after = s.lastLog ?? 0;
  const files = Object.entries(s.edits)
    .filter(([, t]) => t > after)
    .sort((a, b) => a[1] - b[1])
    .map(([f]) => f);
  const ids = (s.closedHere ?? [])
    .filter((k) => !s.closedLogged.includes(k))
    .map((k) => k.slice(k.indexOf(":") + 1))
    .sort();
  return { files, ids: [...new Set(ids)] };
}

/**
 * Whether the stop hook should ask for the log now. Never twice in a row (`stopHookActive`), never in the
 * pause. Closings since the last edit count when they are in the files the session edited.
 */
export function needsLog(s: Session, closed: Map<string, string[]>, now: number, stopHookActive: boolean): { files: string[]; ids: string[] } | null {
  if (stopHookActive) return null;
  const minute = 60_000;
  if (now - Math.max(s.lastLog ?? 0, s.lastAsk ?? 0) < LOG_RULES.pauseMinutes * minute) return null;
  const { files, ids } = pending(observe(s, closed, Object.keys(s.edits)));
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
  // Text in quotes is not a command: `git commit -m "notes; git push later"` pushes nothing. The quotes stay,
  // their content is masked with as many characters, so positions in the masked text are those of the command.
  const masked = command.replace(/"[^"]*"|'[^']*'/g, (q) => q[0] + "x".repeat(q.length - 2) + q[q.length - 1]);
  const m = /(?:^|[;&|(\s])git((?:\s+-C\s+\S+|\s+-c\s+\S+|\s+--?[\w-]+(?:=\S+)?)*)\s+push\b/.exec(masked);
  if (!m) return null;
  const unquote = (s: string) => s.replace(/^(["'])(.*)\1$/, "$2");
  const join = (dir: string) => (dir.startsWith("/") ? dir : dir.startsWith("~/") && home ? `${home}/${dir.slice(2)}` : `${cwd.replace(/\/$/, "")}/${dir}`);
  const options = command.slice(m.index, m.index + m[0].length);
  const c = /-C\s+("[^"]+"|'[^']+'|\S+)/.exec(options);
  if (c) return join(unquote(c[1]!));
  const cds = [...masked.slice(0, m.index + 1).matchAll(/(?:^|[;&|(]\s*)cd\s+("[^"]+"|'[^']+'|[^\s;&|()]+)/g)];
  const last = cds[cds.length - 1];
  if (!last) return cwd;
  const at = last.index! + last[0].length - last[1]!.length;
  return join(unquote(command.slice(at, at + last[1]!.length)));
}
