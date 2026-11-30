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
 *   plancia read                                   the index as JSON: schema, files per type, items, diagnostics (for tools)
 *   plancia hook post-edit                         the same as impact, as a Claude Code PostToolUse hook
 *
 * Options for every command: --root <folder> (default: the git repo you are in), --schema <file>.
 * Language of the answers (D22): PLANCIA_LANG=en|it, otherwise the language of the system, otherwise English.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildIndex, INDEX_FORMAT, isLang, parseSchema, pickLang, planArchive, pruner, SchemaError, type Index, type Lang, type Schema } from "@plancia/core";
import { recentCommits } from "@plancia/core/git";
import { localSource } from "@plancia/core/local";
import { cacheKey, readCached, writeCached } from "./cache.ts";
import { archiveText, check, find, impact, impactText, map, radius, readJson, show, today } from "./commands.ts";
import { TEXT } from "./text.ts";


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
  const result = impact(loaded.index, loaded.schema, rel, before);
  return impactText(rel, once ? onlyNew(root, rel, result) : result, 8, lang);
}

async function main(): Promise<number> {
  const command = args.shift();
  const schemaOption = option("--schema");
  const schemaFile = schemaOption ? path.resolve(BASE, schemaOption) : undefined;
  const rootOption = option("--root");

  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(t.help);
    return 0;
  }

  // As a Claude Code hook: the event on stdin, the answer as JSON. Never an error: outside a repo
  // with a schema, or for a file the schema does not index, it says nothing.
  if (command === "hook") {
    try {
      const event = JSON.parse(readFileSync(0, "utf8")) as { tool_input?: { file_path?: string }; cwd?: string };
      const file = event.tool_input?.file_path;
      if (!file || !existsSync(file)) return 0;
      const root = rootOf(path.dirname(file));
      const text = await impactOf(root, file, undefined, true);
      if (text) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: `${t.afterEdit}\n${text}` } }));
    } catch {
      /* a hook that breaks the session is worse than a hook that says nothing */
    }
    return 0;
  }

  const root = rootOption ? path.resolve(BASE, rootOption) : rootOf(BASE);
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
      console.log(today(index, { days: Number.isFinite(days) ? days : 14, owner: option("--owner"), commits: recentCommits(root, { days: 3, max: 50 }), inbox: inbox(root), lang }));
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
        for (const e of plan.edits) {
          mkdirSync(path.dirname(path.join(root, e.path)), { recursive: true });
          writeFileSync(path.join(root, e.path), e.after);
        }
      }
      const files = plan.edits.map((e) => e.path);
      console.log(json ? JSON.stringify({ written: write, moves: plan.moves, emptied: plan.emptied, files }) : archiveText(plan, loaded.schema, write, lang));
      return 0;
    }
    default:
      console.error(`${t.unknownCommand(command)}\n\n${t.help}`);
      return 2;
  }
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
  console.error(e instanceof SchemaError ? e.message : `plancia: ${(e as Error).message}`);
  process.exitCode = 2;
}
