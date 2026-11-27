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
     * A registry (people, companies…): the ID, when missing, comes from the title ("Jane Doe" → `jane-doe`);
     * rows with the same title in different files are the same item; the title is cited by name in the text.
     */
    registry: z.boolean().optional(),
    /**
     * What this type counts as for the screens and the overview: `task`, `decision` or `blocker`.
     * By default the type name, if it is one of these ("house-task" with `role: task` counts as a task).
     */
    role: z.enum(ROLES).optional(),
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

const TOP: Record<string, string> = { progetto: "project", categoria: "category", indicizza: "index", escludi: "exclude", aree: "areas", tipi: "types", id_citabili: "citable_ids", viste: "views" };
const TYPE: Record<string, string> = { fonte: "source", formato: "format", etichetta: "label", plurale: "plural", modello: "pattern", stati: "statuses", campi: "fields", sezioni: "sections", titolo: "title_column", tabelle: "tables", stato_da: "status_from", registro: "registry", ruolo: "role" };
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
    }
  };
  check("citable_ids", schema.citable_ids);
  for (const [name, type] of Object.entries(schema.types)) {
    check(`types.${name}.pattern`, type.pattern);
    check(`types.${name}.id`, type.id);
    if (type.format === "lines" && !type.pattern) problems.push(`types.${name}: the lines format needs a pattern`);
  }
  if (problems.length) throw new SchemaError(problems);
  return schema;
}

/** Compiles a regular expression of the schema: with the `u` flag when possible, so `.` takes a whole emoji. */
export function compile(re: string, flags = ""): RegExp {
  try {
    return new RegExp(re, flags + "u");
  } catch {
    return new RegExp(re, flags);
  }
}
