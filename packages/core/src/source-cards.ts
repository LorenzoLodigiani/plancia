import path from "node:path/posix";
import picomatch from "picomatch";
import { stringify } from "yaml";
import { fieldKey } from "./formats.ts";
import type { Index, Item } from "./model.ts";
import type { Schema } from "./schema.ts";

/**
 * Sources (1.15): one card per external document (report, regulation, dataset, deck received), a
 * `file-per-record` type of the schema. The mechanical work of the `/source` skill lives here once: which
 * type holds the cards, the next free ID, duplicates by checksum, the quotes of a card found word for word in
 * the original, the index table of the folder's README. Reading the originals (checksum, text of a PDF) is
 * disk work, in `originals.ts`; everything here works on text.
 */

/** Type names read as the sources type when `--type` is not given. */
const SOURCE_TYPE_NAMES = ["source", "fonte"];

/** The text a card's `file` field holds for a confidential original kept out of the repo. */
const OUTSIDE = /^(outside|fuori)\b/i;

export interface SourceType {
  /** The type's name in the schema. */
  name: string;
  /** The folder of the cards (`sources`), from the type's first glob. */
  folder: string;
  /** The letters before the number of an ID (`S`, `FT`). */
  prefix: string;
  /** The type's globs, to check that a new card is read by it. */
  globs: string[];
}

/**
 * The type that holds the cards: the one named `name`, else a `file-per-record` type called `source` (or
 * `fonte`), else the only `file-per-record` type whose cards carry a `sha256`. Null when none is found.
 */
export function sourceType(schema: Schema, index: Index, name?: string): SourceType | null {
  const perRecord = Object.entries(schema.types).filter(([, t]) => t.format === "file-per-record");
  let found = name ? perRecord.find(([n]) => n === name) : perRecord.find(([n]) => SOURCE_TYPE_NAMES.includes(n));
  if (!found && !name) {
    const withSha = perRecord.filter(([n]) => index.items.some((i) => i.type === n && i.fields["sha256"] !== undefined));
    if (withSha.length === 1) found = withSha[0];
  }
  if (!found) return null;
  const [typeName, cfg] = found;
  const globs = Array.isArray(cfg.source) ? cfg.source : [cfg.source];
  const first = globs[0] ?? "";
  const folder = first.split("/").slice(0, -1).filter((p) => !/[*?[{]/.test(p)).join("/");
  const fromGlob = /^([A-Za-z]+)\*/.exec(first.split("/").pop() ?? "")?.[1];
  return { name: typeName, folder, prefix: fromGlob ?? commonPrefix(cards(index, typeName)) ?? "S", globs };
}

/** The cards of the type, by number of their ID. */
export function cards(index: Index, type: string): Item[] {
  return index.items.filter((i) => i.type === type).sort((a, b) => idNumber(a.id) - idNumber(b.id) || a.path.localeCompare(b.path));
}

const idNumber = (id: string | null) => Number(/(\d+)$/.exec(id ?? "")?.[1] ?? Number.MAX_SAFE_INTEGER);

function commonPrefix(items: Item[]): string | null {
  const counts = new Map<string, number>();
  for (const i of items) {
    const p = /^([A-Za-z]+)\d+$/.exec(i.id ?? "")?.[1];
    if (p) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** The next free ID: the highest number in use with the prefix, plus one. */
export function nextSourceId(index: Index, st: SourceType): string {
  const re = new RegExp(`^${st.prefix}(\\d+)$`);
  const used = index.items.filter((i) => i.type === st.name).map((i) => Number(re.exec(i.id ?? "")?.[1] ?? 0));
  return `${st.prefix}${Math.max(0, ...used) + 1}`;
}

/** The checksums a card declares (`sha256`, one or a list), as written. */
export function cardChecksums(item: Item): string[] {
  const v = item.fields["sha256"];
  return (Array.isArray(v) ? v : [v]).filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => s.trim().toLowerCase());
}

/** Cards that already declare this original: the first 12 characters of the checksum match. */
export function duplicatesOf(index: Index, st: SourceType, sha256: string): Item[] {
  const short = sha256.trim().toLowerCase().slice(0, 12);
  return cards(index, st.name).filter((c) => cardChecksums(c).some((s) => s.slice(0, 12) === short));
}

/**
 * The originals a card names in `file` (one or a list), as paths of the repo: written relative to the card,
 * or from the root when they start with `/`. `outside` is true when the card says the original is kept out of
 * the repo (`file: outside the repo`); `escaping` lists the paths that would leave it.
 */
export function cardOriginals(item: Item): { files: string[]; outside: boolean; escaping: string[] } {
  const v = item.fields["file"] ?? item.fields["files"];
  const listed = (Array.isArray(v) ? v : [v]).filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => s.trim());
  const outside = listed.some((s) => OUTSIDE.test(s));
  const files: string[] = [];
  const escaping: string[] = [];
  for (const f of listed.filter((s) => !OUTSIDE.test(s) && !/^[a-z]+:\/\//i.test(s))) {
    const rel = f.startsWith("/") ? path.normalize(f.slice(1)) : path.normalize(path.join(path.dirname(item.path), f));
    (rel.startsWith("..") ? escaping : files).push(rel);
  }
  return { files, outside, escaping };
}

// ---------------------------------------------------------------- quotes

export interface Quote {
  text: string;
  /** Line of the card where the quote starts. */
  line: number;
}

const QUOTE_PAIRS: [string, string][] = [
  ["“", "”"],
  ["«", "»"],
  ["„", "“"],
  ['"', '"'],
];

/**
 * The quotes of a card: text between quotation marks (“…”, «…», „…“, "…") in its body, out of the front
 * matter, code blocks and inline code. A straight-quoted text stays on one line; the others may span lines of
 * the same paragraph.
 */
export function quotesIn(card: string): Quote[] {
  const lines = card.split(/\r?\n/);
  let start = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
    if (end > 0) start = end + 1;
  }
  // Blank out what is not prose, keeping offsets and lines.
  let fence: string | null = null;
  const prose = lines.map((l, i) => {
    if (i < start) return "";
    const f = /^\s*(```+|~~~+)/.exec(l)?.[1];
    if (fence) {
      if (f && f[0] === fence[0] && f.length >= fence.length) fence = null;
      return "";
    }
    if (f) {
      fence = f;
      return "";
    }
    return l.replace(/(`+)[\s\S]*?\1/g, (m) => " ".repeat(m.length));
  });
  const text = prose.join("\n");
  const lineAt = (offset: number) => text.slice(0, offset).split("\n").length;
  const found: { at: number; text: string }[] = [];
  const taken: [number, number][] = [];
  for (const [open, close] of QUOTE_PAIRS) {
    const body = open === '"' ? `[^"\\n]` : `[^${escape(close)}${open === close ? "" : escape(open)}]`;
    const re = new RegExp(`${escape(open)}(${body}+?)${escape(close)}`, "g");
    for (const m of text.matchAll(re)) {
      const at = m.index ?? 0;
      const end = at + m[0].length;
      if (taken.some(([a, b]) => at < b && end > a)) continue;
      // A blank line inside is two paragraphs, not a quote.
      if (/\n\s*\n/.test(m[1]!)) continue;
      const q = m[1]!.replace(/\s+/g, " ").trim();
      if (q.length < 2) continue;
      taken.push([at, end]);
      found.push({ at, text: q });
    }
  }
  return found.sort((a, b) => a.at - b.at).map((f) => ({ text: f.text, line: lineAt(f.at) }));
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\\-]/g, "\\$&");

/**
 * The text as quotes are compared: compatibility forms (ligatures, wide characters, no-break spaces),
 * one kind of apostrophe, of quotation mark and of dash, `…` as three dots, no soft hyphens, single spaces.
 */
export function normalizeQuoteText(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/­/g, "")
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟«»″]/g, '"')
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

/** A word cut at the end of a line ("regio-\nnal") joined again. */
const dehyphenate = (s: string) => s.replace(/(\p{L})[-­]\s*\n\s*(\p{Ll})/gu, "$1$2");

/** An omission inside a quote: […], (…), [...], ... */
const OMISSION = /\s*(?:\[\s*(?:\.\.\.|…)\s*\]|\(\s*(?:\.\.\.|…)\s*\)|\.\.\.|…)\s*/;

export interface QuoteCheck extends Quote {
  /** `found` word for word; `case` found only ignoring case; `missing` not found. */
  result: "found" | "case" | "missing";
  /** The page of the original where it starts (1 is the first), when the text has pages. */
  page?: number;
  /** For a missing quote: its longest beginning that is in the original, if any. */
  upTo?: string;
}

/**
 * Looks for every quote in the text of the original, given by page (one entry for a text without pages).
 * Differences of typography do not count (see `normalizeQuoteText`), nor a word cut at the end of a line;
 * an omission marked inside the quote ([…], ...) splits it into parts found in order.
 */
export function checkQuotes(quotes: Quote[], pages: string[]): QuoteCheck[] {
  const variants = [pages, pages.map(dehyphenate)].map((ps) => {
    const starts: number[] = [];
    let text = "";
    for (const p of ps) {
      starts.push(text.length);
      text += `${normalizeQuoteText(p)} `;
    }
    return { text, lower: text.toLowerCase(), starts };
  });
  const pageOf = (starts: number[], at: number) => {
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1]! <= at) i++;
    return i + 1;
  };
  return quotes.map((q) => {
    const parts = normalizeQuoteText(q.text).split(OMISSION).map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return { ...q, result: "found" as const };
    for (const [result, lower] of [["found", false], ["case", true]] as const) {
      for (const v of variants) {
        const hay = lower ? v.lower : v.text;
        const at = findInOrder(hay, parts.map((p) => (lower ? p.toLowerCase() : p)));
        if (at !== null) return { ...q, result, ...(pages.length > 1 ? { page: pageOf(v.starts, at) } : {}) };
      }
    }
    const words = parts[0]!.split(" ");
    let best = 0;
    for (let n = 1; n <= words.length; n++) {
      const prefix = words.slice(0, n).join(" ");
      if (variants.some((v) => v.text.includes(prefix))) best = n;
      else break;
    }
    return { ...q, result: "missing" as const, ...(best >= 2 ? { upTo: words.slice(0, best).join(" ") } : {}) };
  });
}

/** Where the first part starts, when every part is found after the one before. */
function findInOrder(hay: string, parts: string[]): number | null {
  let from = 0;
  let first: number | null = null;
  for (const p of parts) {
    const at = hay.indexOf(p, from);
    if (at === -1) return null;
    first ??= at;
    from = at + p.length;
  }
  return first;
}

// ---------------------------------------------------------------- a new card

export interface NewCard {
  id: string;
  title: string;
  /** Paths of the originals relative to the repo; empty for one kept outside it. */
  files: string[];
  /** Full checksums of the originals, in the same order. */
  sha256: string[];
  /** Pages of the original (of the first, for several). */
  pages?: number | null;
  /** YYYY-MM-DD */
  added: string;
  status?: string;
  /** What to write in `file` when the original stays out of the repo. */
  outsideText?: string;
}

/** The card's file: `<folder>/<ID>-<short-name>.md`, the short name from the title. */
export function cardPath(st: SourceType, id: string, title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .split("-")
    .slice(0, 6)
    .join("-");
  return `${st.folder ? `${st.folder}/` : ""}${id}${slug ? `-${slug}` : ""}.md`;
}

/** Whether the type reads a file at this path (a new card must be found by the indexer). */
export const readByType = (st: SourceType, p: string) => st.globs.some((g) => picomatch(g, { dot: true })(p));

/** The field names of the template's card, when the repo has no card yet. */
const DEFAULT_FIELDS = ["id", "title", "type", "author", "date", "url", "file", "sha256", "pages", "authority", "status", "added"];

/**
 * The text of a new card: the front matter with what the command knows (ID, title, original, checksum,
 * pages, status, date added) and the other fields of the newest card left empty for the agent, then the
 * heading and the section headings of the newest card. The agent fills in the rest after reading.
 */
export function cardSkeleton(card: NewCard, cardFile: string, newest: { fields: Record<string, unknown>; text: string } | null): string {
  const keys = newest ? Object.keys(newest.fields) : DEFAULT_FIELDS;
  for (const k of ["id", "title", "file", "sha256", "status", "added"]) if (!keys.includes(k)) keys.push(k);
  if (card.pages && !keys.includes("pages")) keys.splice(keys.indexOf("sha256") + 1, 0, "pages");
  const folder = path.dirname(cardFile);
  const files = card.files.map((f) => path.relative(folder, f));
  const one = <T>(v: T[]): T | T[] => (v.length === 1 ? v[0]! : v);
  const known: Record<string, unknown> = {
    id: card.id,
    title: card.title,
    file: files.length ? one(files) : (card.outsideText ?? "outside the repo"),
    sha256: one(card.sha256.map((s) => s.slice(0, 12))),
    status: card.status ?? "to read",
    added: card.added,
    ...(card.pages ? { pages: card.pages } : {}),
  };
  const skipped = new Set(["superseded_by", "supersedes", "read"]);
  const front: Record<string, unknown> = {};
  for (const k of keys) {
    if (k in known) front[k] = known[k];
    else if (!skipped.has(k)) front[k] = "";
  }
  const headings = newest ? [...newest.text.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]!) : [];
  const body = [`# ${card.id} · ${card.title}`, ...headings.map((h) => `\n## ${h}\n`)].join("\n");
  return `---\n${stringify(front, { lineWidth: 0, defaultStringType: "PLAIN" }).replace(/: ""$/gm, ":").replace(/^(\w+): (\d{4}-\d{2}(?:-\d{2})?)$/gm, '$1: "$2"')}---\n\n${body}\n`;
}

// ---------------------------------------------------------------- the index of the folder

/**
 * The folder's README with its index table rewritten from the cards: the first table whose first column is
 * `ID`. Each other column shows the field of the same name (`Date` → `date`); the first column with no field
 * of that name shows the title. The ID links to the card. Null when the README has no such table.
 */
export function indexTable(readme: string, readmePath: string, items: Item[]): string | null {
  const lines = readme.split("\n");
  const head = lines.findIndex((l, i) => /^\s*\|\s*ID\s*\|/i.test(l) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? ""));
  if (head === -1) return null;
  const columns = splitRow(lines[head]!);
  let end = head + 2;
  while (end < lines.length && /^\s*\|/.test(lines[end]!)) end++;
  const known = new Set(items.flatMap((i) => Object.keys(i.fields).map(fieldKey)));
  const titleColumn = columns.findIndex((c, i) => i > 0 && !known.has(fieldKey(c)) && fieldKey(c) !== "status");
  const folder = path.dirname(readmePath);
  const rows = items.map((it) => {
    const cells = columns.map((c, i) => {
      if (i === 0) return it.id ? `[${it.id}](${path.relative(folder, it.path)})` : "";
      if (i === titleColumn) return it.title;
      const key = fieldKey(c);
      const v = key === "status" ? (it.status ?? it.fields["status"]) : Object.entries(it.fields).find(([k]) => fieldKey(k) === key)?.[1];
      return cellText(v);
    });
    return `| ${cells.map((c) => c.replace(/\|/g, "\\|")).join(" | ")} |`;
  });
  return [...lines.slice(0, head + 2), ...rows, ...lines.slice(end)].join("\n");
}

function splitRow(row: string): string[] {
  return row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
}

function cellText(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (Array.isArray(v)) return v.map(cellText).join(", ");
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).replace(/\s+/g, " ").trim();
}
