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
  /** Done items that take open sub-items with them to the archive: said, so nothing open leaves unseen. */
  openInside?: { id: string | null; title: string; open: number }[];
  /** Files that had done items moved and have nothing open left: their Status section needs rewriting. */
  emptied: { type: string; path: string }[];
  edits: FileEdit[];
}

export interface ArchiveOptions {
  /** The title of an archive file that does not exist yet, from the plural label of the type. */
  title?: (label: string) => string;
  /** Only these types (the post-edit hook moves only those with `auto_archive`, D43). All of them when absent. */
  types?: string[];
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
  // Inline code is an example, not a link: only the text between code spans is rewritten.
  return line
    .split(/(`+[^`]*`+)/)
    .map((part, i) => (i % 2 ? part : moveIn(part, from, to)))
    .join("");
}

function moveIn(text: string, from: string, to: string): string {
  // A reference definition, `[r]: ./b.md "title"`, is a link too.
  const def = /^(\s{0,3}\[[^\]]+\]:\s*)(<[^<>\n]*>|\S+)(.*)$/.exec(text);
  if (def) return def[1] + moveTarget(def[2]!, from, to) + def[3];
  // `[t](path)`, `[t](<path with spaces>)`, either with a title, and a label holding an image: `[![i](i.png)](b.md)`.
  return text.replace(/(\[((?:[^[\]]|\[[^\]]*\])*)\]\(\s*)(<[^<>\n]*>|(?:[^()\s<>]|\([^()\s]*\))+)((?:\s+(?:"[^"]*"|'[^']*'|\([^()]*\)))?\s*\))/g, (_all, open: string, label: string, raw: string, close: string) => {
    const inner = label.includes("](") ? moveIn(label, from, to) : label;
    return open.replace(label, inner) + moveTarget(raw, from, to) + close;
  });
}

/** One link target, rewritten for the new folder: kept as written when it is an address or an anchor. */
function moveTarget(raw: string, from: string, to: string): string {
  const angled = raw.startsWith("<");
  const target = angled ? raw.slice(1, -1) : raw;
  const [file = "", ...anchor] = target.split("#");
  if (!file || /^[a-z][a-z0-9+.-]*:/i.test(file) || file.startsWith("/")) return raw;
  let plain = file;
  try {
    plain = decodeURI(file);
  } catch {
    // a lone `%`: kept as written
  }
  let moved = path.relative(to, path.normalize(path.join(from, plain))) || ".";
  if (file.endsWith("/") && !moved.endsWith("/")) moved += "/";
  // Written with `%20`, it stays encoded; written plainly, it stays plain.
  const out = [plain !== file ? encodeURI(moved) : moved, ...anchor].join("#");
  return angled ? `<${out}>` : out;
}

/** Computes the moves of every type with an archive, as file edits. Reads through the source, writes nothing. */
export async function planArchive(source: Source, schema: Schema, options: ArchiveOptions = {}): Promise<ArchivePlan> {
  const all = await source.list();
  // Texts are worked on with \n and written back with the line ending of their file (1.24).
  const texts = new Map<string, string | null>();
  const originals = new Map<string, string | null>();
  const eols = new Map<string, string>();
  const read = async (p: string): Promise<string | null> => {
    if (!texts.has(p)) {
      let t: string | null = null;
      if (all.includes(p)) t = await source.read(p);
      else {
        // Not in the list is not "does not exist": the schema can exclude the archive's folder, and on macOS
        // or Windows the case or the accents of the path can differ from the disk. A file there is read, never
        // overwritten as if it were new (1.28).
        try {
          t = await source.read(p);
        } catch {
          t = null;
        }
      }
      originals.set(p, t);
      if (t !== null && t.includes("\r\n")) eols.set(p, "\r\n");
      texts.set(p, t === null ? null : t.replace(/\r\n/g, "\n"));
    }
    return texts.get(p)!;
  };

  const moves: ArchiveMove[] = [];
  const emptied: ArchivePlan["emptied"] = [];
  const receivers = new Set<string>();
  const openInside: NonNullable<ArchivePlan["openInside"]> = [];
  for (const [type, cfg] of Object.entries(schema.types)) {
    if (cfg.format !== "lines" || !cfg.archive || (options.types && !options.types.includes(type))) continue;
    const archive = cfg.archive;
    const files = archivedFiles(all, schema, cfg);
    const incoming = new Map<string, Incoming>();
    // The title of every file of the type, by its position: the order of the sections of the archive.
    const titles = new Map<string, number>();
    for (const [n, file] of files.entries()) {
      const text = (await read(file))!;
      let parsed: ParsedMarkdown;
      try {
        parsed = parseMarkdown(text);
      } catch {
        continue; // a file that cannot be parsed moves nothing; `check` names it (file-not-read)
      }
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
          block.push(moveLinks(lines[i]!, path.dirname(file), path.dirname(archive)));
        }
        // Empty lines inside the block stay (a code block keeps its own); those at its end do not.
        while (block.length > 1 && !block[block.length - 1]!.trim()) block.pop();
        // An item indented under a bullet that is not an item would become code at the top of the archive:
        // the block loses the indentation of its first line, its own lines keep theirs relative to it (1.28).
        const cut = /^[ \t]*/.exec(block[0]!)![0];
        blocks.push(block.map((l) => (l.startsWith(cut) ? l.slice(cut.length) : l.trimStart())));
        const open = items.filter((x) => x !== o && x.line > o.line && x.line <= o.endLine && x.status !== null && statusKind(x.status, schema.status_words) !== "done");
        if (open.length) openInside.push({ id: o.id, title: o.title, open: open.length });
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
    const existing = await read(archive);
    if (existing === null) eols.set(archive, eols.get([...incoming.values()][0]!.file) ?? "\n");
    texts.set(archive, intoArchive(existing ?? `# ${title}\n`, incoming, cfg, titles));
    receivers.add(archive);
  }

  // The files that receive lines are written first: if a write fails halfway, a line is in two files, never in none.
  const edits: FileEdit[] = [];
  for (const [p, text] of texts) {
    const before = originals.get(p) ?? null;
    const after = text === null ? null : text.replace(/\n/g, eols.get(p) ?? "\n");
    if (after !== null && after !== before) edits.push({ path: p, before, after });
  }
  edits.sort((a, b) => Number(receivers.has(b.path)) - Number(receivers.has(a.path)));
  return { moves, emptied, edits, ...(openInside.length ? { openInside } : {}) };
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
 * Adds the incoming blocks to the archive, each under the section of its file. What a section already holds
 * is never moved or dropped (free text, subheadings, code written by hand stay where they are): each block
 * goes after the last item whose ID comes before its own, or after the last item when it has no ID. A block
 * equal to one already there is not added twice; the same ID with another text is added too, as a newer
 * version, so nothing is lost (1.24). A new section goes in the order of the files.
 */
function intoArchive(text: string, incoming: Map<string, Incoming>, cfg: TypeConfig, titles: Map<string, number>): string {
  const sections: Section[] = [{ name: null, lines: [] }];
  let fence: string | null = null;
  for (const l of text.replace(/\n+$/, "").split("\n")) {
    const f = /^\s*(`{3,}|~{3,})/.exec(l)?.[1];
    if (f && (fence === null || (f[0] === fence[0] && f.length >= fence.length))) fence = fence === null ? f : null;
    const h = fence === null && !f ? /^##\s+(.+?)\s*#*\s*$/.exec(l) : null;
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
    s.lines = insertBlocks(s.lines, blocks, cfg);
  }

  const out: string[] = [];
  sections.forEach((s, i) => {
    while (s.lines.length > 1 && !s.lines[s.lines.length - 1]!.trim()) s.lines.pop();
    if (i > 0 && out.length && out[out.length - 1]!.trim()) out.push("");
    out.push(...s.lines);
  });
  while (out.length && !out[out.length - 1]!.trim()) out.pop();
  return `${out.join("\n")}\n`;
}

/** The items already in a section: where each starts and ends, and its ID. Lines inside code blocks are not items. */
function itemsOf(lines: string[], idOf: (l: string) => string | null | undefined): { id: string | null; start: number; end: number }[] {
  const found: { id: string | null; start: number; end: number; indent: number }[] = [];
  let fence: string | null = null;
  let open: (typeof found)[number] | null = null;
  const indent = (l: string) => /^[ \t]*/.exec(l)![0].replace(/\t/g, "    ").length;
  lines.forEach((l, i) => {
    const f = /^\s*(`{3,}|~{3,})/.exec(l)?.[1];
    if (fence !== null) {
      if (f && f[0] === fence[0] && f.length >= fence.length) fence = null;
      if (open) open.end = i;
      return;
    }
    if (f) {
      fence = f;
      if (open && indent(l) > open.indent) open.end = i;
      else open = null;
      return;
    }
    if (!l.trim()) return;
    if (open && indent(l) > open.indent && !/^#{1,6}\s/.test(l)) {
      open.end = i;
      return;
    }
    const id = i > 0 ? idOf(l) : undefined;
    open = id === undefined ? null : { id, start: i, end: i, indent: indent(l) };
    if (open) found.push(open);
  });
  return found;
}

function insertBlocks(section: string[], incoming: string[][], cfg: TypeConfig): string[] {
  const re = compile(cfg.pattern!);
  const idRe = cfg.id ? compile(cfg.id) : null;
  const idOf = (line: string) => {
    const m = re.exec(line);
    if (!m) return undefined;
    const id = m.groups?.id ?? m.groups?.ID;
    return id?.trim() || idRe?.exec(line)?.[0] || null;
  };
  let lines = [...section];
  for (const block of incoming) {
    const items = itemsOf(lines, idOf);
    const same = (it: { start: number; end: number }) => lines.slice(it.start, it.end + 1).join("\n").trimEnd() === block.join("\n").trimEnd();
    if (items.some(same)) continue;
    const id = idOf(block[0]!) ?? null;
    const withId = items.filter((it) => it.id !== null);
    const prev = id === null ? undefined : withId.filter((it) => byNumber(it.id!, id) <= 0).pop();
    const next = id === null ? undefined : withId.find((it) => byNumber(it.id!, id) > 0);
    let at: number;
    if (prev) at = prev.end + 1;
    else if (next) at = next.start;
    else if (items.length) at = items[items.length - 1]!.end + 1;
    else {
      // A section with no items yet: after its free text, one empty line between.
      while (lines.length > 1 && !lines[lines.length - 1]!.trim()) lines.pop();
      lines.push("");
      at = lines.length;
    }
    lines = [...lines.slice(0, at), ...block, ...lines.slice(at)];
  }
  return lines;
}
