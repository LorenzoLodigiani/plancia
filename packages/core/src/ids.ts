import picomatch from "picomatch";
import type { FileEdit } from "./archive.ts";
import { readItems, type ParsedItem } from "./formats.ts";
import { parseMarkdown } from "./markdown.ts";
import { compile, type Schema, type TypeConfig } from "./schema.ts";
import type { Source } from "./source.ts";

/**
 * IDs for the items that have none (1.29): which ID each would get and the line that carries it. The agent
 * used to write them by hand; here the next free number and the place in the line are decided once, in code.
 * Only `lines` types: a table row or a record without ID is said, and left to whoever writes it.
 */

export interface IdProposal {
  type: string;
  id: string;
  path: string;
  line: number;
  title: string;
}

/** Why an item keeps no ID: no way to tell which prefix it takes, or no place in its line the pattern accepts. */
export type IdProblem = "no-scheme" | "by-hand";

export interface IdsPlan {
  proposals: IdProposal[];
  left: { type: string; path: string; line: number; title: string; problem: IdProblem }[];
  /** Items inside another item (a sub-step): they stay part of it, without an ID of their own. */
  nested: number;
  /** Types that are not `lines` and have items without ID: their IDs are written by hand. */
  others: { type: string; count: number }[];
  edits: FileEdit[];
}

export interface IdsOptions {
  /** Only these types. All of them when absent. */
  types?: string[];
  /** The prefix for the IDs of a type that has none yet and whose schema does not say one (`T` gives T1, T2…). */
  prefix?: string;
  /** IDs used elsewhere that a new one must not take: cited ones that match no item, gone on purpose. */
  taken?: Iterable<string>;
}

/** `T12` → `T`, 12; `1.4` → `1.`, 4; `ADR-007` → `ADR-`, 7 (width 3). */
export function splitId(id: string): { stem: string; n: number; width: number } | null {
  const m = /^(.*?)(\d+)$/.exec(id);
  return m ? { stem: m[1]!, n: Number(m[2]), width: m[2]!.length } : null;
}

/** The literal prefix of an ID's regular expression, when it has one: `T\d+` → `T`, `ADR-\d{3}` → `ADR-`. */
export function prefixOf(re: string | undefined): string | null {
  if (!re) return null;
  const m = /^(?:\\b)?([A-Za-z][A-Za-z_-]*)\\d/.exec(re);
  return m ? m[1]! : null;
}

/** The ID group of a `lines` pattern: `(?<id>T\d+)` → `T\d+`. */
function idGroup(pattern: string | undefined): string | undefined {
  return pattern ? /\(\?<id>((?:[^()\\]|\\.)*)\)/.exec(pattern)?.[1] : undefined;
}

const mostCommon = (xs: string[]): string | null => {
  const n = new Map<string, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
};

export async function planIds(source: Source, schema: Schema, options: IdsOptions = {}): Promise<IdsPlan> {
  const all = await source.list();
  const texts = new Map<string, string>();
  const read = async (p: string) => {
    if (!texts.has(p)) texts.set(p, await source.read(p));
    return texts.get(p)!;
  };

  // Every item of every type, as its file has it now: their IDs are taken, whatever the type.
  const byType = new Map<string, { cfg: TypeConfig; items: ParsedItem[] }>();
  const taken = new Set<string>(options.taken ?? []);
  for (const [type, cfg] of Object.entries(schema.types)) {
    if (cfg.format === "document") continue;
    const match = picomatch(cfg.source, { dot: true });
    const files = all.filter((f) => /\.md$/i.test(f) && (match(f) || f === cfg.archive));
    const items: ParsedItem[] = [];
    for (const p of files.sort()) {
      try {
        items.push(...readItems(type, cfg, p, parseMarkdown(await read(p))));
      } catch {
        continue; // a file that cannot be parsed: `check` names it (file-not-read)
      }
    }
    for (const o of items) if (o.id) taken.add(o.id);
    byType.set(type, { cfg, items });
  }

  const proposals: IdProposal[] = [];
  const left: IdsPlan["left"] = [];
  const others: IdsPlan["others"] = [];
  let nested = 0;
  const lines = new Map<string, string[]>();
  const next = new Map<string, number>();

  for (const [type, { cfg, items }] of byType) {
    if (options.types && !options.types.includes(type)) continue;
    if (cfg.registry) continue; // a registry's ID comes from the title
    const without = items.filter((o) => !o.id);
    if (!without.length) continue;
    if (cfg.format !== "lines") {
      if (cfg.format === "table") others.push({ type, count: without.length });
      continue;
    }
    const withId = items.filter((o) => o.id);
    const typeStems = [...new Set(withId.map((o) => splitId(o.id!)?.stem).filter((s): s is string => s !== undefined))];
    const fromSchema = prefixOf(cfg.id) ?? prefixOf(idGroup(cfg.pattern));

    for (const o of without) {
      // A sub-item belongs to the item that contains it: it is cited through that one.
      if (items.some((p) => p !== o && p.path === o.path && p.line < o.line && p.endLine >= o.line)) {
        nested++;
        continue;
      }
      const here = withId.filter((p) => p.path === o.path).map((p) => splitId(p.id!)?.stem).filter((s): s is string => s !== undefined);
      // Another file's prefix only when the type has one, and it is not a number of its own: phase 3 does not
      // take the `1.` of phase 1.
      const single = typeStems.length === 1 && !/\d/.test(typeStems[0]!) ? typeStems[0]! : null;
      const stem = mostCommon(here) ?? single ?? (typeStems.length === 0 ? fromSchema : null) ?? options.prefix ?? null;
      if (stem === null) {
        left.push({ type, path: o.path, line: o.line, title: o.title, problem: "no-scheme" });
        continue;
      }
      if (!next.has(stem)) {
        const same = [...taken].map(splitId).filter((s) => s !== null && s.stem === stem);
        next.set(stem, Math.max(0, ...same.map((s) => s!.n)) + 1);
      }
      const width = Math.max(1, ...[...taken].map(splitId).filter((s) => s !== null && s.stem === stem && s.width > String(s.n).length).map((s) => s!.width));
      const id = stem + String(next.get(stem)!).padStart(width, "0");

      const text = await read(o.path);
      if (!lines.has(o.path)) lines.set(o.path, text.split(/\r?\n/));
      const fileLines = lines.get(o.path)!;
      const sample = withId.find((p) => p.path === o.path) ?? withId[0];
      const sampleLine = sample ? ((await read(sample.path)).split(/\r?\n/)[sample.line - 1] ?? null) : null;
      const line = withIdIn(cfg, fileLines[o.line - 1] ?? "", id, sampleLine);
      if (line === null) {
        left.push({ type, path: o.path, line: o.line, title: o.title, problem: "by-hand" });
        continue;
      }
      fileLines[o.line - 1] = line;
      next.set(stem, next.get(stem)! + 1);
      taken.add(id);
      proposals.push({ type, id, path: o.path, line: o.line, title: o.title });
    }
  }

  const edits: FileEdit[] = [];
  for (const [p, ls] of lines) {
    const before = texts.get(p)!;
    const after = ls.join(before.includes("\r\n") ? "\r\n" : "\n");
    if (after !== before) edits.push({ path: p, before, after });
  }
  return { proposals, left, nested, others, edits };
}

/**
 * The line with the ID written where the pattern reads it, or null when no place works. The ID goes before
 * the title, separated as in a line of the same type that has one; otherwise the usual ways are tried. The
 * new line must read back as the same item with that ID, or it is not used.
 */
export function withIdIn(cfg: TypeConfig, line: string, id: string, sample: string | null): string | null {
  const re = compile(cfg.pattern!, "d");
  const m = re.exec(line);
  if (!m) return null;
  const groups = m.indices?.groups ?? {};
  const title = groups["title"] ?? groups["titolo"];
  const status = groups["status"] ?? groups["stato"];
  const before = statusOf(cfg, line);

  let at: number;
  if (title) at = title[0];
  else if (status) at = status[1] + (/^\s*/.exec(line.slice(status[1]))?.[0].length ?? 0);
  else at = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/.exec(line)?.[0].length ?? 0;

  const seps: string[] = [];
  const afterTitle: string[] = [];
  const asSample: string[] = [];
  if (sample) {
    const s = re.exec(sample)?.indices?.groups ?? {};
    const sid = s["id"];
    const st = s["title"] ?? s["titolo"];
    if (sid && st && sid[1] <= st[0]) {
      seps.push(sample.slice(sid[1], st[0]));
      // What lies between the field before the ID and the title, as the sample has it, replaces the same
      // stretch of the line: "- [ ] **T7** · Call" makes "- [ ] Pay" into "- [ ] **T8** · Pay".
      const prev = Object.entries(s)
        .filter(([k, span]) => span && k !== "id" && span[1] <= sid[0] && groups[k])
        .sort((a, b) => b[1]![1] - a[1]![1])[0];
      if (prev && title) asSample.push(line.slice(0, groups[prev[0]]![1]) + sample.slice(prev[1]![1], sid[0]) + id + sample.slice(sid[1], st[0]) + line.slice(title[0]));
    }
    // After the title, with what wraps it: "Call the miller (T1)".
    if (sid && st && sid[0] >= st[1]) afterTitle.push(sample.slice(st[1], sid[0]) + id + (/^[^\p{L}\p{N}\s]*/u.exec(sample.slice(sid[1]))?.[0] ?? ""));
  }
  seps.push(" ", " · ", ": ", " - ");
  afterTitle.push(` ${id}`, ` (${id})`);
  const tries = [...asSample, ...[...new Set(seps)].map((sep) => line.slice(0, at) + id + sep + line.slice(at))];
  if (title) for (const a of new Set(afterTitle)) tries.push(line.slice(0, title[1]) + a + line.slice(title[1]));

  const idRe = cfg.id ? compile(cfg.id) : null;
  const reads = (l: string, clean: boolean) => {
    const g = compile(cfg.pattern!).exec(l)?.groups;
    if (!g) return false;
    const got = g["id"] ?? idRe?.exec(l)?.[0];
    if (got !== id || statusOf(cfg, l) !== before) return false;
    const t = g["title"] ?? g["titolo"];
    return !clean || t === undefined || !t.includes(id);
  };
  // A title that keeps the ID inside it reads worse: only when nothing else works.
  return tries.find((l) => reads(l, true)) ?? tries.find((l) => reads(l, false)) ?? null;
}

function statusOf(cfg: TypeConfig, line: string): string | undefined {
  const g = compile(cfg.pattern!).exec(line)?.groups;
  return g?.["status"] ?? g?.["stato"];
}
