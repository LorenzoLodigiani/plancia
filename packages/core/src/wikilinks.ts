import path from "node:path";

/**
 * Wikilinks, as Obsidian and other note apps write them: `[[Note]]`, `[[folder/Note]]`, `[[Note#Heading]]`,
 * `[[Note|shown text]]`, `![[image.png]]` (an embed). A note is found by its name, not by a path relative to
 * the file: the repo is a vault. A wikilink that leads nowhere is not broken: in a vault it is a note not
 * written yet, so it gives no relation and no problem.
 */
export interface Wikilink {
  /** The note as written: a name, a path from the root, or `./`, `../` from the file. Empty for `[[#Heading]]`. */
  target: string;
  /** The heading after `#`, without a block reference (`#^id`). */
  heading: string | null;
  alias: string | null;
  embed: boolean;
  /** 1-based line, and where the match starts in it. */
  line: number;
  index: number;
  length: number;
}

const WIKILINK_RE = /(!?)\[\[([^[\]\n|]*?)(?:\|([^[\]\n]*))?\]\]/g;

/** The wikilinks of the lines, outside inline code. Lines of code blocks must already be blank. */
export function findWikilinks(lines: string[]): Wikilink[] {
  const out: Wikilink[] = [];
  lines.forEach((text, i) => {
    if (!text.includes("[[")) return;
    for (const m of text.matchAll(WIKILINK_RE)) {
      const at = m.index ?? 0;
      if (inInlineCode(text, at) || text[at - 1] === "\\") continue;
      // In a table the pipe is escaped: `[[Note\|alias]]`.
      const raw = m[2]!.replace(/\\$/, "");
      const hash = raw.indexOf("#");
      const target = (hash < 0 ? raw : raw.slice(0, hash)).trim();
      const heading = hash < 0 ? null : raw.slice(hash + 1).trim();
      if (!target && !heading) continue;
      out.push({
        target,
        heading: heading && !heading.startsWith("^") ? heading : null,
        alias: m[3]?.trim() || null,
        embed: m[1] === "!",
        line: i + 1,
        index: at,
        length: m[0].length,
      });
    }
  });
  return out;
}

const inInlineCode = (line: string, index: number) => (line.slice(0, index).match(/`/g) ?? []).length % 2 === 1;

const MD = /\.md$/i;
const stem = (p: string) => p.replace(MD, "").toLowerCase();

/**
 * Finds the file a wikilink names among the repo's files, as a note app does: by name, ignoring case and the
 * `.md` extension; a path narrows it (`[[work/Plan]]`), `./` and `../` start from the file. When several files
 * have the name, the one in the linking file's folder wins, then the shortest path. Null when none matches.
 */
export function wikiResolver(files: Iterable<string>): (from: string, target: string) => string | null {
  const byName = new Map<string, string[]>();
  const all = new Set<string>();
  for (const f of files) {
    all.add(f);
    const name = path.posix.basename(stem(f));
    byName.set(name, [...(byName.get(name) ?? []), f]);
  }
  return (from, target) => {
    let t = target.trim().replace(/^\/+/, "");
    if (!t) return null;
    if (t.startsWith("./") || t.startsWith("../")) {
      const joined = path.posix.normalize(path.posix.join(path.posix.dirname(from), t));
      if (joined.startsWith("../")) return null;
      t = joined;
    }
    const want = stem(t);
    const candidates = (byName.get(path.posix.basename(want)) ?? []).filter((f) => {
      const s = stem(f);
      return s === want || s.endsWith(`/${want}`);
    });
    // `[[report.pdf]]` names the file itself; `[[Plan]]` names Plan.md, not a Plan.pdf next to it.
    const exact = candidates.filter((f) => f.toLowerCase() === t.toLowerCase() || f.toLowerCase().endsWith(`/${t.toLowerCase()}`));
    const pool = exact.length ? exact : candidates.filter((f) => MD.test(f));
    if (pool.length === 0) return all.has(t) ? t : null;
    const dir = path.posix.dirname(from);
    const near = pool.filter((f) => path.posix.dirname(f) === dir);
    const choice = near.length ? near : pool;
    return [...choice].sort((a, b) => a.length - b.length || a.localeCompare(b))[0]!;
  };
}

/**
 * The text with its wikilinks written as Markdown links to the files they resolve to (from the root, `/path`),
 * for a renderer that knows only Markdown. `slug` turns a heading into its anchor. A wikilink that resolves to
 * nothing keeps its text, as a link to the name, so the renderer shows it as a file outside the index.
 */
export function wikilinksToMarkdown(
  text: string,
  links: Wikilink[],
  from: string,
  resolve: (from: string, target: string) => string | null,
  slug: (heading: string) => string = (h) => h,
): string {
  if (links.length === 0) return text;
  const lines = text.split("\n");
  // From the last match back, so the indexes of the earlier ones stay valid.
  for (const w of [...links].sort((a, b) => b.line - a.line || b.index - a.index)) {
    const l = lines[w.line - 1];
    if (l === undefined) continue;
    const shown = (w.alias ?? ([w.target, w.heading].filter(Boolean).join(" › ") || "")).replace(/[[\]]/g, "");
    const anchor = w.heading ? `#${slug(w.heading)}` : "";
    const file = w.target ? resolve(from, w.target) : from;
    const href = file ? `/${file}${anchor}` : `${w.target}${anchor}`;
    const md = `${w.embed && !file?.match(MD) ? "!" : ""}[${shown}](<${href}>)`;
    lines[w.line - 1] = l.slice(0, w.index) + md + l.slice(w.index + w.length);
  }
  return lines.join("\n");
}
