import path from "node:path/posix";
import picomatch from "picomatch";
import { doneToArchive, statusSection } from "./archive.ts";
import { field, ROLES, statusKind, type Role } from "./conventions.ts";
import { idFromTitle, linesOutOfFormat, matchingTables, plainText, readItems, titleKey, type ParsedItem } from "./formats.ts";
import { parseMarkdown, type ParsedMarkdown } from "./markdown.ts";
import { diagnostic } from "./messages.ts";
import { isMirrorPath } from "./mirror.ts";
import { INDEX_FORMAT, type Diagnostic, type Document, type Index, type Item, type Location, type Relation } from "./model.ts";
import { compile, logDate, type Schema, type TypeConfig } from "./schema.ts";
import { summarize } from "./summary.ts";
import type { Source } from "./source.ts";
import { wikiResolver } from "./wikilinks.ts";
import { renderRollups, rollupBlocks } from "./rollup.ts";
import { doneStatus, isClosingPath, parseClosings } from "./closing.ts";

const MARKDOWN = /\.md$/i;

/** Rough estimate: a token is about 3.5 characters of prose. Enough to compare weights. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 3.5);

/** Tells whether a whole folder can be skipped, given the exclude globs. Used by `localSource`. */
export function pruner(schema: Schema): (folder: string) => boolean {
  const excluded = picomatch(schema.exclude, { dot: true });
  return (folder) => excluded(`${folder}/__plancia__`) && excluded(`${folder}/x/__plancia__.md`);
}

/**
 * Reads the repo and builds the index from scratch. The one implementation: the GitHub App on the server,
 * the CLI and the web app all use it.
 */
export async function buildIndex(source: Source, schema: Schema): Promise<Index> {
  const diagnostics: Diagnostic[] = [];
  const all = await source.list();
  const existing = new Set(all);
  const folders = new Set<string>();
  for (const p of all) for (let d = path.dirname(p); d !== "."; d = path.dirname(d)) folders.add(d);

  const included = picomatch(schema.index, { dot: true });
  const excluded = picomatch(schema.exclude, { dot: true });
  const paths = all.filter((p) => MARKDOWN.test(p) && included(p) && !excluded(p));
  const indexed = new Set(paths);

  const areas = Object.entries(schema.areas).map(([name, g]) => [name, picomatch(g, { dot: true })] as const);
  const areaOf = (p: string) => areas.find(([, m]) => m(p))?.[0] ?? null;

  const types = Object.entries(schema.types).map(([name, cfg]) => ({ name, cfg, source: picomatch(cfg.source, { dot: true }) }));
  for (const t of types) {
    const inRepo = all.filter((p) => t.source(p));
    if (inRepo.length === 0) {
      // A folder that fills up over time (`sources/*.md` in a new repo) is fine; a named file that is missing
      // is a path to fix, so it stays a problem.
      // The archive does not count: `plancia archive` creates it with the first done item.
      const fillsUp = t.cfg.source.filter((g) => g !== t.cfg.archive).every((g) => picomatch.scan(g).isGlob);
      diagnostics.push(diagnostic({ level: fillsUp ? "info" : "warning", code: "empty-source", params: { type: t.name, source: t.cfg.source.join(", ") } }));
    } else if (!inRepo.some((p) => indexed.has(p))) {
      diagnostics.push(diagnostic({ level: "warning", code: "source-not-indexed", params: { type: t.name } }));
    }
  }

  // 1. Documents and items
  const documents: Document[] = [];
  const parsedFiles = new Map<string, ParsedMarkdown>();
  const raw: ParsedItem[] = [];
  const tableFiles = new Map<string, string[]>();
  const tablesFound = new Set<string>();
  for (const p of paths) {
    // A NUL byte (a file saved as UTF-16, a character pasted from a PDF) is not text: Postgres refuses it, and
    // one such file would stop the web index of the whole project (1.28).
    const content = (await source.read(p)).replace(/\u0000/g, "");
    // One file that cannot be read (a line nested thousands of times, a value of an unexpected kind) is a
    // problem of that file, never the end of the index (1.26).
    let parsed: ParsedMarkdown;
    try {
      parsed = parseMarkdown(content);
    } catch (e) {
      diagnostics.push(diagnostic({ level: "warning", code: "file-not-read", params: { error: errorText(e) }, path: p, line: 1 }));
      documents.push({ key: `doc:${p}`, path: p, area: areaOf(p), type: null, title: path.basename(p, ".md"), headings: [], tokens: estimateTokens(content), bytes: Buffer.byteLength(content), content });
      continue;
    }
    parsedFiles.set(p, parsed);
    if (parsed.yamlError) {
      diagnostics.push(diagnostic({ level: "warning", code: "invalid-yaml", params: { error: parsed.yamlError }, path: p, line: 1 }));
    }
    documents.push({
      key: `doc:${p}`,
      path: p,
      area: areaOf(p),
      type: types.find((t) => t.cfg.format === "document" && t.source(p))?.name ?? null,
      title: parsed.title ?? path.basename(p, ".md"),
      headings: parsed.headings,
      tokens: estimateTokens(content),
      bytes: Buffer.byteLength(content),
      content,
    });
    const mine = types.filter((t) => t.source(p));
    for (const t of mine) {
      try {
        raw.push(...readItems(t.name, t.cfg, p, parsed));
      } catch (e) {
        diagnostics.push(diagnostic({ level: "warning", code: "file-not-read", params: { error: errorText(e) }, path: p, line: 1 }));
      }
    }
    // Lines that look like an item but miss the pattern: the indexer would silently skip them.
    for (const o of linesOutOfFormat(mine.filter((t) => t.cfg.format === "lines"), parsed)) {
      const label = schema.types[o.type]?.label ?? o.type;
      const lines = o.lines.slice(0, 5).join(", ") + (o.lines.length > 5 ? "…" : "");
      diagnostics.push(diagnostic({ level: "warning", code: "line-out-of-format", params: { type: label, count: o.lines.length, lines }, path: p, line: o.lines[0]! }));
    }
    for (const t of mine) {
      if (t.cfg.format !== "table") continue;
      tableFiles.set(t.name, [...(tableFiles.get(t.name) ?? []), p]);
      if (matchingTables(t.cfg, parsed).length) tablesFound.add(t.name);
    }
  }

  // A table type whose files have no table it can read: an empty table is fine (a new project), none at all
  // means a heading or a column changed and the type's items vanished without a word.
  for (const [name, files] of tableFiles) {
    if (tablesFound.has(name)) continue;
    const cfg = schema.types[name]!;
    const headings = (cfg.tables ?? Object.keys(cfg.sections ?? {})).map((h) => `"${h}"`).join(", ");
    diagnostics.push(diagnostic({ level: "warning", code: "table-not-found", params: { type: name, headings, column: cfg.title_column ?? "", files: files.join(", ") }, path: files[0]!, line: 1 }));
  }

  // The conventions a type declares: done items still outside its archive, a Status section grown too long.
  for (const t of types) {
    const { archive, status_section: heading, status_max_kb: maxKb } = t.cfg;
    if (!archive && !(heading && maxKb)) continue;
    for (const p of paths) {
      if (!t.source(p) || p === archive) continue;
      if (archive && t.cfg.format === "lines") {
        const done = doneToArchive(raw.filter((g) => g.type === t.name && g.path === p), schema.status_words);
        if (done.length) {
          const which = done.slice(0, 5).map((g) => g.id ?? `${g.line}`).join(", ") + (done.length > 5 ? "…" : "");
          // A problem only where the plugin moves them by itself (D43): elsewhere the move waits for a yes.
          diagnostics.push(diagnostic({ level: t.cfg.auto_archive ? "warning" : "info", code: "done-outside-archive", params: { type: t.cfg.label ?? t.name, count: done.length, items: which, archive }, path: p, line: done[0]!.line }));
        }
      }
      if (heading && maxKb) {
        const doc = documents.find((d) => d.path === p)!;
        const parsedDoc = parsedFiles.get(p);
        if (!parsedDoc) continue; // not parsed: already a `file-not-read` problem
        const section = statusSection(doc.content, parsedDoc, heading);
        if (section && section.bytes > maxKb * 1024) {
          diagnostics.push(diagnostic({ level: "warning", code: "status-section-long", params: { heading: heading[0]!, kb: (section.bytes / 1024).toFixed(1), max: maxKb }, path: p, line: section.line }));
        }
      }
    }
  }

  const merged = mergeRegistries(raw, schema, types, diagnostics);

  // The same ID repeated in the same type and file (a decision taken and then reopened):
  // one row is the current one, the others are superseded by it. Across files it stays ambiguous.
  const currentOf = new Map<ParsedItem, ParsedItem>();
  const groups = new Map<string, ParsedItem[]>();
  for (const g of raw) {
    if (!g.id) continue;
    const k = `${g.type}|${g.id}|${g.path}`;
    groups.set(k, [...(groups.get(k) ?? []), g]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    // Two rows with the same ID and the same date but another title are not a decision and its new version: they
    // are two items that took the same ID, as two branches do when each writes the next free one (1.21).
    const sameDay = new Map<string, ParsedItem>();
    for (const g of group) {
      const date = rowDate(g);
      if (!date) continue;
      const first = sameDay.get(date);
      if (!first) sameDay.set(date, g);
      else if (titleKey(first.title) !== titleKey(g.title)) {
        diagnostics.push(diagnostic({ level: "warning", code: "same-id-same-date", params: { id: g.id ?? "", date, line: first.line }, path: g.path, line: g.line }));
      }
    }
    const current = pickCurrent(group);
    for (const g of group) if (g !== current) currentOf.set(g, current);
    diagnostics.push(
      diagnostic({
        level: "info",
        code: "superseded-id",
        params: { id: current.id ?? "", line: current.line, lines: group.filter((g) => g !== current).map((g) => g.line).join(", ") },
        path: current.path,
        line: current.line,
      }),
    );
  }

  const items: Item[] = [];
  const keyOf = new Map<ParsedItem, string>();
  const superseded = new Set<string>();
  const usedKeys = new Set<string>();
  const indents = new Map<string, number>();
  for (const g of raw) {
    if (merged.secondary.has(g)) continue;
    const { indent, ...rest } = g;
    const positional = `${g.type}:${g.id}@${g.path}#${g.line}`;
    // A record without ID is its own file: the path is already a stable key.
    const format = schema.types[g.type]?.format;
    let key = currentOf.has(g) ? positional : g.id ? `${g.type}:${g.id}` : format === "file-per-record" ? `${g.type}:${g.path}` : `${g.type}:${g.path}#${g.line}`;
    if (usedKeys.has(key)) {
      diagnostics.push(diagnostic({ level: "warning", code: "duplicate-id", params: { id: g.id ?? "", type: g.type }, path: g.path, line: g.line }));
      key = positional;
    }
    if (currentOf.has(g)) superseded.add(key);
    usedKeys.add(key);
    keyOf.set(g, key);
    indents.set(key, indent);
    const elsewhere = merged.elsewhere.get(g);
    const kind = rest.status === null ? {} : { kind: statusKind(rest.status, schema.status_words) };
    items.push({ key, ...rest, ...kind, area: areaOf(g.path), ...(elsewhere ? { elsewhere } : {}) });
  }
  // An item whose section is the title of another file of the same type belongs to that file: it is how
  // an archive of done steps keeps the phase each step came from ("## Phase 2 · Territory" in the archive).
  for (const t of types) {
    if (t.cfg.format === "document" || t.cfg.registry) continue;
    const homes = new Map<string, string | null>();
    // Two files with the same title: the section does not say which one, so neither.
    for (const d of documents) if (t.source(d.path)) homes.set(titleKey(d.title), homes.has(titleKey(d.title)) ? null : d.path);
    for (const o of items) {
      if (o.type !== t.name || !o.section) continue;
      const home = homes.get(titleKey(o.section));
      if (home && home !== o.path) o.home = home;
    }
  }

  for (const t of types) {
    const without = items.filter((o) => o.type === t.name && !o.id).length;
    if (without > 0 && t.cfg.format !== "file-per-record") {
      const total = items.filter((o) => o.type === t.name).length;
      diagnostics.push(diagnostic({ level: "info", code: "item-without-id", params: { type: t.name, without, total } }));
    }
  }

  // Lookups: by ID, and by file (to know which item contains a line).
  const byId = new Map<string, Item[]>();
  // Superseded rows do not compete: a cited ID leads to the current row.
  for (const o of items) if (o.id && !superseded.has(o.key)) byId.set(o.id, [...(byId.get(o.id) ?? []), o]);
  const byFile = new Map<string, Item[]>();
  for (const o of items) byFile.set(o.path, [...(byFile.get(o.path) ?? []), o]);

  // Closings written in a parallel worktree (1.22): the item is done, though its file says so only once
  // `plancia closing --write` runs on the main checkout.
  for (const p of all.filter(isClosingPath).sort()) {
    const closed: string[] = [];
    for (const c of parseClosings(p, parsedFiles.has(p) ? documents.find((d) => d.path === p)!.content : await source.read(p))) {
      const list = (byId.get(c.id) ?? []).filter((o) => o.kind !== "done");
      const target = list.length === 1 ? list[0]! : null;
      if (!target) {
        if (!byId.has(c.id)) diagnostics.push(diagnostic({ level: "warning", code: "closing-unknown", params: { id: c.id }, path: p, line: c.line }));
        continue;
      }
      const done = doneStatus(schema.types[target.type]!, schema.status_words);
      target.status = done?.label ?? "done";
      target.kind = "done";
      target.closing = { path: p, line: c.line, note: c.note };
      closed.push(c.id);
    }
    if (closed.length) diagnostics.push(diagnostic({ level: "info", code: "closing-pending", params: { count: closed.length, ids: closed.join(", ") }, path: p }));
  }
  // The lines each item spans, file by file: for a merged registry also the lines in the other files.
  type Span = { key: string; id: string | null; line: number; endLine: number };
  const spans = new Map<string, Span[]>();
  const occupy = (p: string, x: Span) => spans.set(p, [...(spans.get(p) ?? []), x]);
  for (const o of items) {
    occupy(o.path, o);
    for (const a of o.elsewhere ?? []) occupy(a.path, { key: o.key, id: o.id, line: a.line, endLine: a.endLine });
  }

  /** The innermost item that contains the line, otherwise the document. */
  const ownerOf = (p: string, line: number): { key: string; id: string | null } => {
    let best: Span | undefined;
    for (const o of spans.get(p) ?? []) {
      if (o.line <= line && line <= o.endLine && (!best || o.line >= best.line)) best = o;
    }
    return best ? { key: best.key, id: best.id } : { key: `doc:${p}`, id: null };
  };

  const ambiguous = new Map<string, number>();
  /** Resolves an ID to an item key, or to `id:<ID>` when it cannot. */
  const resolve = (id: string): { to: string; resolved: boolean } => {
    const c = byId.get(id) ?? [];
    if (c.length === 1) return { to: c[0]!.key, resolved: true };
    if (c.length > 1) ambiguous.set(id, (ambiguous.get(id) ?? 0) + 1);
    return { to: `id:${id}`, resolved: false };
  };

  // 2. Relations
  const relations: Relation[] = [];
  const seen = new Set<string>();
  const add = (l: Relation) => {
    const k = `${l.from}|${l.to}|${l.kind}|${l.path}|${l.line}`;
    if (seen.has(k) || l.from === l.to) return;
    seen.add(k);
    relations.push(l);
  };

  // contains: document → item, or item → sub-item (a line indented inside another)
  for (const [p, list] of byFile) {
    for (const o of list) {
      const r = indents.get(o.key) ?? 0;
      const parent = list
        .filter((x) => x !== o && x.line < o.line && o.line <= x.endLine && (indents.get(x.key) ?? 0) < r)
        .sort((a, b) => b.line - a.line)[0];
      add({ from: parent?.key ?? `doc:${p}`, to: o.key, kind: "contains", path: p, line: o.line, resolved: true });
    }
  }

  // A merged registry item is also in the other files: those documents contain it too.
  for (const o of items) {
    for (const a of o.elsewhere ?? []) add({ from: `doc:${a.path}`, to: o.key, kind: "contains", path: a.path, line: a.line, resolved: true });
  }

  // supersedes, derived: the current row supersedes the older ones with the same ID
  for (const [old, current] of currentOf) {
    add({ from: keyOf.get(current)!, to: keyOf.get(old)!, kind: "supersedes", path: current.path, line: current.line, resolved: true });
  }

  // link: Markdown links between files of the repo
  for (const [p, parsed] of parsedFiles) {
    for (const c of parsed.links) {
      const target = resolveLink(p, c.url);
      if (!target) continue;
      const from = ownerOf(p, c.line).key;
      const base = { kind: "link" as const, path: p, line: c.line, resolved: true };
      if (indexed.has(target)) add({ from, to: `doc:${target}`, ...base });
      else if (indexed.has(`${target}/README.md`)) add({ from, to: `doc:${target}/README.md`, ...base });
      // A link to a file the schema leaves out is not broken: it is just outside the index. A mirror's links
      // were written for the tool it copies (2.21): they are not this repo's to fix.
      else if (!isMirrorPath(p) && !excluded(target) && !excluded(`${target}/x.md`) && !existing.has(target) && !folders.has(target)) {
        diagnostics.push(diagnostic({ level: "warning", code: "broken-link", params: { url: c.url }, path: p, line: c.line }));
      }
    }
  }

  // link: wikilinks (`[[Note]]`), found by name among the repo's files. One that leads nowhere, or outside the
  // index, is not broken: in a vault it is a note not written yet.
  const wiki = wikiResolver(all);
  for (const [p, parsed] of parsedFiles) {
    for (const w of parsed.wikilinks) {
      const target = w.target ? wiki(p, w.target) : null;
      if (target && indexed.has(target)) add({ from: ownerOf(p, w.line).key, to: `doc:${target}`, kind: "link", path: p, line: w.line, resolved: true });
    }
  }

  // cites: the IDs cited in the text. An ID that matches no item is a problem where the text still relies on
  // it; not in the log or in an archive (history: it existed then), not struck through (~~B3~~, gone on purpose), not in
  // inline code (an example, `plancia show D3`), not in a mirror (2.21: text written in another tool).
  const quiet = new Set<string>();
  const archives = new Set(Object.values(schema.types).map((t) => t.archive).filter(Boolean));
  const isLog = (p: string) => archives.has(p) || logDate(schema, p) !== null || documents.find((d) => d.path === p)?.type === "log";
  if (schema.citable_ids) {
    const re = compile(schema.citable_ids, "g");
    for (const [p, parsed] of parsedFiles) {
      const history = isLog(p) || isMirrorPath(p);
      parsed.textLines.forEach((line, i) => {
        for (const m of line.matchAll(re)) {
          const id = m[1] ?? m[0];
          const owner = ownerOf(p, i + 1);
          if (owner.id === id) continue;
          const target = resolve(id);
          add({ from: owner.key, ...target, kind: "cites", path: p, line: i + 1 });
          if (!target.resolved && (history || setAside(line, m.index ?? 0))) quiet.add(`${p}|${i + 1}|${id}`);
        }
      });
    }
  }

  // cites, by name: the titles of registry items ("Jane Doe", "Acme Ltd") written in the text
  const names = citableNames(items.filter((o) => schema.types[o.type]?.registry && o.id && !superseded.has(o.key)));
  if (names.re) {
    for (const [p, parsed] of parsedFiles) {
      parsed.textLines.forEach((line, i) => {
        for (const m of line.matchAll(names.re!)) {
          const to = names.keys.get(m[0].replace(/\s+/g, " ").toLowerCase());
          if (!to) continue;
          add({ from: ownerOf(p, i + 1).key, to, kind: "cites", path: p, line: i + 1, resolved: true });
        }
      });
    }
  }

  // field and supersedes: structured fields that point to other items. In file-per-record every field
  // of the front matter; in tables only the two supersession fields (the other cells are text, already in "cites").
  // Supersession can be written on either side: `supersedes` on the newer item, `superseded_by` on the older one.
  // Both give the same relation, from the newer to the older.
  const fieldRe = schema.citable_ids ? compile(schema.citable_ids, "g") : null;
  const SUPERSEDES = ["supersedes", "sostituisce"];
  const SUPERSEDED_BY = ["superseded_by", "sostituita_da", "sostituito_da", "superata_da", "superato_da"];
  const replacements = new Set<string>();
  for (const o of items) {
    const format = schema.types[o.type]?.format;
    if (format !== "file-per-record" && format !== "table") continue;
    for (const [k, v] of Object.entries(o.fields)) {
      const forward = SUPERSEDES.includes(k);
      const backward = SUPERSEDED_BY.includes(k);
      if (k === "id" || (format === "table" && !forward && !backward)) continue;
      const kind = forward || backward ? "supersedes" : "field";
      for (const value of (Array.isArray(v) ? v : [v]).filter((x) => typeof x === "string" || typeof x === "number")) {
        const s = String(value);
        const ids = fieldRe ? [...s.matchAll(fieldRe)].map((m) => m[1] ?? m[0]) : kind === "supersedes" ? [s] : [];
        for (const id of ids) {
          const target = resolve(id);
          // The text of the cell is also a citation from this item: the relation replaces it.
          if (kind === "supersedes") replacements.add(`${o.key}|${target.to}|${o.line}`);
          // A newer item that matches nothing stays a field pointing to the unresolved ID, so it is reported.
          if (backward && target.resolved) add({ from: target.to, to: o.key, kind, path: o.path, line: o.line, resolved: true });
          else add({ from: o.key, ...target, kind: backward ? "field" : kind, path: o.path, line: o.line });
        }
      }
    }
  }
  // The "supersedes" cell is text too: that citation is already the supersedes relation, not counted twice.
  for (let i = relations.length - 1; i >= 0; i--) {
    const l = relations[i]!;
    if (l.kind === "cites" && replacements.has(`${l.from}|${l.to}|${l.line}`)) relations.splice(i, 1);
  }

  // An ID cited in the text that matches no item: one line per ID, with where it is first cited.
  const unresolved = new Map<string, Relation[]>();
  for (const l of relations) {
    if (l.resolved || !l.to.startsWith("id:") || ambiguous.has(l.to.slice(3))) continue;
    unresolved.set(l.to.slice(3), [...(unresolved.get(l.to.slice(3)) ?? []), l]);
  }
  for (const [id, list] of [...unresolved].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))) {
    const files = new Set(list.map((l) => l.path)).size;
    // Field relations to an unknown ID (`superseded_by: D9`) are always live.
    const live = list.find((l) => l.kind !== "cites" || !quiet.has(`${l.path}|${l.line}|${id}`));
    const at = live ?? list[0]!;
    diagnostics.push(diagnostic({ level: live ? "warning" : "info", code: "unresolved-citation", params: { id, count: list.length, files, live: live ? 1 : 0 }, path: at.path, line: at.line }));
  }

  // A table that no type reads, whose rows start with IDs some of which match no item, keeps a list of its
  // own in the same namespace (known problems D1, D2… next to decisions D1, D2…). Its IDs lead nowhere, and
  // where a number is also an item of a type, citations meant for the row go to that item. A table whose IDs
  // all match items is a summary of them, and is fine. Logs and archives are history; an ID in inline code
  // or struck through is an example or gone.
  if (schema.citable_ids) {
    const whole = compile(`^(?:${schema.citable_ids})$`);
    for (const [p, parsed] of parsedFiles) {
      if (isLog(p) || types.some((t) => t.cfg.format !== "document" && t.source(p))) continue;
      for (const table of parsed.tables) {
        const ids: { id: string; line: number }[] = [];
        for (const r of table.rows) {
          const raw = parsed.textLines[r.line - 1]?.split("|")[1] ?? "";
          const m = whole.exec((r.cells[0] ?? "").trim());
          if (m && !/`|~~/.test(raw)) ids.push({ id: m[1] ?? m[0], line: r.line });
        }
        const unknown = ids.filter((x) => !byId.has(x.id));
        if (!unknown.length) continue;
        const clashes = ids.filter((x) => (byId.get(x.id)?.length ?? 0) > 0);
        const list = (xs: string[]) => xs.slice(0, 5).join(", ") + (xs.length > 5 ? "…" : "");
        diagnostics.push(diagnostic({
          level: clashes.length ? "warning" : "info",
          code: "ids-outside-types",
          params: { count: ids.length, unknown: list(unknown.map((x) => x.id)), clashes: list(clashes.map((x) => `${x.id} → ${byId.get(x.id)![0]!.type}`)), nclashes: clashes.length },
          path: p,
          line: table.line,
        }));
      }
    }
  }

  for (const [id, n] of ambiguous) {
    const where = byId.get(id)!.map((o) => `${o.type} in ${o.path}:${o.line}`).join(", ");
    diagnostics.push(diagnostic({ level: "warning", code: "ambiguous-id", params: { id, where, unresolved: n } }));
  }

  const labels = Object.fromEntries(
    Object.entries(schema.types)
      .filter(([, t]) => t.label)
      .map(([name, t]) => [name, { singular: t.label!, plural: t.plural ?? t.label! }]),
  );
  // Rollups written by code (1.30): one that no longer says what the items say is rewritten by `plancia rollup --write`.
  for (const d of documents) {
    if (!d.content.includes("plancia:rollup")) continue;
    const blocks = rollupBlocks(d.content);
    for (const b of blocks) {
      const cfg = schema.types[b.type];
      if (!cfg || cfg.format === "document") diagnostics.push(diagnostic({ level: "warning", code: "rollup-unknown-type", params: { type: b.type }, path: d.path, line: b.start }));
    }
    if (blocks.length && renderRollups(d.content, d.path, { items, documents }, schema) !== d.content) {
      diagnostics.push(diagnostic({ level: "info", code: "rollup-stale", params: {}, path: d.path, line: blocks[0]!.start }));
    }
  }

  const roles = schemaRoles(schema);
  const typesWithStatus = Object.entries(schema.types).filter(([, t]) => !t.registry).map(([name]) => name);
  return {
    format: INDEX_FORMAT,
    project: schema.project,
    category: schema.category ?? null,
    roles,
    labels,
    documents,
    items,
    relations,
    diagnostics,
    views: schema.views,
    summary: summarize(items, roles, typesWithStatus, new Set(relations.filter((r) => r.kind === "supersedes").map((r) => r.to))),
  };
}

/** The role of every type: the declared one, otherwise the name if it is a role. */
export function schemaRoles(schema: Schema): Record<string, Role> {
  const roles: Record<string, Role> = {};
  for (const [name, t] of Object.entries(schema.types)) {
    const r = t.role ?? ((ROLES as readonly string[]).includes(name) ? (name as Role) : name === "decisione" ? "decision" : name === "bloccante" ? "blocker" : undefined);
    if (r) roles[name] = r;
  }
  return roles;
}

/**
 * Registries: gives an ID from the title to the rows without one (when the title is unique in the file) and
 * merges the rows of the same item across files. The first in `source` order wins; the others go to
 * `elsewhere`, each with its own fields. The status, when missing, comes from the others.
 */
function mergeRegistries(
  raw: ParsedItem[],
  schema: Schema,
  types: { name: string; cfg: TypeConfig; source: (p: string) => boolean }[],
  diagnostics: Diagnostic[],
): { secondary: Set<ParsedItem>; elsewhere: Map<ParsedItem, Location[]> } {
  const secondary = new Set<ParsedItem>();
  const elsewhere = new Map<ParsedItem, Location[]>();
  const isRegistry = (g: ParsedItem) => schema.types[g.type]?.registry === true;

  const byFile = new Map<string, ParsedItem[]>();
  for (const g of raw) {
    if (!isRegistry(g) || g.id) continue;
    const id = idFromTitle(g.title);
    if (!id) continue;
    const k = `${g.type}|${g.path}|${id}`;
    byFile.set(k, [...(byFile.get(k) ?? []), g]);
  }
  // Two "To find" rows in the same file are not the same person: they stay without ID.
  for (const [k, list] of byFile) if (list.length === 1) list[0]!.id = k.split("|")[2]!;

  const order = (g: ParsedItem) => {
    const sources = types.find((t) => t.name === g.type)?.cfg.source ?? [];
    const i = sources.findIndex((f) => picomatch(f, { dot: true })(g.path));
    return i < 0 ? sources.length : i;
  };
  const groups = new Map<string, ParsedItem[]>();
  for (const g of raw) if (isRegistry(g) && g.id) groups.set(`${g.type}|${g.id}`, [...(groups.get(`${g.type}|${g.id}`) ?? []), g]);
  for (const group of groups.values()) {
    const files = new Set(group.map((g) => g.path));
    // One row per file only: repetitions in the same file are history (see "superseded-id").
    if (files.size < 2 || files.size !== group.length) continue;
    group.sort((a, b) => order(a) - order(b) || a.path.localeCompare(b.path));
    const [first, ...others] = group as [ParsedItem, ...ParsedItem[]];
    for (const g of others) {
      secondary.add(g);
      if (!first.status && g.status) first.status = g.status;
    }
    elsewhere.set(
      first,
      others.map((g) => ({ path: g.path, line: g.line, endLine: g.endLine, section: g.section, fields: g.fields })),
    );
    diagnostics.push(
      diagnostic({
        level: "info",
        code: "registry-merged",
        params: { title: plainText(first.title), count: group.length, places: group.map((g) => `${g.path}:${g.line}`).join(", ") },
        path: first.path,
        line: first.line,
      }),
    );
  }
  return { secondary, elsewhere };
}

/**
 * The names a registry item is recognised by in the text: the title and, when it has a parenthesis,
 * the title without it ("Jane Doe (Acme)" → also "Jane Doe"). A name shared by two items does not count.
 */
function citableNames(items: Item[]): { re: RegExp | null; keys: Map<string, string> } {
  const keys = new Map<string, string>();
  const doubles = new Set<string>();
  for (const o of items) {
    const title = plainText(o.title);
    const variants = new Set([title, title.replace(/\s*\([^)]*\)\s*/g, " ").trim()]);
    for (const v of variants) {
      if ((v.match(/\p{L}/gu)?.length ?? 0) < 4) continue;
      const k = v.replace(/\s+/g, " ").toLowerCase();
      if (keys.has(k) && keys.get(k) !== o.key) doubles.add(k);
      keys.set(k, o.key);
    }
  }
  for (const d of doubles) keys.delete(d);
  if (keys.size === 0) return { re: null, keys };
  const alternatives = [...keys.keys()]
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"));
  return { re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join("|")})(?![\\p{L}\\p{N}])`, "giu"), keys };
}

/**
 * Among rows with the same ID: the most recent if all have a date in the `date` field,
 * otherwise the last in the file (chronological tables, and "open" sections after the "taken" ones).
 */
const rowDate = (g: ParsedItem) => /\d{4}-\d{2}-\d{2}/.exec(String(field(g.fields, "date", "data") ?? ""))?.[0];

function pickCurrent(group: ParsedItem[]): ParsedItem {
  const dates = group.map(rowDate);
  if (dates.every((d) => d !== undefined)) {
    let i = 0;
    dates.forEach((d, j) => {
      if (d! >= dates[i]!) i = j;
    });
    return group[i]!;
  }
  return group.reduce((a, b) => (b.line > a.line ? b : a));
}

/** The repo path a link points to, or null when it is external or an anchor in the same file. */
export function resolveLink(from: string, url: string): string | null {
  if (!url || url.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//")) return null;
  let u = url.split("#")[0]!.split("?")[0]!;
  try {
    u = decodeURI(u);
  } catch {
    /* keep the URL as it is */
  }
  if (!u) return null;
  const absolute = u.startsWith("/") ? path.normalize(u.slice(1)) : path.join(path.dirname(from), u);
  const clean = absolute.replace(/\/$/, "");
  // Outside the repo, or the root itself: not a relation between indexed files.
  if (clean === "" || clean === "." || clean === ".." || clean.startsWith("../")) return null;
  return clean;
}

/** Whether the text at `index` is set aside: inside inline code, or struck through (`~~B3~~`). */
export function setAside(line: string, index: number): boolean {
  const ticks = (line.slice(0, index).match(/`/g) ?? []).length;
  if (ticks % 2 === 1) return true;
  for (const m of line.matchAll(/~~(.+?)~~/g)) if (index >= m.index! && index < m.index! + m[0].length) return true;
  return false;
}

/** The message of an error, short: a stack overflow names itself, anything else its first line. */
function errorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return (m.split("\n")[0] ?? "").slice(0, 200);
}
