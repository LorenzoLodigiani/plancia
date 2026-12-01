/**
 * `plancia`: the indexer's answers on the local files, for the agent. No network, no database, and the
 * changes not yet committed are included: it reads the working folder.
 *
 *   plancia today [--owner <text>] [--days 14]     what is due, blocked, to decide; notes left for you
 *   plancia show <ID | path>                       an item or a document, with who cites it
 *   plancia radius <ID | path>                     everything that cites it, with file and line
 *   plancia find [<type>] [--where "field~text"] [--fields a,b] [--open]
 *   plancia check [--file <path>] [--all]          what the indexer finds to fix; exit 1 when there are problems
 *   plancia map                                    the repo with the cost of every part
 *   plancia impact <path>                          what an edit to the file touches elsewhere
 *   plancia archive [--write] [--json]             done items to move to their type's archive; --write moves them
 *   plancia init [--write] [--force] [--json]      propose .plancia/schema.yaml for the files already there (1.9)
 *   plancia changelog [--since YYYY-MM-DD] [--json | --md]   tasks closed and decisions taken, by date (D27)
 *   plancia mirror [<tool> [--write] [--scope <text>] [--json]] < records.json   a tool outside the repo as Markdown (2.21)
 *   plancia read                                   the index as JSON: schema, files per type, items, diagnostics (for tools)
 *   plancia hook <event> [--agent claude|codex|cursor]   the hooks of the plugin, for Claude Code, Codex or Cursor (1.19)
 *   plancia hooks <codex | cursor> [--write]       the hooks file of Codex or Cursor for this repo
 *
 * Options for every command: --root <folder> (default: the git repo you are in), --schema <file>.
 * Language of the answers (D22): PLANCIA_LANG=en|it, otherwise the language of the system, otherwise English.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { citedMirrorFiles, diagnosticText, isMirrorPath, isMirrorTool, MIRROR_ROOT, parseMirrorInput, planMirror, staleMirrors, buildIndex, proposeSchema, INIT_EXCLUDE, changelog, changelogMarkdown, changelogPaths, closings, dueOf, itemChanges, itemPaths, type ItemChange, INDEX_FORMAT, isClosed, isLang, logPath, parseSchema, pickLang, planArchive, pruner, SchemaError, type Index, type Lang, type Schema } from "@plancia/core";
import { fileHistory, recentChanges, recentCommits } from "@plancia/core/git";
import { applyInside, localSource, UnsafePathError, writeInside } from "@plancia/core/local";
import { cacheKey, readCached, writeCached } from "./cache.ts";
import { closedKeys, isLog, listShort, LOG_RULES, needsLog, newSession, pending, pushFolder, recordEdit, type Session } from "./hooks.ts";
import { allowOutput, blockOutput, contextOutput, hookFile, isAgent, mergeHookFile, readEvent, stopOutput, type Agent, type HookEvent } from "./agents.ts";
import { archiveText, changelogText, check, transition, find, impact, impactText, map, radius, readJson, show, today } from "./commands.ts";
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
  const source = localSource(root, pruner(schema));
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

/** The notes left for the agent: every Markdown file in `.plancia/inbox/`, with its first line of text. */
function inbox(root: string): { path: string; text: string }[] {
  const dir = path.join(root, ".plancia/inbox");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md")
    .sort()
    .map((f) => {
      const body = readFileSync(path.join(dir, f), "utf8").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
      const first = body.split("\n").map((l) => l.replace(/^#+\s*/, "").trim()).find(Boolean) ?? "";
      return { path: `.plancia/inbox/${f}`, text: first };
    });
}

/**
 * The items other people changed in the last `days` (1.17), newest first: the commits of the branch and of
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

// ---------------------------------------------------------------- hooks of the plugin (D26)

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
  if (lastDay) {
    const logFile = logPath({ log: schema.log ?? "log/YYYY-MM-DD.md" }, lastDay);
    if (logFile && !existsSync(path.join(root, logFile))) lines.push(h.missingLog(lastDay, logFile, agent === "claude"));
  }
  const overdue = index.items
    .map((i) => ({ i, due: String(dueOf(i) ?? "") }))
    .filter(({ i, due }) => due && /^\d{4}-\d{2}-\d{2}$/.test(due) && due < today && !isClosed(i) && !i.key.includes("@"))
    .map(({ i, due }) => `${i.id ?? i.title} (${due})`);
  if (overdue.length) lines.push(h.overdue(listShort(overdue, 4, h.more)));
  const outside = index.diagnostics.filter((d) => d.code === "done-outside-archive").length;
  if (outside) lines.push(h.outsideArchive(outside));
  const notes = inbox(root).length;
  if (notes) lines.push(h.inbox(notes));
  const old = staleMirrors(mirrorMetas(root), today);
  if (old.length) lines.push(h.staleMirrors(listShort(old.map((m) => `${m.tool} (${m.refreshed})`), 4, h.more), agent === "claude"));
  // What others changed since yesterday, so the session starts on the same state as theirs (1.17).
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
        if (s.reported) continue;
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
  console.log(contextOutput(agent, "SessionStart", [h.rules, ...(viaNpx ? [h.viaNpx] : []), ...(lines.length ? ["", h.brief, ...lines.slice(0, 8).map((l) => `- ${l}`)] : [])].join("\n")));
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
  // A mirror is written by `plancia mirror` only: an edit by hand is lost at the next refresh (2.21).
  if (isMirrorPath(rel) && rel.endsWith(".md")) parts.push(t.hook.mirrorEdited(rel.split("/")[2] ?? "the tool"));

  if (Object.values(loaded.schema.types).some((ty) => ty.archive)) {
    const plan = await planArchive(localSource(root, pruner(loaded.schema)), loaded.schema, { title: t.archiveTitle });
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
  if (!loaded) return letEnd();
  const now = Date.now();
  const due = needsLog(s, closedKeys(loaded.index), now, Boolean(event.stop_hook_active));
  if (!due) return letEnd();
  writeSession(f, { ...s, lastAsk: now });
  const h = t.hook;
  const what = [...(due.ids.length ? [h.closedIds(due.ids.join(", "))] : []), h.editedFiles(listShort(due.files, 4, h.more))].join("; ");
  console.log(stopOutput(agent, h.askLog(what, s.lastLog ? clock(s.lastLog) : null, agent === "claude")));
  return 0;
}

async function main(): Promise<number> {
  const command = args.shift();
  const schemaOption = option("--schema");
  const schemaFile = schemaOption ? path.resolve(BASE, schemaOption) : undefined;
  const rootOption = option("--root");

  if (command === "--version" || command === "-v") {
    console.log(VERSION);
    return 0;
  }
  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(t.help);
    return 0;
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

  const root = rootOption ? path.resolve(BASE, rootOption) : rootOf(BASE);
  if (command === "init") return init(root, flag("--write"), flag("--force"), flag("--json"));
  if (command === "mirror") return mirror(root, schemaFile, args.find((a) => !a.startsWith("--")), { write: flag("--write"), json: flag("--json"), scope: option("--scope"), date: option("--date") });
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
      const days = Number(option("--days") ?? 14);
      console.log(today(index, { days: Number.isFinite(days) ? days : 14, owner: option("--owner"), commits: recentCommits(root, { days: 3, max: 50 }), inbox: inbox(root), changes: othersChanges(root, loaded.schema, 2), mirrors: staleMirrors(mirrorMetas(root), localDay()), lang }));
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
      return 0;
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
      const json = flag("--json");
      const plan = await planArchive(localSource(root, pruner(loaded.schema)), loaded.schema, { title: t.archiveTitle });
      if (write) {
        applyInside(root, plan.edits);
      }
      const files = plan.edits.map((e) => e.path);
      console.log(json ? JSON.stringify({ written: write, moves: plan.moves, emptied: plan.emptied, files }) : archiveText(plan, loaded.schema, write, lang));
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
    default:
      console.error(`${t.unknownCommand(command)}\n\n${t.help}`);
      return 2;
  }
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
 * `plancia init` (1.9): the schema proposed for the files already in the repo, and what the index finds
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
 * `plancia mirror <tool>` (2.21): the records the agent read from a tool's MCP server, on stdin as JSON,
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
