/**
 * `plancia`: the indexer's answers on the local files, for the agent. No database, no network except
 * `publish`, `overview` and `today` once the account says so; the changes not yet committed are included:
 * it reads the working folder.
 *
 *   plancia today [--owner <text>] [--days 7] [--all]   what is due, blocked, to decide, files under way; notes left for you
 *   plancia show <ID | path>                       an item or a document, with who cites it
 *   plancia radius <ID | path>                     everything that cites it, with file and line
 *   plancia find [<type>] [--where "field~text"] [--fields a,b] [--open]
 *   plancia check [--file <path>] [--all]          what the indexer finds to fix; exit 1 when there are problems
 *   plancia map                                    the repo with the cost of every part
 *   plancia impact <path>                          what an edit to the file touches elsewhere
 *   plancia archive [--write] [--json]             done items to move to their type's archive; --write moves them
 *   plancia ids [<type>] [--prefix <text>] [--write] [--json]   IDs for the items that have none
 *   plancia rollup [--write]                       the rollups of the repo (where each file of a type stands), rewritten
 *   plancia log [--since HH:MM] [--write]          the skeleton of today's log entry, from git
 *   plancia handoff [--to <name>] [--write]        a handoff for the next session, its facts checked; search <session> <words>
 *   plancia init [--write] [--force] [--json]      propose .plancia/schema.yaml for the files already there
 *   plancia changelog [--since YYYY-MM-DD] [--json | --md]   tasks closed and decisions taken, by date
 *   plancia mirror [<tool> [--write] [--scope <text>] [--json]] < records.json   a tool outside the repo as Markdown
 *   plancia source [add <file>... | text <ID | file> | check [<ID>...] | index]   the mechanical work of sources
 *   plancia read                                   the index as JSON: schema, files per type, items, diagnostics (for tools)
 *   plancia publish [--ref <rev>] [--url <address>] [--dry-run]   a commit's index sent to Plancia, for repos not on GitHub
 *   plancia overview [--days 7] [--json]           every project of your account on a Plancia instance (personal token)
 *   plancia account [--url <address>] [--today | --no-today] < token   where that account is saved, and whether today shows it
 *   plancia hook <event> [--agent claude|codex|cursor]   the hooks of the plugin, for Claude Code, Codex or Cursor
 *   plancia hooks <codex | cursor> [--write]       the hooks file of Codex or Cursor for this repo
 *
 * Options for every command: --root <folder> (default: the git repo you are in), --schema <file>.
 * Language of the answers: PLANCIA_LANG=en|it, otherwise the language of the system, otherwise English.
 */
import { execFileSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { planIds, planRollups, closedBetween, logSkeleton, type ClosedItem, addClosing, CLOSING_ROOT, closingPath, isClosingPath, newlyDone, parseClosings, planClosings, type ClosingEntry, type Source, cardOriginals, cardPath, cards, cardSkeleton, checkQuotes, duplicatesOf, indexTable, nextSourceId, quotesIn, readByType, sourceType, type Item, type QuoteCheck, citedMirrorFiles, diagnosticText, isMirrorPath, isMirrorTool, MIRROR_ROOT, parseMirrorInput, planMirror, staleMirrors, buildIndex, proposeSchema, INIT_EXCLUDE, changelog, changelogMarkdown, changelogPaths, closings, dueOf, itemChanges, itemPaths, type ItemChange, INDEX_FORMAT, isClosed, isLang, logPath, parseSchema, pickLang, planArchive, pruner, SchemaError, type Index, type Lang, type Schema } from "@plancia/core";
import { fileHistory, recentChanges, recentCommits } from "@plancia/core/git";
import { applyInside, insideRoot, localSource, UnsafePathError, writeInside } from "@plancia/core/local";
import { fileSha256, hasPdftotext, originalText, splitPages, type OriginalText } from "@plancia/core/originals";
import { cacheKey, readCached, writeCached } from "./cache.ts";
import { archiving, closedKeys, isLog, listShort, LOG_RULES, needsLog, newSession, pending, pushFolder, recordEdit, type Session } from "./hooks.ts";
import { allowOutput, blockOutput, contextOutput, hookFile, isAgent, mergeHookFile, readEvent, stopOutput, type Agent, type HookEvent } from "./agents.ts";
import { accountFile, fetchOverview, readAccount, repoOfRemote, writeAccount } from "./account.ts";
import { idsText, archiveText, changelogText, check, cut, transition, find, impact, impactText, map, overview, radius, readJson, resolveRef, show, today } from "./commands.ts";
import { clockOf, findTranscripts, handoffPath, handoffSkeleton, INBOX, isHandoff, searchEntries, sessionCommits, shortId, transcriptEntries, transcriptStart } from "./handoff.ts";
import { publish } from "./publish.ts";
import { TEXT } from "./text.ts";
import { VERSION } from "./version.ts";


/**
 * The language: PLANCIA_LANG, then the locale of the environment, then (on macOS, where terminals often
 * run with LANG=C) the language of the system settings. The same rule for the commands and for the hook.
 */
function systemLang(): Lang {
  const env = process.env;
  if (isLang(env.PLANCIA_LANG)) return env.PLANCIA_LANG;
  const locale = [env.LC_ALL, env.LC_MESSAGES, env.LANG].find((v) => v && !/^(C|POSIX)([._@]|$)/i.test(v));
  if (locale) return pickLang(locale);
  if (process.platform === "darwin") {
    try {
      return pickLang(execFileSync("defaults", ["read", "-g", "AppleLocale"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 1000 }).trim());
    } catch {
      /* no setting: the default */
    }
  }
  return pickLang();
}
const lang = systemLang();
const t = TEXT[lang];

// Through `npm run plancia --` the script runs inside packages/cli: paths resolve against where you called it from.
const BASE = process.env.INIT_CWD ?? process.cwd();
const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const flag = (name: string): boolean => {
  const i = args.indexOf(name);
  if (i === -1) return false;
  args.splice(i, 1);
  return true;
};

const git = (cwd: string, ...a: string[]): string | null => {
  try {
    return execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
};

function rootOf(start: string): string {
  return git(start, "rev-parse", "--show-toplevel")?.trim() || start;
}

/**
 * Whether this checkout is a parallel worktree: a linked git worktree, whose git folder is not the
 * repo's common one. There an agent closes items in `.plancia/closing/<branch>.md`, not in their files.
 * PLANCIA_PARALLEL=1 or 0 decides instead.
 */
function parallelWorktree(root: string): boolean {
  const forced = process.env.PLANCIA_PARALLEL;
  if (forced === "1" || forced === "0") return forced === "1";
  const own = git(root, "rev-parse", "--absolute-git-dir")?.trim();
  const common = git(root, "rev-parse", "--git-common-dir")?.trim();
  if (!own || !common) return false;
  return path.resolve(own) !== path.resolve(root, common);
}

/** The closing files of the repo, read from disk: the schema may leave `.plancia/` out of the index. */
function closingsOf(root: string): ClosingEntry[] {
  const dir = path.join(root, CLOSING_ROOT);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((f) => `${CLOSING_ROOT}/${f}`)
    .filter(isClosingPath)
    .sort()
    .flatMap((p) => parseClosings(p, readFileSync(path.join(root, p), "utf8")));
}

/** A source of the repo's files that also lists the closing files, wherever the schema's exclude puts them. */
function withClosings(root: string, schema: Schema): Source {
  const base = localSource(root, pruner(schema));
  const extra = closingsOf(root).map((c) => c.path);
  return { list: async () => [...new Set([...(await base.list()), ...extra])], read: (p) => (isClosingPath(p) ? readFile(path.join(root, p), "utf8") : base.read(p)) };
}

interface Loaded {
  root: string;
  schema: Schema;
  index: Index;
}

async function load(root: string, schemaFile?: string): Promise<Loaded | null> {
  const file = schemaFile ?? path.join(root, ".plancia/schema.yaml");
  if (!existsSync(file)) return null;
  const schemaText = await readFile(file, "utf8");
  const schema = parseSchema(schemaText);
  // The closing files count even where the schema leaves `.plancia/` out: they make items done.
  const source = withClosings(root, schema);
  const files = await source.list();
  // The hooks call the command several times after one edit: the same state is built once (cache.ts).
  const gitDir = process.env.PLANCIA_NO_CACHE ? null : git(root, "rev-parse", "--absolute-git-dir")?.trim();
  const store = gitDir ? path.join(gitDir, "plancia", "index-cache") : null;
  const key = store ? cacheKey({ root, files, schemaText, build: buildStamp(), day: new Date().toISOString().slice(0, 10) }) : "";
  const cached = store ? readCached(store, key) : null;
  if (cached) return { root, schema, index: cached };
  const index = await buildIndex({ list: async () => files, read: source.read }, schema);
  if (store) writeCached(store, key, index);
  return { root, schema, index };
}

/** What identifies this build of the command, so a new version never reads an index the old one built. */
function buildStamp(): string {
  try {
    const s = statSync(process.argv[1] ?? "");
    return `${INDEX_FORMAT}:${s.size}:${s.mtimeMs}`;
  } catch {
    return `${INDEX_FORMAT}:unknown`;
  }
}

/** The notes left for the agent: every Markdown file in `.plancia/inbox/`, with its first line of text and whether it is a handoff. */
function inbox(root: string): { path: string; text: string; handoff: boolean }[] {
  const dir = path.join(root, INBOX);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md")
    .sort()
    .map((f) => {
      const all = readFileSync(path.join(dir, f), "utf8");
      const body = all.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
      const first = body.split("\n").map((l) => l.replace(/^#+\s*/, "").trim()).find(Boolean) ?? "";
      return { path: `${INBOX}/${f}`, text: first, handoff: isHandoff(all) };
    });
}

/**
 * The items other people changed in the last `days`, newest first: the commits of the branch and of
 * its upstream not pulled yet, read with the schema. Without a git user name there is no "other".
 */
function othersChanges(root: string, schema: Schema, days: number): ItemChange[] {
  const me = git(root, "config", "user.name")?.trim().toLowerCase();
  if (!me) return [];
  return itemChanges(schema, recentChanges(root, itemPaths(schema), { days })).filter((c) => c.author.trim().toLowerCase() !== me);
}

/** `impact` says each thing once per file and state: an edit in three steps does not repeat it three times. */
function onlyNew(root: string, file: string, i: ReturnType<typeof impact>): ReturnType<typeof impact> {
  const dir = git(root, "rev-parse", "--absolute-git-dir")?.trim();
  if (!dir) return i;
  const store = path.join(dir, "plancia", "impact-seen.json");
  let seen: Record<string, number> = {};
  try {
    seen = JSON.parse(readFileSync(store, "utf8")) as Record<string, number>;
  } catch {
    /* first time */
  }
  const now = Date.now();
  // What was said more than a day ago can be said again: by then it is a different piece of work.
  for (const [k, t] of Object.entries(seen)) if (now - t > 86_400_000) delete seen[k];
  const fresh = <T>(list: T[], key: (x: T) => string) =>
    list.filter((x) => {
      const k = `${file}|${key(x)}`;
      if (seen[k]) return false;
      seen[k] = now;
      return true;
    });
  const out = {
    changes: fresh(i.changes, (c) => `change|${c.type}:${c.id}|${c.removed ? "removed" : c.after}`),
    unresolved: fresh(i.unresolved, (u) => `unresolved|${u.id}`),
    problems: fresh(i.problems, (d) => `problem|${d.code}|${d.message}`),
    others: fresh(i.others, (o) => `others|${o.item}|${o.cited}|${o.change.sha}`),
  };
  try {
    mkdirSync(path.dirname(store), { recursive: true });
    writeFileSync(store, JSON.stringify(seen));
  } catch {
    /* a read-only folder: it will repeat itself, nothing worse */
  }
  return out;
}

async function impactOf(root: string, file: string, schemaFile: string | undefined, once: boolean): Promise<string> {
  const loaded = await load(root, schemaFile);
  if (!loaded) return "";
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join("/");
  if (rel.startsWith("..") || !loaded.index.documents.some((d) => d.path === rel)) return "";
  const before = git(root, "show", `HEAD:${rel}`);
  const result = impact(loaded.index, loaded.schema, rel, before, othersChanges(root, loaded.schema, 7));
  return impactText(rel, once ? onlyNew(root, rel, result) : result, 8, lang);
}

// ---------------------------------------------------------------- hooks of the plugin

/** The repo a hook works on: the agent's project folder, otherwise the event's folder. */
function hookRoot(event: HookEvent): string | null {
  for (const d of [process.env.CLAUDE_PROJECT_DIR, process.env.CURSOR_PROJECT_DIR, event.cwd, process.cwd()]) {
    if (!d || !existsSync(d)) continue;
    const r = git(d, "rev-parse", "--show-toplevel")?.trim();
    if (r) return r;
  }
  return null;
}

function sessionsDir(root: string): string | null {
  const dir = git(root, "rev-parse", "--absolute-git-dir")?.trim();
  return dir ? path.join(dir, "plancia", "sessions") : null;
}
const sessionFile = (dir: string, id: string | undefined) => path.join(dir, `${(id || "no-id").replace(/[^A-Za-z0-9_-]/g, "_")}.json`);
function readSession(file: string): Session | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Session;
  } catch {
    return null;
  }
}
function writeSession(file: string, s: Session): void {
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(s));
  } catch {
    /* a read-only git folder: no log reminders, nothing worse */
  }
}
const clock = (ms: number) => new Date(ms).toTimeString().slice(0, 5);
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** SessionStart: the method in four lines, then only what asks for an action (at most 8 lines). */
async function hookSessionStart(event: HookEvent, agent: Agent): Promise<number> {
  const root = hookRoot(event);
  if (!root) return 0;
  const loaded = await load(root);
  if (!loaded) return 0;
  const { index, schema } = loaded;
  const h = t.hook;
  const lines: string[] = [];
  const now = Date.now();
  const today = localDay();

  const branch = git(root, "branch", "--show-current")?.trim();
  if (branch) {
    const counts = git(root, "rev-list", "--left-right", "--count", `${branch}...origin/${branch}`)?.trim().split(/\s+/).map(Number);
    if (counts && counts.length === 2) {
      if (counts[1]! > 0) lines.push(h.behind(branch, counts[1]!));
      if (counts[0]! > 0) lines.push(h.ahead(branch, counts[0]!));
    }
  }
  const dirty = (git(root, "status", "--porcelain") ?? "").split("\n").filter(Boolean).length;
  if (dirty) lines.push(h.uncommitted(dirty));
  const days = (git(root, "log", "--since=30 days ago", "--format=%cd", "--date=format:%Y-%m-%d") ?? "").split("\n").filter((d) => d && d < today).sort();
  const lastDay = days[days.length - 1];
  // A repo whose schema declares no log is never asked for one.
  if (lastDay && schema.log) {
    const logFile = logPath(schema, lastDay);
    if (logFile && !existsSync(path.join(root, logFile))) lines.push(h.missingLog(lastDay, logFile, agent === "claude"));
  }
  const overdue = index.items
    .map((i) => ({ i, due: String(dueOf(i) ?? "") }))
    .filter(({ i, due }) => due && /^\d{4}-\d{2}-\d{2}$/.test(due) && due < today && !isClosed(i) && !i.key.includes("@"))
    .map(({ i, due }) => `${i.id ?? i.title} (${due})`);
  if (overdue.length) lines.push(h.overdue(listShort(overdue, 4, h.more)));
  const parallel = parallelWorktree(root);
  if (parallel) lines.push(h.parallel(branch || path.basename(root)));
  // Items, not files: the diagnostic is one per file and carries how many items it has.
  const outside = index.diagnostics.filter((d) => d.code === "done-outside-archive").reduce((n, d) => n + Number(d.params?.count ?? 1), 0);
  if (outside && !parallel) lines.push(h.outsideArchive(outside));
  const waiting = parallel ? [] : closingsOf(root);
  if (waiting.length) lines.push(h.closingsWait(waiting.length, listShort(waiting.map((c) => c.id), 6, h.more)));
  // A handoff comes first: the session was opened to continue it.
  const notes = inbox(root);
  const handoffs = notes.filter((n) => n.handoff).map((n) => n.path);
  if (handoffs.length) lines.unshift(h.handoff(handoffs.join(", ")));
  if (notes.length > handoffs.length) lines.push(h.inbox(notes.length - handoffs.length));
  const old = staleMirrors(mirrorMetas(root), today);
  if (old.length) lines.push(h.staleMirrors(listShort(old.map((m) => `${m.tool} (${m.refreshed})`), 4, h.more), agent === "claude"));
  // What others changed since yesterday, so the session starts on the same state as theirs.
  const since = Date.now() - 2 * 86_400_000;
  const seen = new Set<string>();
  const others = othersChanges(root, schema, 2)
    .filter((c) => new Date(c.date).getTime() >= since && !seen.has(`${c.type}:${c.id}`) && seen.add(`${c.type}:${c.id}`))
    .map((c) => `${c.id} (${transition(c, t)}, ${c.author}${c.pulled ? "" : `, ${t.notPulled}`})`);
  if (others.length) lines.push(h.othersChanged(listShort(others, 4, h.more)));

  // Work a previous session left without a log; then this session's snapshot.
  const dir = sessionsDir(root);
  if (dir) {
    const closed = closedKeys(index);
    const mine = sessionFile(dir, event.session_id);
    if (existsSync(dir)) {
      for (const f of readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => path.join(dir, f))) {
        if (f === mine) continue;
        const s = readSession(f);
        if (!s) continue;
        const last = Math.max(s.start, ...Object.values(s.edits));
        if (now - last > LOG_RULES.keepDays * 86_400_000) {
          writeSession(f, { ...s, reported: true });
          continue;
        }
        if (s.reported || !schema.log) continue;
        // What that session closed in its own files, as it recorded it: not what was pulled since.
        const p = pending(s);
        if (p.files.length || p.ids.length) {
          const what = [...(p.ids.length ? [h.closedIds(p.ids.join(", "))] : []), ...(p.files.length ? [h.files(p.files.length, listShort(p.files, 3, h.more))] : [])];
          const when = new Date(last);
          lines.push(h.unlogged(`${localDay(when)} ${clock(last)}`, what.join("; "), agent === "claude"));
        }
        writeSession(f, { ...s, reported: true });
      }
    }
    if (!existsSync(mine)) writeSession(mine, newSession(now, closed));
  }

  // The agents without the plugin call the hooks through npx: tell them how to run the command too.
  // Under npx the package's own `plancia` is on PATH for the hook only: that counts as not installed.
  const viaNpx =
    agent !== "claude" &&
    ((process.argv[1] ?? "").includes(`${path.sep}_npx${path.sep}`) || execFileSync("sh", ["-c", "command -v plancia || true"], { encoding: "utf8" }).trim() === "");
  console.log(contextOutput(agent, "SessionStart", [h.rules(archiving(schema)), ...(viaNpx ? [h.viaNpx] : []), ...(lines.length ? ["", h.brief, ...lines.slice(0, 8).map((l) => `- ${l}`)] : [])].join("\n")));
  return 0;
}

/** After an edit: for every file it touched (a Codex patch can touch several), what `editedFile` says. */
async function hookPostEdit(event: HookEvent, agent: Agent): Promise<number> {
  const parts: string[] = [];
  for (const file of event.files) parts.push(...(await editedFile(event, file)));
  if (parts.length) console.log(contextOutput(agent, "PostToolUse", `${t.afterEdit}\n${parts.join("\n\n")}`));
  return 0;
}

/** One edited file: done items to their archive, the edit counted for the log, then the radius. */
async function editedFile(event: HookEvent, file: string): Promise<string[]> {
  const abs = path.resolve(event.cwd ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd(), file);
  if (!existsSync(abs)) return [];
  const root = rootOf(path.dirname(abs));
  const rel = path.relative(root, abs).split(path.sep).join("/");
  if (rel.startsWith("..") || rel.startsWith(".git/")) return [];
  let loaded = await load(root);
  if (!loaded) return [];
  const parts: string[] = [];
  // A mirror is written by `plancia mirror` only: an edit by hand is lost at the next refresh.
  if (isMirrorPath(rel) && rel.endsWith(".md")) parts.push(t.hook.mirrorEdited(rel.split("/")[2] ?? "the tool"));

  const parallel = parallelWorktree(root);
  if (parallel) {
    const closed = newlyDone(loaded.schema, rel, git(root, "show", `HEAD:${rel}`), readFileSync(abs, "utf8"));
    if (closed.length) parts.push(t.hook.parallelClosed(closed.join(", "), rel));
  }
  // Only the types that ask for it move by themselves; for the others the edit is only told what could move.
  const auto = Object.entries(loaded.schema.types).filter(([, ty]) => ty.archive && ty.auto_archive).map(([name]) => name);
  if (!parallel) {
    const waiting = loaded.index.diagnostics.find((d) => d.code === "done-outside-archive" && d.level === "info" && d.path === rel);
    if (waiting) parts.push(t.hook.canArchive(Number(waiting.params?.count ?? 1), rel));
  }
  if (!parallel && auto.length) {
    const plan = await planArchive(localSource(root, pruner(loaded.schema)), loaded.schema, { title: t.archiveTitle, types: auto });
    if (plan.moves.length) {
      try {
        applyInside(root, plan.edits);
        parts.push(archiveText(plan, loaded.schema, true, lang));
        loaded = (await load(root)) ?? loaded;
      } catch (e) {
        if (!(e instanceof UnsafePathError)) throw e;
        parts.push(t.unsafeWrite(e.path));
      }
    }
  }

  // The rollups say where each file stands: rewritten after the edit, so nobody writes those rows.
  if (!parallel) {
    try {
      const written = await refreshRollups(root);
      if (written.length) {
        parts.push(t.rollup.written(written.join(", ")));
        loaded = (await load(root)) ?? loaded;
      }
    } catch (e) {
      if (!(e instanceof UnsafePathError)) throw e;
      parts.push(t.unsafeWrite(e.path));
    }
  }

  const dir = sessionsDir(root);
  if (dir) {
    const f = sessionFile(dir, event.session_id);
    const closed = closedKeys(loaded.index);
    // Plugin installed in the middle of a session: the snapshot starts here.
    const s = readSession(f) ?? newSession(Date.now(), closed);
    writeSession(f, recordEdit(s, rel, Date.now(), isLog(loaded.schema, rel), closed));
  }

  if (loaded.index.documents.some((d) => d.path === rel)) {
    const result = impact(loaded.index, loaded.schema, rel, git(root, "show", `HEAD:${rel}`), othersChanges(root, loaded.schema, 7));
    // In a parallel worktree nothing is archived here: the note would ask for what the hook just advised against.
    if (parallel) result.problems = result.problems.filter((d) => d.code !== "done-outside-archive");
    const text = impactText(rel, onlyNew(root, rel, result), 8, lang);
    if (text) parts.push(text);
  }
  return parts;
}

/** Before a shell command: a `git push` from a repo whose check finds problems is stopped, in each agent's way. */
async function hookPrePush(event: HookEvent, agent: Agent): Promise<number> {
  const allow = () => {
    const out = allowOutput(agent);
    if (out) console.log(out);
    return 0;
  };
  const folder = pushFolder(event.command ?? "", event.cwd ?? process.cwd(), process.env.HOME);
  if (!folder || !existsSync(folder)) return allow();
  const loaded = await load(rootOf(folder));
  if (!loaded) return allow();
  const r = check(loaded.index, { lang });
  if (r.problems === 0) return allow();
  const out = blockOutput(agent, [t.hook.pushStopped, ...r.text.split("\n").slice(0, 10), t.hook.pushFix].join("\n"));
  if (out.stdout) console.log(out.stdout);
  if (out.stderr) console.error(out.stderr);
  return out.code;
}

/** Stop: when there is real work without a log entry, the answer does not end until the agent writes it. */
async function hookStop(event: HookEvent, agent: Agent): Promise<number> {
  const letEnd = () => {
    const out = stopOutput(agent, null);
    if (out) console.log(out);
    return 0;
  };
  const root = hookRoot(event);
  if (!root) return letEnd();
  const dir = sessionsDir(root);
  if (!dir) return letEnd();
  const f = sessionFile(dir, event.session_id);
  const s = readSession(f);
  if (!s || !Object.keys(s.edits).length) return letEnd();
  const loaded = await load(root);
  if (!loaded?.schema.log) return letEnd();
  const now = Date.now();
  const due = needsLog(s, closedKeys(loaded.index), now, Boolean(event.stop_hook_active));
  if (!due) return letEnd();
  writeSession(f, { ...s, lastAsk: now });
  const h = t.hook;
  const what = [...(due.ids.length ? [h.closedIds(due.ids.join(", "))] : []), h.editedFiles(listShort(due.files, 4, h.more))].join("; ");
  console.log(stopOutput(agent, h.askLog(what, s.lastLog ? clock(s.lastLog) : null, agent === "claude")));
  return 0;
}

/** Every command, so a mistyped one is said as such, also where there is no schema. */
const COMMANDS = ["hook", "hooks", "init", "mirror", "source", "impact", "today", "show", "radius", "find", "check", "map", "read", "archive", "close", "closing", "changelog", "ids", "rollup", "log", "handoff", "publish", "overview", "account"];

async function main(): Promise<number> {
  const command = args.shift();
  const schemaOption = option("--schema");
  const schemaFile = schemaOption ? path.resolve(BASE, schemaOption) : undefined;
  const rootOption = option("--root");

  if (command === "--version" || command === "-v") {
    console.log(VERSION);
    return 0;
  }
  // `plancia today --help` asks for help, it does not run today.
  if (!command || command === "help" || command === "--help" || command === "-h" || args.includes("--help") || args.includes("-h")) {
    console.log(t.help);
    return 0;
  }
  if (!COMMANDS.includes(command)) {
    console.error(`${t.unknownCommand(command)}\n\n${t.help}`);
    return 2;
  }

  // As an agent's hook (Claude Code by default, `--agent codex|cursor`): the event on stdin, the answer in
  // the agent's format. Never an error: outside a repo with a schema, or for a file the schema does not
  // index, it says nothing (or what the agent needs to go on).
  if (command === "hook") {
    const agentOption = option("--agent") ?? "claude";
    const agent: Agent = isAgent(agentOption) ? agentOption : "claude";
    const which = args[0] ?? "post-edit";
    let event: HookEvent;
    try {
      event = readEvent(agent, JSON.parse(readFileSync(0, "utf8") || "{}") as Record<string, unknown>);
    } catch {
      return which === "pre-push" ? hookPrePush({ files: [] }, agent).then(() => 0) : 0;
    }
    try {
      if (which === "session-start") return await hookSessionStart(event, agent);
      if (which === "post-edit") return await hookPostEdit(event, agent);
      if (which === "pre-push") return await hookPrePush(event, agent);
      if (which === "stop") return await hookStop(event, agent);
    } catch {
      /* a hook that breaks the session is worse than a hook that says nothing */
      if (which === "pre-push" && allowOutput(agent)) console.log(allowOutput(agent));
      if (which === "stop" && stopOutput(agent, null)) console.log(stopOutput(agent, null));
    }
    return 0;
  }

  // The hooks file of Codex or Cursor for this repo: printed, or written with --write (merged into an existing one).
  if (command === "hooks") {
    const which = args[0];
    if (which !== "codex" && which !== "cursor") return usage("plancia hooks <codex | cursor> [--write]");
    const root = rootOption ? path.resolve(BASE, rootOption) : rootOf(BASE);
    const file = hookFile(which);
    const target = path.join(root, file.path);
    const existing = existsSync(target) ? readFileSync(target, "utf8") : null;
    const text = mergeHookFile(file, existing);
    if (!flag("--write")) {
      console.log(text ?? existing ?? "");
      console.log(t.hooksPrint(file.path, which));
      return 0;
    }
    if (text === null) {
      console.log(t.hooksSame(file.path));
      return 0;
    }
    writeInside(root, file.path, text);
    console.log(t.hooksWritten(file.path, which));
    return 0;
  }

  // The account's overview needs no repo: it reads the instance.
  if (command === "overview") return overviewCommand();
  if (command === "account") return accountCommand();

  const root = rootOption ? path.resolve(BASE, rootOption) : rootOf(BASE);
  if (command === "init") return init(root, flag("--write"), flag("--force"), flag("--json"));
  if (command === "mirror") {
    // Options first: the tool is the word left, not the value of `--scope` (`mirror --scope web linear`).
    const opts = { write: flag("--write"), json: flag("--json"), scope: option("--scope"), date: option("--date") };
    return mirror(root, schemaFile, args.find((a) => !a.startsWith("--")), opts);
  }
  if (command === "source") return source(root, schemaFile);
  // Searching a conversation needs no schema: only the transcript.
  if (command === "handoff" && args[0] === "search") return handoffSearch();
  if (command === "publish") return publishCommand(root, schemaFile);
  if (command === "impact") {
    const file = args[0];
    if (!file) return usage("plancia impact <path>");
    const text = await impactOf(root, path.resolve(BASE, file), schemaFile, flag("--once"));
    console.log(text || t.nothingForFile);
    return 0;
  }

  const loaded = await load(root, schemaFile);
  if (!loaded) {
    console.error(t.noSchema(root));
    return 2;
  }
  const { index } = loaded;

  switch (command) {
    case "today": {
      const days = Number(option("--days") ?? 7);
      console.log(today(index, { days: Number.isFinite(days) ? days : 7, schema: loaded.schema, all: flag("--all"), owner: option("--owner"), commits: recentCommits(root, { days: 3, max: 50 }), inbox: inbox(root), changes: othersChanges(root, loaded.schema, 2), mirrors: staleMirrors(mirrorMetas(root), localDay()), lang }));
      const others = await otherProjects(root);
      if (others) console.log(`\n${others}`);
      return 0;
    }
    case "show": {
      if (!args[0]) return usage("plancia show <ID | path>");
      const cache = new Map<string, string[]>();
      const lines = (p: string) => {
        if (!cache.has(p)) {
          try {
            cache.set(p, readFileSync(path.join(root, p), "utf8").split(/\r?\n/));
          } catch {
            return undefined;
          }
        }
        return cache.get(p);
      };
      console.log(show(index, args[0], lines, lang));
      // Nothing by that ID or path: exit 1, so a script can tell.
      return resolveRef(index, args[0]) ? 0 : 1;
    }
    case "radius":
      if (!args[0]) return usage("plancia radius <ID | path>");
      console.log(radius(index, args[0], 30, lang));
      return 0;
    case "find": {
      const where = option("--where");
      const fields = option("--fields")?.split(",").map((f) => f.trim()).filter(Boolean);
      console.log(find(index, args.find((a) => !a.startsWith("--")), { where, fields, open: flag("--open"), lang }));
      return 0;
    }
    case "check": {
      const file = option("--file");
      const r = check(index, { file, all: flag("--all"), lang });
      console.log(r.text);
      return r.problems > 0 ? 1 : 0;
    }
    case "map":
      console.log(map(index, 12, lang));
      return 0;
    case "read":
      console.log(readJson(index, loaded.schema, lang));
      return 0;
    case "archive": {
      const write = flag("--write");
      if (write && parallelWorktree(root)) {
        console.error(t.close.notHere);
        return 1;
      }
      const json = flag("--json");
      const plan = await planArchive(localSource(root, pruner(loaded.schema)), loaded.schema, { title: t.archiveTitle });
      if (write) {
        applyInside(root, plan.edits);
        if (plan.edits.length) await refreshRollups(root, schemaFile);
      }
      const files = plan.edits.map((e) => e.path);
      console.log(json ? JSON.stringify({ written: write, moves: plan.moves, emptied: plan.emptied, files }) : archiveText(plan, loaded.schema, write, lang));
      return 0;
    }
    case "close": {
      // The note first: `close --note "text" 1.5` must not take the text for the ID.
      const note = option("--note") ?? null;
      const id = args.find((a) => !a.startsWith("--"));
      if (!id) return usage(t.close.usage);
      const found = index.items.filter((o) => o.id === id && !o.key.includes("@"));
      const open = found.filter((o) => !isClosed(o));
      if (found.length === 0) {
        console.error(t.close.unknown(id));
        return 1;
      }
      if (open.length === 0) {
        console.log(t.close.already(id));
        return 0;
      }
      if (open.length > 1) {
        console.error(t.close.ambiguous(id, open.map((o) => `${o.path}:${o.line}`).join(", ")));
        return 1;
      }
      if (parallelWorktree(root)) {
        const branch = git(root, "branch", "--show-current")?.trim() || path.basename(root);
        const file = closingPath(branch);
        const target = path.join(root, file);
        writeInside(root, file, addClosing(existsSync(target) ? readFileSync(target, "utf8") : null, branch, id, note));
        console.log(t.close.parallel(id, file));
        return 0;
      }
      const plan = await planClosings(withClosings(root, loaded.schema), loaded.schema, [{ id, note, path: "", line: 0 }], { title: t.archiveTitle });
      const left = plan.left[0];
      if (left) {
        console.error(left.problem === "by-hand" ? t.close.byHand(id, left.where ?? "") : left.problem === "ambiguous" ? t.close.ambiguous(id, left.where ?? "") : t.close.unknown(id));
        return 1;
      }
      applyInside(root, plan.edits);
      await refreshRollups(root, schemaFile);
      console.log([t.close.closed(id, plan.applied[0]!.file), ...(plan.moves.length ? [archiveText(plan, loaded.schema, true, lang)] : [])].join("\n"));
      return 0;
    }
    case "closing": {
      const write = flag("--write");
      const json = flag("--json");
      const entries = closingsOf(root);
      if (!write) {
        const titles = new Map(index.items.filter((o) => o.id).map((o) => [o.id!, o.title]));
        if (json) console.log(JSON.stringify({ closings: entries.map((c) => ({ ...c, title: titles.get(c.id) ?? null })) }));
        else if (!entries.length) console.log(t.close.none);
        else console.log([t.close.head(entries.length, new Set(entries.map((c) => c.path)).size), ...entries.map((c) => t.close.entry(c.id, cut(titles.get(c.id) ?? "?", 60), c.note)), t.close.writeHint].join("\n"));
        return 0;
      }
      if (parallelWorktree(root)) {
        console.error(t.close.notHere);
        return 1;
      }
      const plan = await planClosings(withClosings(root, loaded.schema), loaded.schema, entries, { title: t.archiveTitle });
      applyInside(root, plan.edits, plan.removed);
      if (plan.edits.length) await refreshRollups(root, schemaFile);
      if (json) {
        console.log(JSON.stringify({ applied: plan.applied, left: plan.left, moves: plan.moves, emptied: plan.emptied, files: plan.edits.map((e) => e.path), removed: plan.removed }));
        return 0;
      }
      if (!entries.length) {
        console.log(t.close.none);
        return 0;
      }
      const out = [t.close.applied(plan.applied.length), ...plan.applied.map((a) => t.close.entry(a.id, cut(a.title, 60), a.note))];
      if (plan.left.length) out.push(t.close.left(plan.left.length), ...plan.left.map((l) => `  ${l.id.padEnd(6)} ${t.close.problem[l.problem]}${l.where ? ` (${l.where})` : ""}  ${l.path}:${l.line}`));
      if (plan.moves.length) out.push(archiveText(plan, loaded.schema, true, lang));
      // Each file that lost items: its Status needs the notes the worktrees left.
      const byFile = new Map<string, string[]>();
      for (const a of plan.applied) byFile.set(a.file, [...(byFile.get(a.file) ?? []), ...(a.note ? [`${a.id} ${a.note}`] : [a.id])]);
      for (const [file, notes] of byFile) out.push(t.close.rewrite(file, notes.join("; ")));
      console.log(out.join("\n"));
      return 0;
    }
    case "changelog": {
      const since = option("--since");
      if (since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(since)) return usage("plancia changelog [--since YYYY-MM-DD] [--json | --md]");
      const json = flag("--json");
      const md = flag("--md");
      const entries = changelog(index, closings(loaded.schema, fileHistory(root, changelogPaths(loaded.schema))), { since });
      if (json) console.log(JSON.stringify({ project: index.project, entries }, null, 2));
      else if (md) process.stdout.write(changelogMarkdown(entries, { title: t.changelogTitle, undated: t.undatedShort }));
      else console.log(changelogText(index.project, entries, { since, lang }));
      return 0;
    }
    case "ids": {
      const write = flag("--write");
      const json = flag("--json");
      const prefix = option("--prefix");
      const type = args.find((a) => !a.startsWith("--"));
      if (type && !loaded.schema.types[type]) {
        console.error(t.ids.unknownType(type));
        return 1;
      }
      // IDs taken in two branches at once collide at the merge: they are written on the main checkout.
      if (write && parallelWorktree(root)) {
        console.error(t.ids.notHere);
        return 1;
      }
      // A cited ID that matches no item is gone on purpose or still to come: never given to another item.
      const taken = index.relations.filter((r) => r.to.startsWith("id:")).map((r) => r.to.slice(3));
      const plan = await planIds(localSource(root, pruner(loaded.schema)), loaded.schema, { types: type ? [type] : undefined, prefix, taken });
      if (write && plan.edits.length) {
        applyInside(root, plan.edits);
        await refreshRollups(root, schemaFile);
      }
      if (json) console.log(JSON.stringify({ written: write, proposals: plan.proposals, left: plan.left, nested: plan.nested, others: plan.others, files: plan.edits.map((e) => e.path) }));
      else console.log(idsText(plan, write, lang));
      return 0;
    }
    case "rollup": {
      const write = flag("--write");
      if (write && parallelWorktree(root)) {
        console.error(t.rollup.notHere);
        return 1;
      }
      const edits = await planRollups(localSource(root, pruner(loaded.schema)), loaded.schema, index);
      const blocks = index.documents.filter((d) => d.content.includes("plancia:rollup")).map((d) => d.path);
      if (write && edits.length) applyInside(root, edits);
      if (!blocks.length) console.log(t.rollup.none);
      else if (!edits.length) console.log(t.rollup.same(blocks.join(", ")));
      else console.log(write ? t.rollup.written(edits.map((e) => e.path).join(", ")) : t.rollup.stale(edits.map((e) => e.path).join(", ")));
      return 0;
    }
    case "log": {
      const write = flag("--write");
      const sinceOption = option("--since");
      if (sinceOption !== undefined && !/^\d{1,2}:\d{2}$/.test(sinceOption)) return usage("plancia log [--since HH:MM] [--write]");
      const now = new Date();
      const file = logPath(loaded.schema, localDay(now));
      if (!file) {
        console.error(t.log.none);
        return 1;
      }
      const target = path.join(root, file);
      const log = existsSync(target) ? readFileSync(target, "utf8") : null;
      // From the last entry of the day (what came before it is logged), or from midnight; --since says otherwise.
      const last = sinceOption ?? [...(log ?? "").matchAll(/^## (\d{1,2}:\d{2})\b/gm)].pop()?.[1];
      const [h, m] = (last ?? "0:00").split(":").map(Number);
      const since = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
      const text = logSkeleton({ date: localDay(now), time: clock(now.getTime()), author: git(root, "config", "user.name")?.trim() || "?", log, ...sessionWork(root, loaded.schema, since, file) });
      if (write) {
        writeInside(root, file, log === null ? text : `${log.replace(/\s*$/, "")}\n\n${text}`);
        console.log(t.log.written(file));
      } else console.log(`${t.log.head(file)}\n\n${text}`);
      return 0;
    }
    case "handoff":
      return handoff(root, loaded.schema, index.project);
    default:
      console.error(`${t.unknownCommand(command)}\n\n${t.help}`);
      return 2;
  }
}

/** The rollups of the repo rewritten after a write that moved or closed items; none in a parallel worktree. */
async function refreshRollups(root: string, schemaFile?: string): Promise<string[]> {
  if (parallelWorktree(root)) return [];
  const loaded = await load(root, schemaFile);
  if (!loaded || !loaded.index.documents.some((d) => d.content.includes("plancia:rollup"))) return [];
  const edits = await planRollups(localSource(root, pruner(loaded.schema)), loaded.schema, loaded.index);
  applyInside(root, edits);
  return edits.map((e) => e.path);
}

/**
 * What the author did, for the log: their commits since a time (by author date: a rewritten history
 * keeps it), each with the items it closed, and the items closed in the files not committed yet. The log file
 * itself is not work to log.
 */
function sessionWork(root: string, schema: Schema, since: Date, logFile: string): { commits: { sha: string; subject: string; closed: ClosedItem[]; files: string[] }[]; uncommitted: ClosedItem[]; files: string[] } {
  const author = git(root, "config", "user.name")?.trim();
  // Committer dates bound the walk (a commit is never committed before it is written), author dates decide.
  const raw = author ? (git(root, "log", "--reverse", `--since=${since.toISOString()}`, `--author=${author}`, "--format=%H%x09%at%x09%s") ?? "") : "";
  const show = (spec: string) => git(root, "show", spec);
  const commits = raw
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("\t"))
    .filter(([, at]) => Number(at) * 1000 >= since.getTime())
    .map(([sha = "", , subject = ""]) => {
      const files = (git(root, "diff-tree", "--no-commit-id", "--name-only", "-r", "--root", sha) ?? "").split("\n").filter(Boolean);
      const md = files.filter((f) => f.endsWith(".md"));
      const before = new Map(md.map((f) => [f, show(`${sha}^:${f}`)] as const));
      const after = new Map(md.map((f) => [f, show(`${sha}:${f}`)] as const));
      return { sha, subject, closed: closedBetween(schema, before, after), files };
    });
  const changed = [
    ...(git(root, "diff", "HEAD", "--name-only") ?? "").split("\n"),
    ...(git(root, "ls-files", "--others", "--exclude-standard") ?? "").split("\n"),
  ].filter((f) => f && f !== logFile);
  const md = changed.filter((f) => f.endsWith(".md"));
  const read = (f: string) => (existsSync(path.join(root, f)) ? readFileSync(path.join(root, f), "utf8") : null);
  const uncommitted = closedBetween(schema, new Map(md.map((f) => [f, show(`HEAD:${f}`)] as const)), new Map(md.map((f) => [f, read(f)] as const)));
  return { commits, uncommitted, files: [...new Set(changed)] };
}

/**
 * `plancia handoff`: the note for the next session, with what git and the session record can say checked here.
 * The session is the agent's (CLAUDE_CODE_SESSION_ID) or `--session`; without one the work counts from midnight.
 */
function handoff(root: string, schema: Schema, project: string): number {
  const write = flag("--write");
  const to = option("--to");
  const session = option("--session") ?? (process.env.CLAUDE_CODE_SESSION_ID?.trim() || undefined);
  if (args.some((a) => !a.startsWith("--"))) return usage(t.handoff.usage);
  const now = new Date();
  const date = localDay(now);
  const time = clock(now.getTime());
  const dir = sessionsDir(root);
  const record = dir && session ? readSession(sessionFile(dir, session)) : null;
  const transcript = session ? findTranscripts(session) : [];
  // Without the hooks' record, the conversation says when the session began; without either, midnight.
  const since = record ? new Date(record.start) : (transcript.length === 1 ? transcriptStart(headOf(transcript[0]!)) : null) ?? new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const work = sessionWork(root, schema, since, logPath(schema, date) ?? "");
  const branch = git(root, "branch", "--show-current")?.trim() || null;
  const counts = branch ? git(root, "rev-list", "--left-right", "--count", `${branch}...${branch}@{upstream}`)?.trim().split(/\s+/).map(Number) : undefined;
  const [ahead, behind] = counts?.length === 2 ? counts : [null, null];
  const edited = record ? Object.entries(record.edits).sort((a, b) => a[1] - b[1]).map(([f]) => f) : [];
  // The author's commits made by this session, not by another open in parallel: those touching a file it edited.
  const mine = sessionCommits(work.commits, edited);
  const text = handoffSkeleton(
    { project, date, time, session, searchable: transcript.length > 0, to, branch, ahead: ahead ?? null, behind: behind ?? null, commits: mine.commits, allCommits: mine.all, uncommitted: work.uncommitted, files: work.files, edited },
    t.handoff.skeleton,
  );
  const file = handoffPath(date, time, to, (p) => existsSync(path.join(root, p)));
  if (!write) {
    console.log(`${t.handoff.head(file)}\n\n${text}`);
    return 0;
  }
  writeInside(root, file, text);
  console.log(`${t.handoff.written(file)}\n${t.handoff.message(file)}`);
  return 0;
}

/** The first 64 KB of a file: enough for the first lines of a transcript of any length. */
function headOf(file: string): string {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(65_536);
    return buf.subarray(0, readSync(fd, buf, 0, buf.length, 0)).toString("utf8");
  } finally {
    closeSync(fd);
  }
}

/** `plancia handoff search <session> <words>`: the messages of that conversation that hold every word, or one in full. */
function handoffSearch(): number {
  args.shift();
  const max = Number(option("--max") ?? 20);
  const entry = option("--entry");
  const [id, ...words] = args.filter((a) => !a.startsWith("--"));
  if (!id || (!entry && !words.length)) return usage(t.handoff.usage);
  const found = findTranscripts(id);
  if (!found.length) {
    console.error(t.handoff.noSession(id));
    return 1;
  }
  if (found.length > 1) {
    console.error(t.handoff.manySessions(id, found.map((f) => shortId(path.basename(f))).join(", ")));
    return 1;
  }
  const entries = transcriptEntries(readFileSync(found[0]!, "utf8"));
  const short = shortId(path.basename(found[0]!));
  const role = (r: string) => t.handoff.roles[r] ?? r;
  if (entry) {
    const e = entries[Number(entry) - 1];
    if (!e) {
      console.error(t.handoff.noEntry(entry, entries.length));
      return 1;
    }
    const limit = 6000;
    console.log(`${t.handoff.entryHead(e.n, clockOf(e.time), role(e.role))}\n${e.text.slice(0, limit)}${e.text.length > limit ? `\n${t.handoff.entryCut(e.text.length - limit)}` : ""}`);
    return 0;
  }
  const matches = searchEntries(entries, words);
  const shown = matches.slice(0, Number.isFinite(max) && max > 0 ? max : 20);
  const out = [t.handoff.searchHead(short, clockOf(entries[0]?.time ?? null), clockOf(entries[entries.length - 1]?.time ?? null), entries.length, matches.length, words.join(" "))];
  for (const m of shown) out.push(`  #${String(m.entry.n).padEnd(4)} ${clockOf(m.entry.time)} ${role(m.entry.role).padEnd(9)} ${m.snippet}`);
  if (matches.length > shown.length) out.push(t.handoff.searchMore(matches.length - shown.length));
  if (shown.length) out.push(t.handoff.searchNext(short));
  console.log(out.join("\n"));
  return 0;
}

/** Whether a folder holds a Markdown file, looking at a few thousand entries at most. */
function hasMarkdown(dir: string, budget = { left: 5000 }): boolean {
  let entries: import("node:fs").Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const e of entries) {
    if (--budget.left < 0) return false;
    if (e.isFile() && e.name.toLowerCase().endsWith(".md")) return true;
    if (e.isDirectory() && e.name !== "node_modules" && e.name !== ".git" && hasMarkdown(path.join(dir, e.name), budget)) return true;
  }
  return false;
}

/**
 * `plancia init`: the schema proposed for the files already in the repo, and what the index finds
 * with it. `--write` saves it as `.plancia/schema.yaml`, the only file it writes, and never over an existing
 * one without `--force`.
 */
async function init(root: string, write: boolean, force: boolean, json: boolean): Promise<number> {
  const file = path.join(root, ".plancia/schema.yaml");
  const exists = existsSync(file);
  if (exists && write && !force) {
    console.error(t.initExists);
    return 1;
  }
  // The files git would commit (ignored ones left out); a folder that is not a repo is walked.
  const tracked = git(root, "ls-files", "--cached", "--others", "--exclude-standard", "-z");
  const walk = localSource(root, pruner(parseSchema(`project: x\nexclude: ${JSON.stringify(INIT_EXCLUDE)}`)));
  const source = tracked === null ? walk : { list: async () => tracked.split("\0").filter((f) => f && existsSync(path.join(root, f))).sort(), read: walk.read };
  // What git ignores and holds Markdown (generated runs, private notes) stays out of the proposal and of the index.
  const ignored = (git(root, "ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z") ?? "")
    .split("\0")
    .filter((d) => d.endsWith("/") && !d.includes("node_modules/") && hasMarkdown(path.join(root, d)))
    .map((d) => `${d}**`);
  const proposal = await proposeSchema(source, path.basename(root), { exclude: ignored });
  const schema = parseSchema(proposal.yaml);
  const index = await buildIndex(localSource(root, pruner(schema)), schema);
  const counts = proposal.found.map((f) => {
    const items = index.items.filter((i) => i.type === f.type);
    // A few items as the index reads them, so the agent compares them with the files before saving.
    const examples = items.slice(0, 3).map((i) => ({ id: i.id, title: i.title, where: `${i.path}:${i.line}` }));
    return { ...f, items: f.format === "document" ? f.count : items.length, examples };
  });
  const found = index.diagnostics.filter((d) => d.level !== "info");
  const problems = found.length;
  if (write) {
    writeInside(root, ".plancia/schema.yaml", proposal.yaml);
  }
  if (json) {
    const list = found.slice(0, 30).map((d) => ({ code: d.code, where: d.path ? `${d.path}:${d.line ?? 1}` : null, message: diagnosticText(d, lang) }));
    console.log(JSON.stringify({ written: write, exists, schema: proposal.yaml, types: counts, problems: list, problemCount: problems }, null, 2));
    return 0;
  }
  const out: string[] = [];
  if (!write) out.push(proposal.yaml.trimEnd(), "");
  out.push(counts.length ? t.initHead(counts.length) : t.initNothing);
  const width = Math.max(4, ...counts.map((c) => c.type.length));
  for (const c of counts) out.push(`  ${c.type.padEnd(width)}  ${c.format.padEnd(15)} ${c.source.join(", ")}  ${t.initCount(c.items, c.format === "document")}`);
  out.push(t.initProblems(problems));
  for (const d of found.slice(0, 10)) out.push(`  ${d.code}  ${d.path ? `${d.path}:${d.line ?? 1}  ` : ""}${diagnosticText(d, lang)}`);
  if (problems > 10) out.push(`  …`);
  out.push(write ? t.initWritten : exists ? t.initExistsHint : t.initWriteHint);
  console.log(out.join("\n"));
  return 0;
}

/** The meta files of the mirrors, `.plancia/mirror/<tool>.json`: when each was last refreshed. */
function mirrorMetas(root: string): { path: string; content: string }[] {
  const dir = path.join(root, MIRROR_ROOT);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => ({ path: `${MIRROR_ROOT}/${f}`, content: readFileSync(path.join(dir, f), "utf8") }));
}

/** Every file under a folder, as paths relative to the root. */
function filesUnder(root: string, rel: string): string[] {
  const abs = path.join(root, rel);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(root, `${rel}/${e.name}`) : e.isFile() ? [`${rel}/${e.name}`] : []));
}

/**
 * `plancia mirror <tool>`: the records the agent read from a tool's MCP server, on stdin as JSON,
 * become one read-only Markdown file each in `.plancia/mirror/<tool>/`. Without `--write` it says what
 * would change. Without a tool it lists the mirrors and when they were refreshed.
 */
async function mirror(root: string, schemaFile: string | undefined, tool: string | undefined, o: { write: boolean; json: boolean; scope?: string; date?: string }): Promise<number> {
  if (!tool) {
    const metas = mirrorMetas(root).flatMap((m) => {
      try {
        return [JSON.parse(m.content) as { tool: string; refreshed: string; items?: number; pages?: number; scope?: string }];
      } catch {
        return [];
      }
    });
    if (o.json) console.log(JSON.stringify({ mirrors: metas }, null, 2));
    else console.log(metas.length ? [t.mirrorList(metas.length), ...metas.map((m) => t.mirrorRow(m.tool, m.refreshed, m.items ?? 0, m.pages ?? 0, m.scope))].join("\n") : t.mirrorNone);
    return 0;
  }
  if (!isMirrorTool(tool) || (o.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(o.date))) return usage(t.mirrorUsage);
  let input: unknown;
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
  } catch (e) {
    console.error(t.mirrorBadJson((e as Error).message));
    return 2;
  }
  const { records, scope, errors } = parseMirrorInput(input);
  const folder = `${MIRROR_ROOT}/${tool}`;
  const existing = new Map<string, string>();
  for (const p of [...filesUnder(root, folder), `${folder}.json`]) if (existsSync(path.join(root, p))) existing.set(p, readFileSync(path.join(root, p), "utf8"));
  // What the rest of the repo cites survives a refresh that no longer returns it.
  const loaded = await load(root, schemaFile);
  const cited = loaded ? citedMirrorFiles(loaded.index, tool) : new Set<string>();
  const plan = planMirror(tool, records, existing, { date: o.date ?? localDay(), scope: o.scope ?? scope, cited: (p) => cited.has(p) });
  const invalid = [...errors, ...plan.invalid];
  if (invalid.length) {
    if (o.json) console.log(JSON.stringify({ written: false, invalid }, null, 2));
    else console.error([t.mirrorInvalid(invalid.length), ...invalid.map((e) => `  ${e}`)].join("\n"));
    return 1;
  }
  if (o.write) {
    applyInside(root, plan.edits, plan.removed);
  }
  const files = plan.edits.filter((e) => e.path.endsWith(".md"));
  if (o.json) {
    console.log(JSON.stringify({ written: o.write, tool, files: files.map((e) => ({ path: e.path, new: e.before === null })), removed: plan.removed, kept: plan.kept, unchanged: plan.unchanged }, null, 2));
    return 0;
  }
  const out = [t.mirrorHead(tool, o.write), t.mirrorCounts(files.length, plan.removed.length, plan.kept.length, plan.unchanged)];
  out.push(...files.slice(0, 20).map((e) => t.mirrorWrite(e.path, e.before === null)));
  if (files.length > 20) out.push(t.more(files.length - 20));
  out.push(...plan.removed.map((p) => t.mirrorRemove(p)), ...plan.kept.map((p) => t.mirrorKept(p)));
  if (o.write) out.push(t.mirrorNext);
  console.log(out.join("\n"));
  return 0;
}

/**
 * `plancia source`: the mechanical work of the `/source` skill. Bare, the sources type and the next
 * free ID; `add` checks an original (checksum, duplicates) and writes a new card; `text` prints the original's
 * text by page; `check` finds a card's quotes word for word in its original; `index` rewrites the table of the
 * folder's README. Reading the original stays on this disk: `pdftotext` for PDFs, or the text on `--text`.
 */
async function source(root: string, schemaFile: string | undefined): Promise<number> {
  const s = t.src;
  const typeName = option("--type");
  const json = flag("--json");
  const write = flag("--write");
  const outside = flag("--outside");
  const title = option("--title");
  const pagesOption = option("--pages");
  const textOption = option("--text");
  const [sub, ...rest] = args;
  const loaded = await load(root, schemaFile);
  if (!loaded) {
    console.error(t.noSchema(root));
    return 2;
  }
  const { index, schema } = loaded;
  const st = sourceType(schema, index, typeName);
  if (!st) {
    console.error(s.noType);
    return 2;
  }
  const all = cards(index, st.name);
  const byRef = (ref: string) => all.find((c) => c.id === ref || c.path === ref);
  const globs = st.globs.join(", ");

  if (!sub) {
    const next = nextSourceId(index, st);
    const pdf = hasPdftotext();
    if (json) console.log(JSON.stringify({ type: st.name, folder: st.folder, source: st.globs, cards: all.length, next, pdftotext: pdf }, null, 2));
    else console.log([s.head(st.name, globs, all.length, next), s.pdf(pdf), s.commands].join("\n"));
    return 0;
  }

  if (sub === "add") {
    if (!rest.length) return usage(s.usage);
    const originals: { arg: string; abs: string; rel: string | null; sha: string; text: OriginalText }[] = [];
    for (const arg of rest) {
      const abs = path.resolve(BASE, arg);
      if (!existsSync(abs) || !statSync(abs).isFile()) {
        console.error(s.missingFile(arg));
        return 2;
      }
      const rel = path.relative(root, abs).split(path.sep).join("/");
      originals.push({ arg, abs, rel: rel.startsWith("..") || path.isAbsolute(rel) ? null : rel, sha: fileSha256(abs), text: originalText(abs) });
    }
    const dups = originals.flatMap((o) => duplicatesOf(index, st, o.sha).map((c) => ({ o, c })));
    if (dups.length) {
      if (json) console.log(JSON.stringify({ written: false, duplicates: dups.map((d) => ({ file: d.o.arg, id: d.c.id, card: d.c.path })) }, null, 2));
      else for (const d of dups) console.error(s.duplicate(d.o.arg, `${d.c.id} (${d.c.path})`));
      return 1;
    }
    const away = originals.filter((o) => o.rel === null);
    if (away.length && !outside) {
      for (const o of away) console.error(s.outsideRepo(o.arg));
      return 2;
    }
    const id = nextSourceId(index, st);
    const name = title ?? path.basename(rest[0]!).replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
    const file = cardPath(st, id, name);
    const pages = originals[0]!.text.ok ? (originals[0]!.text as { pages: string[] }).pages.length : null;
    const problem = !readByType(st, file) ? s.notRead(file, globs) : existsSync(path.join(root, file)) ? s.exists(file) : null;
    if (problem) {
      console.error(problem);
      return 2;
    }
    if (write) {
      const newest = all.filter((c) => c.id).at(-1);
      const text = cardSkeleton(
        { id, title: name, files: outside ? [] : originals.map((o) => o.rel!), sha256: originals.map((o) => o.sha), pages: originals[0]!.abs.toLowerCase().endsWith(".pdf") ? pages : null, added: localDay() },
        file,
        newest ? { fields: newest.fields, text: readFileSync(insideRoot(root, newest.path), "utf8") } : null,
      );
      writeInside(root, file, text);
    }
    if (json) {
      console.log(JSON.stringify({ written: write, id, card: file, originals: originals.map((o) => ({ file: o.rel ?? o.arg, sha256: o.sha.slice(0, 12), pages: o.text.ok ? o.text.pages.length : null, text: o.text.ok ? o.text.via : o.text.reason })) }, null, 2));
      return 0;
    }
    const out = [s.newCard(id, file, write)];
    for (const o of originals) {
      out.push(s.original(o.rel ?? o.arg, o.sha.slice(0, 12), o.text.ok && o.text.via === "pdftotext" ? o.text.pages.length : null));
      if (!o.text.ok) out.push(s.noText(o.rel ?? o.arg, s.why[o.text.reason] ?? o.text.reason));
    }
    if (originals.some((o) => o.text.ok)) out.push(s.textHint(write ? id : rest[0]!));
    console.log(out.join("\n"));
    return 0;
  }

  if (sub === "text") {
    const ref = rest[0];
    if (!ref) return usage(s.usage);
    const m = pagesOption ? /^(\d+)(?:-(\d+))?$/.exec(pagesOption) : null;
    if (pagesOption && !m) return usage(s.usage);
    const range = m ? { first: Number(m[1]), last: Number(m[2] ?? m[1]) } : undefined;
    const card = byRef(ref);
    let files: string[];
    if (card) {
      const o = cardOriginals(card);
      for (const f of o.escaping) console.error(s.escaping(card.id ?? card.path, f));
      if (!o.files.length) {
        console.error(o.outside ? s.outsideCard(card.id ?? card.path) : s.noOriginal(card.id ?? card.path));
        return 1;
      }
      files = o.files.map((f) => insideRoot(root, f));
    } else {
      const abs = path.resolve(BASE, ref);
      if (!existsSync(abs)) {
        console.error(/^[A-Za-z]+\d+$/.test(ref) ? s.noCard(ref) : s.missingFile(ref));
        return 2;
      }
      files = [abs];
    }
    const out: string[] = [];
    for (const f of files) {
      const read = originalText(f, range);
      if (files.length > 1) out.push(`# ${path.relative(root, f)}`);
      if (!read.ok) {
        console.error(s.noText(path.relative(BASE, f), s.why[read.reason] ?? read.reason));
        return 1;
      }
      // pdftotext already cut the range; text files are cut here.
      const first = read.via === "pdftotext" ? (range?.first ?? 1) : 1;
      read.pages.forEach((p, i) => {
        const n = first + i;
        if (read.via !== "pdftotext" && range && (n < range.first || n > range.last)) return;
        out.push(s.page(n), p.replace(/\s+$/, ""));
      });
    }
    console.log(out.join("\n"));
    return 0;
  }

  if (sub === "check") {
    const targets = rest.length ? rest.map((r) => byRef(r) ?? r) : all;
    const unknown = targets.filter((x): x is string => typeof x === "string");
    if (unknown.length) {
      for (const u of unknown) console.error(s.noCard(u));
      return 2;
    }
    const chosen = targets as Item[];
    if (textOption !== undefined && chosen.length !== 1) return usage(s.textOne);
    const given = textOption === undefined ? null : splitPages(readFileSync(textOption === "-" ? 0 : path.resolve(BASE, textOption), "utf8"));
    const results: { id: string; title: string; path: string; where: string | null; quotes: (QuoteCheck & { file?: string })[]; note?: string }[] = [];
    for (const c of chosen) {
      const id = c.id ?? c.path;
      const quotes = quotesIn(readFileSync(insideRoot(root, c.path), "utf8"));
      const r = { id, title: c.title, path: c.path, where: null as string | null, quotes: [] as (QuoteCheck & { file?: string })[], note: undefined as string | undefined };
      results.push(r);
      if (!quotes.length) continue;
      if (given) {
        r.where = textOption === "-" ? "stdin" : textOption!;
        r.quotes = checkQuotes(quotes, given);
        continue;
      }
      const o = cardOriginals(c);
      const notes = o.escaping.map((f) => s.escaping(id, f));
      const texts: { file: string; pages: string[] }[] = [];
      for (const f of o.files) {
        const read = existsSync(path.join(root, f)) ? originalText(insideRoot(root, f)) : ({ ok: false, reason: "unreadable" } as const);
        if (read.ok) texts.push({ file: f, pages: read.pages });
        else notes.push(s.noText(f, s.why[read.reason] ?? read.reason).trim());
      }
      if (!texts.length) {
        r.note = notes[0] ?? (o.outside ? s.outsideCard(id) : s.noOriginal(id));
        continue;
      }
      if (notes.length) r.note = notes.join("; ");
      r.where = texts.map((x) => x.file).join(", ");
      // With several originals, each quote counts where it is found best.
      const rank = { found: 0, case: 1, missing: 2 } as const;
      const per = texts.map((x) => checkQuotes(quotes, x.pages).map((q) => ({ ...q, ...(texts.length > 1 ? { file: x.file } : {}) })));
      r.quotes = quotes.map((_, i) => per.map((p) => p[i]!).sort((a, b) => rank[a.result] - rank[b.result])[0]!);
    }
    const bad = results.reduce((n, r) => n + r.quotes.filter((q) => q.result !== "found").length, 0);
    if (json) {
      console.log(JSON.stringify({ cards: results.map((r) => ({ id: r.id, original: r.where, quotes: r.quotes.map((q) => ({ text: q.text, line: q.line, result: q.result, ...(q.page ? { page: q.page } : {}), ...(q.file ? { file: q.file } : {}), ...(q.upTo ? { up_to: q.upTo } : {}) })), ...(r.note ? { note: r.note } : {}) })), not_found: bad }, null, 2));
      return bad ? 1 : 0;
    }
    const out: string[] = [];
    const short = (q: string) => (q.length > 90 ? `${q.slice(0, 87)}…` : q);
    for (const r of results) {
      if (!r.quotes.length && !r.note) {
        if (rest.length) out.push(s.noQuotes(r.id, r.title));
        continue;
      }
      if (!r.where) {
        out.push(r.note!);
        continue;
      }
      out.push(s.checked(r.id, r.title, r.quotes.filter((q) => q.result === "found").length, r.quotes.length, r.where));
      for (const q of r.quotes) {
        if (q.result === "found") out.push(s.found(q.page, short(q.text)) + (q.file ? `  (${q.file})` : ""));
        else if (q.result === "case") out.push(s.caseOnly(q.line, short(q.text)));
        else out.push(s.missing(q.line, short(q.text), q.upTo));
      }
      if (r.note) out.push(`  ${r.note}`);
    }
    console.log(out.join("\n"));
    return bad ? 1 : 0;
  }

  if (sub === "index") {
    const readmePath = `${st.folder ? `${st.folder}/` : ""}README.md`;
    if (!existsSync(path.join(root, readmePath))) {
      console.error(s.noReadme(readmePath));
      return 1;
    }
    const before = readFileSync(insideRoot(root, readmePath), "utf8");
    const after = indexTable(before, readmePath, all);
    if (after === null) {
      console.error(s.noTable(readmePath));
      return 1;
    }
    const changed = after !== before;
    if (changed && write) writeInside(root, readmePath, after);
    if (json) console.log(JSON.stringify({ file: readmePath, changed, written: changed && write, cards: all.length }, null, 2));
    else console.log(changed ? s.indexChanged(readmePath, all.length, write) : s.indexSame(readmePath));
    return 0;
  }

  return usage(s.usage);
}

/** How long `today` waits for the instance: the brief must not hang on the network. */
const TODAY_OVERVIEW_TIMEOUT_MS = 5_000;

/**
 * The person's other projects, for the end of `today`: only when the account file says `"today": true`
 * (`plancia account --today`), and without the repo `today` already describes. Null when off; one line when
 * the instance cannot be read, so the brief never fails because of the network.
 */
async function otherProjects(root: string): Promise<string | null> {
  if (process.env.PLANCIA_NO_OVERVIEW) return null;
  const account = readAccount();
  if (!account?.today) return null;
  const r = await fetchOverview(account, { timeoutMs: TODAY_OVERVIEW_TIMEOUT_MS });
  if (r.status === "failed") return t.overview.failedInToday(t.overview.failed[r.reason]!(r.detail ?? ""));
  const exclude = repoOfRemote(git(root, "remote", "get-url", "origin"));
  return overview(r.projects, { exclude, inToday: true, lang });
}

/** `plancia overview`: every project of the account, from the instance. */
async function overviewCommand(): Promise<number> {
  const account = readAccount();
  if (!account) {
    console.error(t.overview.noAccount(accountFile()));
    return 2;
  }
  const r = await fetchOverview(account);
  if (r.status === "failed") {
    console.error(t.overview.failed[r.reason]!(r.detail ?? ""));
    return 1;
  }
  if (flag("--json")) {
    console.log(JSON.stringify(r.projects, null, 2));
    return 0;
  }
  const days = Number(option("--days") ?? 7);
  console.log(overview(r.projects, { days: Number.isFinite(days) ? days : 7, lang }));
  return 0;
}

/**
 * `plancia account`: saves the address, the personal token (from stdin only) and whether `today` ends with the
 * other projects, in the person's own file; with nothing to change, says what is saved, never the token.
 */
async function accountCommand(): Promise<number> {
  const a = t.account;
  if (args.some((x) => x.startsWith("plcu_") || x.startsWith("plc_"))) {
    console.error(a.tokenArgument);
    return 2;
  }
  const url = option("--url");
  const today = flag("--today") ? true : flag("--no-today") ? false : undefined;
  // Read as a stream: from a pipe whose writer is still working (`create-personal-token … | plancia account`)
  // a synchronous read finds nothing yet and fails.
  let token: string | undefined;
  if (!process.stdin.isTTY) {
    // A stdin left open with nothing to say (an agent's shell) gives no token after a few seconds, not a hang.
    token = await new Promise<string | undefined>((resolve) => {
      const chunks: Buffer[] = [];
      const done = () => {
        clearTimeout(idle);
        process.stdin.pause();
        resolve(Buffer.concat(chunks).toString("utf8").trim() || undefined);
      };
      const idle = setTimeout(done, 3_000);
      process.stdin.on("data", (c: Buffer) => {
        chunks.push(c);
        idle.refresh();
      });
      process.stdin.on("end", done);
      process.stdin.on("error", done);
    });
  }
  if (token && !token.startsWith("plcu_")) {
    console.error(a.notPersonal);
    return 2;
  }
  if (url === undefined && today === undefined && token === undefined) {
    const current = readAccount();
    if (!current) {
      console.log(a.none(accountFile()));
      return 1;
    }
    console.log(current.from === "environment" ? a.fromEnv : a.status(current.from, current.url, current.today));
    return 0;
  }
  const file = writeAccount({ url, token, today });
  console.log(a.saved(file));
  const now = readAccount({ ...process.env, PLANCIA_PERSONAL_TOKEN: "" });
  if (now) console.log(a.status(now.from, now.url, now.today));
  else console.log(a.needsUrl);
  return 0;
}

/**
 * `plancia publish`: the index of the commit on the remote, sent to the instance. The token comes only
 * from PLANCIA_TOKEN, never from an argument: an argument stays in the shell's history and in the CI's log.
 */
async function publishCommand(root: string, schemaFile: string | undefined): Promise<number> {
  const p = t.publish;
  const ref = option("--ref");
  const url = option("--url") ?? process.env.PLANCIA_URL;
  const dryRun = flag("--dry-run");
  if (args.some((a) => a.startsWith("--token"))) {
    console.error(p.tokenArgument);
    return 2;
  }
  if (args.length) return usage(p.usage);
  const r = await publish({ root, ref, url, token: process.env.PLANCIA_TOKEN, schemaFile, dryRun });
  if (r.status === "failed") {
    console.error(p.failed[r.reason](r.detail ?? ""));
    return ["refused", "unreachable", "redirect"].includes(r.reason) ? 1 : 2;
  }
  const what = p.built(r.ref, r.commit.slice(0, 7), r.items, r.documents, r.commits, (r.bytes / 1024 / 1024).toFixed(1));
  console.log(r.status === "dry-run" ? p.dryRun(what) : p.sent(what, new URL(r.endpoint).origin, r.indexing));
  if (r.problems) console.log(p.problems(r.problems));
  return 0;
}

function usage(text: string): number {
  console.error(`${t.usage}: ${text}`);
  return 2;
}

// Piped into `head`, the reader may leave early: that is not an error.
process.stdout.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EPIPE") process.exit(0);
});

try {
  process.exitCode = await main();
} catch (e) {
  if (e instanceof UnsafePathError) console.error(t.unsafeWrite(e.path));
  else console.error(e instanceof SchemaError ? e.message : `plancia: ${(e as Error).message}`);
  process.exitCode = 2;
}
