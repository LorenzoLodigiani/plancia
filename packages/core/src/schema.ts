import picomatch from "picomatch";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { ROLES } from "./conventions.ts";

/**
 * `.plancia/schema.yaml`: everything specific to a project lives here, nothing in the code.
 * Schemas written with the earlier Italian keys (`tipi`, `fonte`, `formato: righe`…) are still accepted.
 */

const globs = z.union([z.string(), z.array(z.string())]).transform((v) => (Array.isArray(v) ? v : [v]));

export const FORMATS = ["file-per-record", "lines", "table", "document"] as const;
export type Format = (typeof FORMATS)[number];

const TypeSchema = z
  .object({
    /** Globs of the files that hold items of this type. */
    source: globs,
    format: z.enum(FORMATS),
    /** How to call it on screen ("Business task"); the type name by default. */
    label: z.string().min(1).optional(),
    /** The plural of the label, when different. */
    plural: z.string().min(1).optional(),
    /** `lines`: regular expression with named groups (id, status, title and any other field). */
    pattern: z.string().optional(),
    /** Map from the raw status value (for example "~") to the status name ("in progress"). */
    statuses: z.record(z.string(), z.string()).optional(),
    /** Regular expression of the ID; in `table` it is looked for in the first cell of the row. */
    id: z.string().optional(),
    /** `file-per-record`: the fields expected in the YAML front matter (the others are read anyway). */
    fields: z.array(z.string()).optional(),
    /** `table`: only the tables under these headings; the value is the status of the items in that section. */
    sections: z.record(z.string(), z.string()).optional(),
    /** `table`: the column used as title. By default the first column that is neither an ID nor a date. */
    title_column: z.string().optional(),
    /** `table`: only the tables under these headings (start of the text, case and accents ignored). */
    tables: globs.optional(),
    /** `table` and `file-per-record`: the column or field the status is read from, if not called "status". */
    status_from: z.string().optional(),
    /**
     * `file-per-record` without an `id` in the front matter: a regular expression on the file name (no `.md`)
     * whose first group, or group `id`, is the ID, after `id_prefix`. ADRs: `'^(\d+)-'` and `ADR-` make
     * `0007-postgres.md` the item `ADR-0007`.
     */
    id_from_name: z.string().optional(),
    id_prefix: z.string().optional(),
    /** `file-per-record` without a status in the front matter: the first line under this heading ("Status", as ADRs write it). */
    status_heading: globs.optional(),
    /**
     * A registry (people, companies…): the ID, when missing, comes from the title ("Jane Doe" → `jane-doe`);
     * rows with the same title in different files are the same item; the title is cited by name in the text.
     */
    registry: z.boolean().optional(),
    /**
     * What this type counts as for the screens and the overview: `task`, `decision` or `blocker`.
     * By default the type name, if it is one of these ("house-task" with `role: task` counts as a task).
     */
    role: z.enum(ROLES).optional(),
    /**
     * `lines`: the file where the done items go, each under a heading equal to the title of the file it
     * left (`plancia archive`). It is read as a source of the type even when `source` does not list it.
     */
    archive: z.string().min(1).optional(),
    /**
     * `lines` with an `archive`: the plugin's post-edit hook moves the done items there by itself (D43).
     * Without it nothing moves until `plancia archive --write`, and a done item outside is only a note.
     */
    auto_archive: z.boolean().optional(),
    /**
     * The heading of the section that says where a file of this type stands ("Status"): it is rewritten,
     * not lengthened. Several names are accepted (`[Status, Stato]`).
     */
    status_section: globs.optional(),
    /** The size beyond which that section is reported as too long, in KB. Not checked when absent. */
    status_max_kb: z.number().positive().optional(),
  })
  .strict();

const ViewSchema = z.object({
  name: z.string().min(1),
  /**
   * `kanban`: columns by field. `roadmap`: one file per phase, steps grouped by section.
   * `registry`: a page of its own (people, companies…), with search, filters and a table. `table` comes later.
   */
  type: z.enum(["kanban", "table", "roadmap", "registry"]).default("kanban"),
  /** The item types the view shows. */
  of: globs,
  /** Filter: `field~text` (contains, also inside a list) or `field=value` (equal). */
  where: z.string().optional(),
  /** The field that makes the columns; the status by default. */
  columns: z.string().default("status"),
  /** `registry`: the fields shown as columns, in order. By default the first ones of the registry. */
  fields: z.array(z.string()).optional(),
  /** `registry`: the fields to filter by. By default those with few distinct values. */
  filters: z.array(z.string()).optional(),
});

export const PlanciaSchema = z
  .object({
    project: z.string().min(1),
    /** Groups projects in the overview ("business", "personal"…): free text. */
    category: z.string().min(1).optional(),
    index: globs.default(["**/*.md"]),
    exclude: globs.default([]),
    areas: z.record(z.string(), globs).default({}),
    types: z.record(z.string(), TypeSchema).default({}),
    /** Regular expression of the IDs that can be cited in the text; group 1, if present, is the ID. */
    citable_ids: z.string().optional(),
    /**
     * The project's own status names, added to the built-in ones: which count as done, in progress, blocked
     * or open (`status_words: { done: [shipped], in_progress: [review] }`). Everything else is "to do".
     */
    status_words: z
      .object({ done: z.array(z.string()), in_progress: z.array(z.string()), blocked: z.array(z.string()), open: z.array(z.string()) })
      .partial()
      .strict()
      .optional(),
    views: z.array(ViewSchema).default([]),
    /** Where the log of a day goes, with `YYYY`, `MM` and `DD` for the date: `log/YYYY-MM-DD.md`. */
    log: z.string().min(1).optional(),
  })
  .strict();

export type Schema = z.infer<typeof PlanciaSchema>;
export type TypeConfig = z.infer<typeof TypeSchema>;

export class SchemaError extends Error {
  constructor(public readonly problems: string[]) {
    super(`invalid schema.yaml:\n- ${problems.join("\n- ")}`);
  }
}

// ---------------------------------------------------------------- Italian keys (schemas written before 0.1)

const TOP: Record<string, string> = { diario: "log", progetto: "project", categoria: "category", indicizza: "index", escludi: "exclude", aree: "areas", tipi: "types", id_citabili: "citable_ids", viste: "views" };
const TYPE: Record<string, string> = { fonte: "source", formato: "format", etichetta: "label", plurale: "plural", modello: "pattern", stati: "statuses", campi: "fields", sezioni: "sections", titolo: "title_column", tabelle: "tables", stato_da: "status_from", registro: "registry", ruolo: "role", archivio: "archive", sezione_stato: "status_section", stato_max_kb: "status_max_kb" };
const VIEW: Record<string, string> = { nome: "name", tipo: "type", di: "of", dove: "where", colonne: "columns", campi: "fields", filtri: "filters" };
const VALUES: Record<string, string> = { righe: "lines", tabella: "table", documento: "document", registro: "registry", decisione: "decision", bloccante: "blocker" };

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
function rename(o: unknown, keys: Record<string, string>, values: string[] = []): unknown {
  if (!isObject(o)) return o;
  return Object.fromEntries(
    Object.entries(o).map(([k, v]) => {
      const key = keys[k] ?? k;
      return [key, values.includes(key) && typeof v === "string" ? (VALUES[v] ?? v) : v];
    }),
  );
}

/** Translates the Italian keys of an older schema; English keys pass through unchanged. */
export function normalizeSchema(raw: unknown): unknown {
  const top = rename(raw, TOP);
  if (!isObject(top)) return top;
  if (isObject(top.types)) top.types = Object.fromEntries(Object.entries(top.types).map(([n, t]) => [n, rename(t, TYPE, ["format", "role"])]));
  if (Array.isArray(top.views)) top.views = top.views.map((v) => rename(v, VIEW, ["type"]));
  return top;
}

// ---------------------------------------------------------------- parse

/** Reads and validates the schema. Also checks that the regular expressions compile. */
export function parseSchema(text: string): Schema {
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (e) {
    throw new SchemaError([`YAML not readable: ${(e as Error).message}`]);
  }
  const result = PlanciaSchema.safeParse(normalizeSchema(raw));
  if (!result.success) {
    throw new SchemaError(result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`));
  }
  const schema = result.data;
  const problems: string[] = [];
  const check = (where: string, re: string | undefined) => {
    if (re === undefined) return;
    try {
      compile(re);
    } catch (e) {
      problems.push(`${where}: invalid regular expression (${(e as Error).message})`);
      return;
    }
    const nested = nestedRepetition(re);
    if (nested) problems.push(`${where}: \`${nested}\` repeats a repetition, which can take minutes on one long line; start the group with a fixed character (\`(?:\\.\\d+)+\`) or drop one repetition`);
  };
  check("citable_ids", schema.citable_ids);
  for (const [name, type] of Object.entries(schema.types)) {
    check(`types.${name}.pattern`, type.pattern);
    check(`types.${name}.id`, type.id);
    check(`types.${name}.id_from_name`, type.id_from_name);
    if (type.format === "lines" && !type.pattern) problems.push(`types.${name}: the lines format needs a pattern`);
    if (type.auto_archive && type.archive === undefined) problems.push(`types.${name}.auto_archive: needs an archive`);
    if (type.archive !== undefined) {
      // `./done.md` and `done.md` are one file: compared as written, the archive would archive itself.
      if (!repoPathProblem(type.archive)) type.archive = type.archive.split(/[\\/]+/).filter((x) => x && x !== ".").join("/");
      if (type.format !== "lines") problems.push(`types.${name}.archive: only the lines format has an archive`);
      const unsafe = repoPathProblem(type.archive);
      if (unsafe) problems.push(`types.${name}.archive: ${unsafe}`);
      else if (/[*?[\]{}]/.test(type.archive)) problems.push(`types.${name}.archive: one file, not a glob`);
      // The archive is a source of the type: the items in it keep being read (and keep their phase, see `home`).
      else if (!type.source.some((g) => picomatch(g, { dot: true })(type.archive!))) type.source.push(type.archive);
    }
  }
  if (schema.log !== undefined && !["YYYY", "MM", "DD"].every((k) => schema.log!.includes(k))) {
    problems.push("log: the path needs YYYY, MM and DD for the date (log/YYYY-MM-DD.md)");
  }
  const logUnsafe = schema.log === undefined ? null : repoPathProblem(schema.log);
  if (logUnsafe) problems.push(`log: ${logUnsafe}`);
  if (problems.length) throw new SchemaError(problems);
  return schema;
}

/**
 * A group repeated many times (`+`, `*`, `{n,}`, `{n,m}` with m over 5) that itself holds a repetition, where
 * nothing pins each round: `(a+)+`, `(.*)*`, `(\w+\s?)+`, `(a\w*)+`. Those can backtrack exponentially on a line
 * that almost matches, and the server indexes the patterns of every linked repo. A round is pinned by a fixed
 * character that none of the group's repeated parts can match: `(?:\.\d+)+` (a dot, never a digit) and
 * `(?:\s+#\w+)*` (a `#`, never a space or a word character) are allowed. Returns the group, or null.
 * Alternations that overlap (`(a|aa)+`) are not caught: the schema guide says so.
 */
export function nestedRepetition(re: string): string | null {
  for (const g of groups(re)) {
    if (!repeated(re, g.end + 1)) continue;
    const body = re.slice(g.start + 1, g.end).replace(/^\?(?::|<[^>]+>|=|!|<=|<!)/, "");
    const atoms = atomsOf(body);
    const loops = atoms.filter((a) => a.repeated);
    if (!loops.length) continue;
    // Pins only count where the body has no alternation of its own: `(a|b+)+` has no fixed character.
    const pins = depthZeroBar(body) ? [] : atoms.filter((a) => !a.repeated && !a.optional && a.literal !== null).map((a) => a.literal!);
    if (!pins.some((c) => loops.every((l) => !l.matches(c)))) return re.slice(g.start, g.end + 2 + quantifierLength(re, g.end + 1) - 1);
  }
  return null;
}

/** Every group of a pattern, with its brackets, outside character classes and escapes. */
function groups(re: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  const open: number[] = [];
  let inClass = false;
  for (let i = 0; i < re.length; i++) {
    const ch = re[i]!;
    if (ch === "\\") {
      i++;
      continue;
    }
    if (inClass) {
      if (ch === "]") inClass = false;
    } else if (ch === "[") inClass = true;
    else if (ch === "(") open.push(i);
    else if (ch === ")" && open.length) out.push({ start: open.pop()!, end: i });
  }
  return out;
}

function quantifierLength(re: string, i: number): number {
  const m = /^(?:[*+?]|\{\d*(?:,\d*)?\})\??/.exec(re.slice(i));
  return m ? m[0].length : 0;
}

/** Whether what follows position `i` repeats many times. */
function repeated(re: string, i: number): boolean {
  const q = /^(?:([*+])|\{(\d+)(?:(,)(\d*))?\})/.exec(re.slice(i));
  if (!q) return false;
  if (q[1]) return true;
  if (!q[3]) return Number(q[2]) > 5;
  return q[4] === "" || Number(q[4]) > 5;
}

function depthZeroBar(body: string): boolean {
  let depth = 0;
  let inClass = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (ch === "\\") {
      i++;
      continue;
    }
    if (inClass) {
      if (ch === "]") inClass = false;
    } else if (ch === "[") inClass = true;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "|" && depth === 0) return true;
  }
  return false;
}

interface Atom {
  repeated: boolean;
  optional: boolean;
  /** The one character it matches, when it is a fixed character. */
  literal: string | null;
  matches: (c: string) => boolean;
}

/** The atoms of a body at its top level; a nested group is one atom that may match anything. */
function atomsOf(body: string): Atom[] {
  const out: Atom[] = [];
  for (let i = 0; i < body.length; ) {
    const ch = body[i]!;
    let end = i + 1;
    let literal: string | null = null;
    let matches: (c: string) => boolean = () => true;
    if (ch === "\\") {
      const e = body[i + 1] ?? "";
      end = i + 2;
      const classes: Record<string, RegExp> = { d: /\d/, w: /\w/, s: /\s/ };
      const lower = e.toLowerCase();
      if (classes[lower]) {
        const cls = classes[lower]!;
        matches = e === lower ? (c) => cls.test(c) : (c) => !cls.test(c);
      } else if (/[bB]/.test(e)) {
        matches = () => false; // a word boundary matches no character
      } else if (/[pPu0-9xck]/.test(e)) {
        matches = () => true;
      } else {
        literal = e;
        matches = (c) => c === e;
      }
    } else if (ch === "[") {
      let j = i + 1;
      if (body[j] === "^") j++;
      if (body[j] === "]") j++;
      while (j < body.length && body[j] !== "]") j += body[j] === "\\" ? 2 : 1;
      end = j + 1;
      const cls = body.slice(i, end);
      try {
        const r = new RegExp(cls, "u");
        matches = (c) => r.test(c);
      } catch {
        matches = () => true;
      }
    } else if (ch === "(") {
      let depth = 0;
      let j = i;
      for (; j < body.length; j++) {
        if (body[j] === "\\") {
          j++;
          continue;
        }
        if (body[j] === "(") depth++;
        else if (body[j] === ")" && --depth === 0) break;
      }
      end = j + 1;
      // A group inside counts as repeated when it holds a repetition, even unquantified: `((a+)b)+`.
      const inner = body.slice(i + 1, j);
      if (/(?:^|[^\\])[*+]|\{\d*,/.test(inner)) {
        const q = quantifierLength(body, end);
        out.push({ repeated: true, optional: false, literal: null, matches: () => true });
        i = end + q;
        continue;
      }
    } else if (ch === ".") {
      matches = (c) => c !== "\n";
    } else if (ch === "^" || ch === "$" || ch === "|") {
      i++;
      continue;
    } else {
      literal = ch;
      matches = (c) => c === ch;
    }
    const q = /^(?:([*+])|(\?)|\{(\d*)(,?)(\d*)\})\??/.exec(body.slice(end));
    const repeatedAtom = !!q && (!!q[1] || (q[3] !== undefined && (q[4] === "," || Number(q[3]) > 1)));
    const optional = !!q && (!!q[2] || q[1] === "*" || q[3] === "0");
    out.push({ repeated: repeatedAtom, optional, literal, matches });
    i = end + (q ? q[0].length : 0);
  }
  return out;
}

/** Compiles a regular expression of the schema: with the `u` flag when possible, so `.` takes a whole emoji. */
export function compile(re: string, flags = ""): RegExp {
  try {
    return new RegExp(re, flags + "u");
  } catch {
    return new RegExp(re, flags);
  }
}

// ---------------------------------------------------------------- log

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The path of the log of a day (`2026-11-30`), or null when the schema declares no log. */
export function logPath(schema: Pick<Schema, "log">, date: string): string | null {
  const m = DATE_RE.exec(date);
  if (!schema.log || !m) return null;
  return schema.log.replace(/YYYY/g, m[1]!).replace(/MM/g, m[2]!).replace(/DD/g, m[3]!);
}

/** The day a path is the log of (`2026-11-30`), or null when it is not a log of the schema. */
export function logDate(schema: Pick<Schema, "log">, path: string): string | null {
  if (!schema.log) return null;
  const re = schema.log
    .split(/(YYYY|MM|DD)/)
    .map((part) => (part === "YYYY" ? "(?<y>\\d{4})" : part === "MM" ? "(?<m>\\d{2})" : part === "DD" ? "(?<d>\\d{2})" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("");
  const g = new RegExp(`^${re}$`).exec(path)?.groups;
  return g ? `${g.y}-${g.m}-${g.d}` : null;
}

/**
 * Why a path the schema names for writing is not a file of this repo, or null when it is. The CLI writes
 * the archive the schema declares: a repo someone else wrote must not make it write outside itself
 * (`../.zshrc`, `/etc/…`) or into git's own folder.
 */
export function repoPathProblem(p: string): string | null {
  if (!p.trim()) return "a file, not an empty path";
  if (/[\u0000-\u001f]/.test(p)) return "a path without control characters";
  if (p.startsWith("/") || p.startsWith("\\") || /^[A-Za-z]:/.test(p)) return "a path inside the repo, not an absolute one";
  const parts = p.split(/[\\/]+/);
  if (parts.includes("..")) return "a path inside the repo, without ..";
  // Windows reads `.git.`, `.git ` and the short name `GIT~1` as `.git`.
  if (parts.some((s) => s.toLowerCase().replace(/[. ]+$/, "") === ".git" || /^git~\d+$/i.test(s))) return "a path outside .git/";
  return null;
}
