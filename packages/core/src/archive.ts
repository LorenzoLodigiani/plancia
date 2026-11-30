import path from "node:path/posix";
import picomatch from "picomatch";
import { statusKind, type StatusWords } from "./conventions.ts";
import { bareTitle, readItems, titleKey, type ParsedItem } from "./formats.ts";
import { parseMarkdown, type ParsedMarkdown } from "./markdown.ts";
import { compile, type Schema, type TypeConfig } from "./schema.ts";
import type { Source } from "./source.ts";

/**
 * The archive of done items (`archive` in a `lines` type): a done item leaves its file, with its sub-items,
 * and goes to the archive under a heading equal to the title of the file it left. Whoever opens a phase reads
 * only what is left to do, and the indexer still knows the phase of every archived item (`home`).
 * The rule lives here once: the CLI applies it (`plancia archive`), the indexer reports what is left to move.
 */

/** An item that leaves its file. */
export interface ArchiveMove {
  type: string;
  id: string | null;
  title: string;
  from: string;
  /** Its first line in `from`, before the move. */
  line: number;
  to: string;
  /** The heading of the archive it goes under. */
  section: string;
}

/** A file to write: `before` is null when it does not exist yet. */
export interface FileEdit {
  path: string;
  before: string | null;
  after: string;
}

export interface ArchivePlan {
  moves: ArchiveMove[];
  /** Files that had done items moved and have nothing open left: their Status section needs rewriting. */
  emptied: { type: string; path: string }[];
  edits: FileEdit[];
}

export interface ArchiveOptions {
  /** The title of an archive file that does not exist yet, from the plural label of the type. */
  title?: (label: string) => string;
}

/**
 * The done items that go to the archive: those not contained in another item of the file (a done sub-step
 * stays with its step until the step is done too).
 */
export function doneToArchive(items: ParsedItem[], words?: StatusWords): ParsedItem[] {
  return items.filter((o) => {
    if (o.status === null || statusKind(o.status, words) !== "done") return false;
    return !items.some((x) => x !== o && x.line < o.line && o.line <= x.endLine && x.indent < o.indent);
  });
}

/** The files of a type the archive takes items from: its sources that the indexer reads, the archive excluded. */
export function archivedFiles(all: string[], schema: Schema, cfg: TypeConfig): string[] {
  const included = picomatch(schema.index, { dot: true });
  const excluded = picomatch(schema.exclude, { dot: true });
  const source = picomatch(cfg.source, { dot: true });
  return all
    .filter((p) => /\.md$/i.test(p) && included(p) && !excluded(p) && source(p) && p !== cfg.archive)
    .sort(byNumber);
}

const collator = new Intl.Collator("en", { numeric: true });
/** phase-2 before phase-10, 1.2 before 1.10, AL1 before AL10. */
const byNumber = (a: string, b: string) => collator.compare(a, b);

/**
 * The section that says where a file stands (`status_section`): its first line and its size in bytes,
 * up to the next heading of the same level or higher. Null when the file has none.
 */
export function statusSection(content: string, parsed: Pick<ParsedMarkdown, "headings">, names: string[]): { line: number; bytes: number } | null {
  const keys = names.map(titleKey);
  const i = parsed.headings.findIndex((h) => h.level > 1 && keys.some((k) => titleKey(h.text).startsWith(k)));
  if (i < 0) return null;
  const h = parsed.headings[i]!;
  const next = parsed.headings.slice(i + 1).find((x) => x.level <= h.level);
  const lines = content.split("\n").slice(h.line, next ? next.line - 1 : undefined);
  return { line: h.line, bytes: Buffer.byteLength(lines.join("\n").trim()) };
}

/** Relative links of a line that moves from one folder to another: they keep pointing to the same file. */
export function moveLinks(line: string, from: string, to: string): string {
  if (from === to) return line;
  return line.replace(/(\[[^\]]*\]\()((?:[^()\s]|\([^()\s]*\))+)(\))/g, (all, open: string, target: string, close: string) => {
    const [file = "", ...anchor] = target.split("#");
    if (!file || /^[a-z][a-z0-9+.-]*:/i.test(file) || file.startsWith("/")) return all;
    let moved = path.relative(to, path.normalize(path.join(from, file))) || ".";
    if (file.endsWith("/") && !moved.endsWith("/")) moved += "/";
    return open + [moved, ...anchor].join("#") + close;
  });
}

/** Computes the moves of every type with an archive, as file edits. Reads through the source, writes nothing. */
export async function planArchive(source: Source, schema: Schema, options: ArchiveOptions = {}): Promise<ArchivePlan> {
  const all = await source.list();
  const texts = new Map<string, string | null>();
  const originals = new Map<string, string | null>();
  const read = async (p: string): Promise<string | null> => {
    if (!texts.has(p)) {
      let t: string | null = null;
      if (all.includes(p)) t = await source.read(p);
      texts.set(p, t);
      originals.set(p, t);
    }
    return texts.get(p)!;
  };

  const moves: ArchiveMove[] = [];
  const emptied: ArchivePlan["emptied"] = [];
  for (const [type, cfg] of Object.entries(schema.types)) {
    if (cfg.format !== "lines" || !cfg.archive) continue;
    const archive = cfg.archive;
    const files = archivedFiles(all, schema, cfg);
    const incoming = new Map<string, Incoming>();
    // The title of every file of the type, by its position: the order of the sections of the archive.
    const titles = new Map<string, number>();
    for (const [n, file] of files.entries()) {
      const text = (await read(file))!;
      const parsed = parseMarkdown(text);
      const section = bareTitle(parsed.title ?? path.basename(file, ".md"));
      if (!titles.has(titleKey(section))) titles.set(titleKey(section), n);
      const items = readItems(type, cfg, file, parsed);
      const done = doneToArchive(items, schema.status_words);
      if (!done.length) continue;
      const lines = text.split("\n");
      const gone = new Set<number>();
      const blocks: string[][] = [];
      for (const o of done) {
        const block: string[] = [];
        for (let i = o.line - 1; i < o.endLine; i++) {
          gone.add(i);
          if (lines[i]!.trim()) block.push(moveLinks(lines[i]!, path.dirname(file), path.dirname(archive)));
        }
        blocks.push(block);
        moves.push({ type, id: o.id, title: o.title, from: file, line: o.line, to: archive, section });
      }
      const after = withoutLines(lines, gone);
      texts.set(file, after);
      const left = readItems(type, cfg, file, parseMarkdown(after));
      if (!left.some((o) => o.status === null || statusKind(o.status, schema.status_words) !== "done")) emptied.push({ type, path: file });
      const key = titleKey(section);
      incoming.set(key, { file, name: section, blocks: [...(incoming.get(key)?.blocks ?? []), ...blocks] });
    }
    if (!incoming.size) continue;
    const label = cfg.plural ?? cfg.label ?? type;
    const title = options.title?.(label) ?? `${label} · archive`;
    texts.set(archive, intoArchive((await read(archive)) ?? `# ${title}\n`, incoming, cfg, titles));
  }

  const edits: FileEdit[] = [];
  for (const [p, after] of texts) {
    const before = originals.get(p) ?? null;
    if (after !== null && after !== before) edits.push({ path: p, before, after });
  }
  return { moves, emptied, edits };
}

/** The lines of a file without the ones that left, and without the empty lines their leaving doubled. */
function withoutLines(lines: string[], gone: Set<number>): string {
  const out: string[] = [];
  let cut = false;
  lines.forEach((l, i) => {
    if (gone.has(i)) {
      cut = true;
      return;
    }
    if (!l.trim()) {
      if (cut && out.length && !out[out.length - 1]!.trim()) return;
    } else cut = false;
    out.push(l);
  });
  return out.join("\n");
}

interface Section {
  name: string | null;
  lines: string[];
}

interface Incoming {
  file: string;
  /** The heading of the section, as the title of the file reads. */
  name: string;
  blocks: string[][];
}

/**
 * Adds the incoming blocks to the archive, each under the section of its file. A section that receives items
 * is written again: free text first, then the items in ID order (the same ID twice: the one that arrives wins),
 * then those without ID. A new section goes in the order of the files; the other sections stay as they are.
 */
function intoArchive(text: string, incoming: Map<string, Incoming>, cfg: TypeConfig, titles: Map<string, number>): string {
  const sections: Section[] = [{ name: null, lines: [] }];
  for (const l of text.replace(/\n+$/, "").split("\n")) {
    const h = /^##\s+(.+?)\s*#*\s*$/.exec(l);
    if (h) sections.push({ name: h[1]!, lines: [l] });
    else sections[sections.length - 1]!.lines.push(l);
  }
  // Where a section stands among the files of the type; one that matches no file does not move anything.
  const rank = (s: Section) => (s.name === null ? -1 : (titles.get(titleKey(s.name)) ?? -1));

  for (const [key, { name, blocks }] of incoming) {
    let s = sections.find((x) => x.name !== null && titleKey(x.name) === key);
    if (!s) {
      s = { name, lines: [`## ${name}`] };
      const mine = titles.get(key) ?? Infinity;
      const at = sections.findIndex((x) => rank(x) > mine);
      if (at < 0) sections.push(s);
      else sections.splice(at, 0, s);
    }
    s.lines = rewrite(s, blocks, cfg);
  }

  const out: string[] = [];
  sections.forEach((s, i) => {
    if (i > 0 && out.length && out[out.length - 1]!.trim()) out.push("");
    out.push(...s.lines);
  });
  while (out.length && !out[out.length - 1]!.trim()) out.pop();
  return `${out.join("\n")}\n`;
}

function rewrite(s: Section, incoming: string[][], cfg: TypeConfig): string[] {
  const re = compile(cfg.pattern!);
  const idRe = cfg.id ? compile(cfg.id) : null;
  const idOf = (line: string) => {
    const m = re.exec(line);
    if (!m) return undefined;
    const id = m.groups?.id ?? m.groups?.ID;
    return id?.trim() || idRe?.exec(line)?.[0] || null;
  };
  const free: string[] = [];
  const blocks: { id: string | null; lines: string[] }[] = [];
  for (const l of s.lines.slice(1)) {
    if (!l.trim()) continue;
    const id = /^\S/.test(l) ? idOf(l) : undefined;
    if (id !== undefined) blocks.push({ id, lines: [l] });
    else if (blocks.length) blocks[blocks.length - 1]!.lines.push(l);
    else free.push(l);
  }
  for (const b of incoming) blocks.push({ id: idOf(b[0]!) ?? null, lines: b });
  const byId = new Map<string, string[]>();
  const without: string[][] = [];
  for (const b of blocks) {
    if (b.id) byId.set(b.id, b.lines);
    else without.push(b.lines);
  }
  const sorted = [...byId.keys()].sort(byNumber).map((k) => byId.get(k)!);
  return [s.lines[0]!, "", ...free, ...(free.length ? [""] : []), ...[...sorted, ...without].flat(), ""];
}
