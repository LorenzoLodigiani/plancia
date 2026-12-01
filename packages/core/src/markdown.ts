import type { Nodes, Root, Table as MdTable } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { parse as parseYaml } from "yaml";
import { findWikilinks, type Wikilink } from "./wikilinks.ts";

export interface Heading {
  level: number;
  text: string;
  line: number;
}

/**
 * A group of the document: a heading, or a top-level paragraph that starts in bold
 * ("**Sales map** (…)"), which in many files works as a small title above a list.
 */
export interface Group {
  text: string;
  line: number;
  /** 1-6 for headings, 7 for bold paragraphs. */
  level: number;
}

export interface MdLink {
  url: string;
  text: string;
  line: number;
}

export interface Table {
  line: number;
  /** The text of the nearest heading above the table, if any. */
  section: string | null;
  columns: string[];
  rows: { cells: string[]; line: number }[];
}

export interface ParsedMarkdown {
  frontMatter: Record<string, unknown> | null;
  /** The front matter as written, without its `---` lines: what YAML turned into a number (`id: 1.10`). */
  frontMatterText: string | null;
  /** Error reading the YAML front matter, if any. */
  yamlError: string | null;
  title: string | null;
  headings: Heading[];
  /** Headings and bold paragraphs, in line order: the section of every item. */
  groups: Group[];
  links: MdLink[];
  /** `[[Note]]` links, in the text and in the front matter (Obsidian's properties), outside code. */
  wikilinks: Wikilink[];
  tables: Table[];
  /** The lines of the file, with code blocks and front matter blanked: the base for citations and lines. */
  textLines: string[];
  /** The code blocks, blanked in `textLines`: first and last line, and the column they start at (1 = no indent). */
  code: { line: number; endLine: number; column: number }[];
}

const YAML_RE = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

export function parseMarkdown(input: string): ParsedMarkdown {
  // A byte order mark before `---` would hide the whole front matter.
  const text = input.replace(/^\uFEFF/, "");
  let frontMatter: Record<string, unknown> | null = null;
  let yamlError: string | null = null;
  let body = text;

  const m = YAML_RE.exec(text);
  if (m) {
    try {
      const v = parseYaml(m[1] ?? "");
      if (v && typeof v === "object" && !Array.isArray(v)) frontMatter = v as Record<string, unknown>;
    } catch (e) {
      yamlError = (e as Error).message;
    }
    // The front matter becomes blank lines: line numbers stay those of the file.
    body = "\n".repeat((m[0].match(/\n/g) ?? []).length) + text.slice(m[0].length);
  }

  const tree: Root = fromMarkdown(body, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });

  const headings: Heading[] = [];
  const links: MdLink[] = [];
  const tables: Table[] = [];
  const code: ParsedMarkdown["code"] = [];

  // Top-level nodes come in order: the last heading seen is the current section.
  let section: string | null = null;
  const visit = (n: Nodes) => {
    const line = n.position?.start.line ?? 0;
    switch (n.type) {
      case "heading":
        section = textOf(n);
        headings.push({ level: n.depth, text: section, line });
        break;
      case "link":
        links.push({ url: n.url, text: textOf(n), line });
        break;
      case "definition":
        links.push({ url: n.url, text: n.label ?? n.identifier, line });
        break;
      case "code":
        code.push({ line, endLine: n.position?.end.line ?? line, column: n.position?.start.column ?? 1 });
        return;
      case "table":
        tables.push(readTable(n, section));
        break;
    }
    if ("children" in n) for (const c of n.children) visit(c as Nodes);
  };
  visit(tree);

  const groups: Group[] = [...headings];
  for (const n of tree.children) {
    if (n.type !== "paragraph" || n.children[0]?.type !== "strong") continue;
    const t = textOf(n.children[0]).replace(/[:.]$/, "").trim();
    if (t) groups.push({ text: t, line: n.position?.start.line ?? 0, level: 7 });
  }
  groups.sort((a, b) => a.line - b.line);

  const textLines = body.split(/\r?\n/);
  for (const c of code) for (let i = c.line; i <= c.endLine; i++) textLines[i - 1] = "";
  const front = m ? (m[0].match(/\n/g) ?? []).length : 0;
  const frontLines = front ? text.split(/\r?\n/, front) : [];
  const wikilinks = findWikilinks(textLines.map((l, i) => (i < front ? (frontLines[i] ?? "") : l)));

  const h1 = headings.find((h) => h.level === 1);
  const yamlTitle = frontMatter?.["title"] ?? frontMatter?.["titolo"];
  return {
    frontMatter,
    frontMatterText: m ? (m[1] ?? "") : null,
    yamlError,
    title: typeof yamlTitle === "string" ? yamlTitle : (h1?.text ?? null),
    headings,
    groups,
    links,
    wikilinks,
    tables,
    textLines,
    code,
  };
}

function readTable(t: MdTable, section: string | null): Table {
  const [head, ...body] = t.children;
  return {
    line: t.position?.start.line ?? 0,
    section,
    columns: head ? head.children.map(textOf) : [],
    rows: body.map((r) => ({ cells: r.children.map(textOf), line: r.position?.start.line ?? 0 })),
  };
}

/** The nearest group above a line, the document title excluded. */
export function sectionOf(parsed: Pick<ParsedMarkdown, "groups">, line: number): string | null {
  let found: string | null = null;
  for (const g of parsed.groups) {
    if (g.line >= line) break;
    if (g.level > 1) found = g.text;
  }
  return found;
}

/** The visible text of a node, without Markdown syntax. */
export function textOf(n: Nodes): string {
  if (n.type === "text" || n.type === "inlineCode") return n.value;
  if (n.type === "break") return " ";
  if ("children" in n) return (n.children as Nodes[]).map(textOf).join("").trim();
  return "";
}
