import { field } from "./conventions.ts";
import { sectionOf, type ParsedMarkdown } from "./markdown.ts";
import type { Item } from "./model.ts";
import { compile, type TypeConfig } from "./schema.ts";

/** An item read from a file, before the index gives it its final key. */
export type ParsedItem = Omit<Item, "key" | "area"> & {
  /** Indentation of the line (`lines` only): tells which item contains another. */
  indent: number;
};

/** Named groups and front-matter fields with a meaning, in English and in Italian (older schemas). */
const STATUS = ["status", "stato"];
const TITLE = ["title", "titolo"];

export function readItems(type: string, cfg: TypeConfig, path: string, parsed: ParsedMarkdown): ParsedItem[] {
  switch (cfg.format) {
    case "lines":
      return readLines(type, cfg, path, parsed);
    case "table":
      return readTables(type, cfg, path, parsed);
    case "file-per-record":
      return [readRecord(type, cfg, path, parsed)];
    case "document":
      return [];
  }
}

// ---------------------------------------------------------------- lines

function readLines(type: string, cfg: TypeConfig, path: string, parsed: ParsedMarkdown): ParsedItem[] {
  const re = compile(cfg.pattern!);
  const idRe = cfg.id ? compile(cfg.id) : null;
  const lines = parsed.textLines;
  const found: ParsedItem[] = [];

  lines.forEach((text, i) => {
    const m = re.exec(text);
    if (!m) return;
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(m.groups ?? {})) {
      if (v === undefined) continue;
      // The status is kept raw: in `- [ ]` the space is the value "to do".
      if (STATUS.includes(k)) fields[k] = v;
      else if (v.trim() !== "") fields[k] = v.trim();
    }
    const id = typeof fields["id"] === "string" ? fields["id"] : (idRe?.exec(text)?.[0] ?? null);
    const title = field(fields, ...TITLE);
    found.push({
      type,
      id,
      title: typeof title === "string" ? title : text.trim(),
      status: statusFrom(field(fields, ...STATUS), cfg),
      fields,
      path,
      line: i + 1,
      endLine: i + 1,
      section: sectionOf(parsed, i + 1),
      indent: indentOf(text),
    });
  });

  // An item extends over the lines below it (its sub-items) up to the first non-empty line
  // with equal or smaller indentation, or a heading.
  // A code block indented under the item is part of it, though its lines are blanked (1.24).
  const codeAt = new Map(parsed.code.map((c) => [c.line, c]));
  for (const o of found) {
    let end = o.line;
    for (let j = o.line; j < lines.length; j++) {
      const l = lines[j] ?? "";
      const block = codeAt.get(j + 1);
      if (block) {
        if (block.column - 1 <= o.indent) break;
        end = block.endLine;
        j = block.endLine - 1;
        continue;
      }
      if (l.trim() === "") continue;
      if (indentOf(l) <= o.indent || /^#{1,6}\s/.test(l)) break;
      end = j + 1;
    }
    o.endLine = end;
  }
  return found;
}

function indentOf(line: string): number {
  const m = /^[ \t]*/.exec(line)?.[0] ?? "";
  return m.replace(/\t/g, "    ").length;
}

// ---------------------------------------------------------------- table

/**
 * The tables of a file that belong to a type, each with the status its section gives: under the declared
 * headings (`tables`, `sections`) and with the title column, when the type names one.
 */
export function matchingTables(cfg: TypeConfig, parsed: ParsedMarkdown): { table: ParsedMarkdown["tables"][number]; sectionStatus: string | null }[] {
  const sections = cfg.sections ? Object.entries(cfg.sections).map(([k, v]) => [normalize(k), v] as const) : null;
  const titleColumn = cfg.title_column ? fieldKey(cfg.title_column) : null;
  const only = cfg.tables?.map(normalize);
  const out: { table: ParsedMarkdown["tables"][number]; sectionStatus: string | null }[] = [];
  for (const t of parsed.tables) {
    if (only && !only.some((k) => withoutSymbols(normalize(t.section ?? "")).startsWith(k))) continue;
    // A table without the title column is not of this type (a summary in the same file, for example).
    if (titleColumn && !t.columns.map(fieldKey).includes(titleColumn)) continue;
    let sectionStatus: string | null = null;
    if (sections) {
      const s = withoutSymbols(normalize(t.section ?? ""));
      const hit = sections.find(([k]) => s.startsWith(k));
      if (!hit) continue;
      sectionStatus = hit[1];
    }
    out.push({ table: t, sectionStatus });
  }
  return out;
}

function readTables(type: string, cfg: TypeConfig, path: string, parsed: ParsedMarkdown): ParsedItem[] {
  const idRe = cfg.id ? compile(cfg.id) : null;
  const titleColumn = cfg.title_column ? fieldKey(cfg.title_column) : null;
  const statusColumns = cfg.status_from ? [fieldKey(cfg.status_from)] : STATUS;
  const found: ParsedItem[] = [];

  for (const { table: t, sectionStatus } of matchingTables(cfg, parsed)) {
    const columns = t.columns.map(fieldKey);
    for (const r of t.rows) {
      const fields: Record<string, unknown> = {};
      columns.forEach((c, i) => {
        const v = r.cells[i]?.trim();
        if (c && v) fields[c] = v;
      });
      const first = r.cells[0]?.trim() ?? "";
      const id = idRe ? idOfRow(r.cells, idRe) : null;
      let title = titleColumn ? fields[titleColumn] : undefined;
      if (typeof title !== "string") {
        title = r.cells.map((c) => c.trim()).find((c) => c && c !== id && !looksLikeDate(c)) ?? first;
      }
      found.push({
        type,
        id,
        title: title as string,
        status: statusFrom(field(fields, ...statusColumns), cfg) ?? sectionStatus,
        fields,
        path,
        line: r.line,
        endLine: r.line,
        section: t.section,
        indent: 0,
      });
    }
  }
  return found;
}

/**
 * The ID of a row: in the first cell, or at the start of another cell
 * ("| 2026-11-10 | D1: the minimum contract… |"). An ID cited in the middle of the text does not count.
 */
function idOfRow(cells: string[], idRe: RegExp): string | null {
  const first = idRe.exec(cells[0]?.trim() ?? "");
  if (first) return first[0];
  const after = idRe.flags.includes("u") ? "(?![\\p{L}\\p{N}])" : "(?![A-Za-z0-9])";
  const start = new RegExp(`^(?:${idRe.source})${after}`, idRe.flags);
  for (const c of cells.slice(1)) {
    const m = start.exec(c.trim());
    if (m) return m[0];
  }
  return null;
}

function looksLikeDate(c: string): boolean {
  return c.length <= 24 && /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(\/\d{2,4})?/.test(c);
}

// ---------------------------------------------------------------- file-per-record

function readRecord(type: string, cfg: TypeConfig, path: string, parsed: ParsedMarkdown): ParsedItem {
  const fields = { ...(parsed.frontMatter ?? {}) };
  const fileName = path.split("/").pop()!.replace(/\.md$/i, "");
  const title = [fields["name"], fields["title"], fields["nome"], fields["titolo"], parsed.title].find((v) => typeof v === "string" && v.trim());
  const fromName = cfg.id_from_name ? compile(cfg.id_from_name).exec(fileName) : null;
  const named = fromName ? (fromName.groups?.["id"] ?? fromName[1] ?? fromName[0]) : null;
  const rawStatus = cfg.status_from ? fields[cfg.status_from] : field(fields, ...STATUS);
  return {
    type,
    id: recordId(fields["id"], parsed.frontMatterText) ?? (named ? `${cfg.id_prefix ?? ""}${named}` : null),
    title: (title as string | undefined) ?? fileName,
    status: statusFrom(rawStatus ?? (cfg.status_heading ? underHeading(parsed, cfg.status_heading) : undefined), cfg),
    fields,
    path,
    line: 1,
    endLine: Math.max(1, parsed.textLines.length),
    section: null,
    indent: 0,
  };
}

/** The first line of text under a heading ("## Status" then "Accepted"), without Markdown marks. */
function underHeading(parsed: ParsedMarkdown, names: string[]): string | undefined {
  const keys = names.map((n) => normalize(n));
  const i = parsed.headings.findIndex((h) => keys.some((k) => normalize(h.text).startsWith(k)));
  if (i < 0) return undefined;
  const h = parsed.headings[i]!;
  const end = parsed.headings[i + 1]?.line ?? parsed.textLines.length + 1;
  for (let l = h.line; l < end - 1; l++) {
    const text = plainText(parsed.textLines[l] ?? "").replace(/^[-*+>]\s*/, "").trim();
    if (text) return text;
  }
  return undefined;
}

/**
 * The ID of a record from its front matter. YAML reads `id: 1.10` as the number 1.1: the text as written
 * wins. A list or a map is not an ID.
 */
function recordId(value: unknown, text: string | null): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value !== "number" && typeof value !== "bigint") return null;
  const written = text ? /^id:[ \t]*([^\s#'"]+)[ \t]*(?:#.*)?$/m.exec(text)?.[1] : undefined;
  return written ?? String(value);
}

// ---------------------------------------------------------------- lines out of format

/**
 * The start of a `lines` pattern, up to the end of its status group: `^- \[(?<status>.)\]` from the whole
 * task pattern. A line that matches it looks like an item of the type.
 */
export function patternStart(pattern: string): RegExp | null {
  const m = /\(\?<(?:status|stato)>/.exec(pattern);
  if (!m) return null;
  let depth = 0;
  let j = m.index;
  while (j < pattern.length) {
    const ch = pattern[j]!;
    if (ch === "\\") {
      j += 2;
      continue;
    }
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    j++;
    if (depth === 0) break;
  }
  try {
    return compile(pattern.slice(0, j));
  } catch {
    return null;
  }
}

/**
 * The lines of a file that look like an item of one of its `lines` types (they match the start of the
 * pattern) but match none of the whole patterns: the indexer does not see them. One file can be the source
 * of several types (an archive of done steps), so a line is in format when any of them reads it.
 */
export function linesOutOfFormat(cfgs: { name: string; cfg: TypeConfig }[], parsed: ParsedMarkdown): { type: string; lines: number[] }[] {
  const whole = cfgs.filter((c) => c.cfg.pattern).map((c) => compile(c.cfg.pattern!));
  const out: { type: string; lines: number[] }[] = [];
  for (const { name, cfg } of cfgs) {
    const start = cfg.pattern ? patternStart(cfg.pattern) : null;
    if (!start) continue;
    const lines: number[] = [];
    parsed.textLines.forEach((text, i) => {
      if (start.test(text) && !whole.some((re) => re.test(text))) lines.push(i + 1);
    });
    if (lines.length) out.push({ type: name, lines });
  }
  return out;
}

// ---------------------------------------------------------------- shared

function statusFrom(raw: unknown, cfg: TypeConfig): string | null {
  if (raw === undefined || raw === null || typeof raw === "object" || typeof raw === "function") return null;
  const s = String(raw);
  // Own keys only: a status named `constructor` or `toString` is a word, not a property of every object.
  const map = cfg.statuses ?? {};
  const hit = Object.hasOwn(map, s) ? map[s] : Object.hasOwn(map, s.trim()) ? map[s.trim()] : undefined;
  return hit ?? s.trim();
}

/** "Why" → "why", "Start date" → "start_date", "Perché" → "perche". */
export function fieldKey(s: string): string {
  return normalize(s).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

/** Headings can start with an emoji ("⛔ Needs you"): skip it. */
const withoutSymbols = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "");

/** The text of a cell without Markdown syntax: `[Name](url)` → "Name", no asterisks or backticks. */
export function plainText(s: string): string {
  return s
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Jane Doe" → "jane-doe": the ID of a registry row that has none. */
export function idFromTitle(title: string): string {
  return normalize(plainText(title))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * The title of a file as a section of an archive: without Markdown and without the status that some files
 * carry at the end ("Phase 1 · Website — 🟡" → "Phase 1 · Website").
 */
export function bareTitle(s: string): string {
  return plainText(s).replace(/\s*[—–-]\s*[\p{Extended_Pictographic}⬜✅⛔️]+\s*$/u, "");
}

/** Two titles are the same section when they match without Markdown, status, case and accents. */
export const titleKey = (s: string) => normalize(bareTitle(s));

export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
