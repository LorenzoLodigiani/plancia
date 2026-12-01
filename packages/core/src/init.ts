import path from "node:path/posix";
import picomatch from "picomatch";
import { stringify } from "yaml";
import { parseMarkdown, type ParsedMarkdown } from "./markdown.ts";
import { isMirrorPath } from "./mirror.ts";
import type { Source } from "./source.ts";

/**
 * `plancia init` (1.9): reads a repo that has no schema yet and proposes `.plancia/schema.yaml` for the files
 * already there. It looks for what repeats: lines with a status (checklists, status emoji), tables whose
 * first column is an ID, folders of files with front matter, daily logs. Nothing in the repo moves: the
 * proposal describes it as it is, and the person (or the agent) adjusts it.
 */

/** What the proposal found for one type, for the summary printed next to the schema. */
export interface Found {
  type: string;
  format: "lines" | "table" | "file-per-record" | "document";
  source: string[];
  /** Items the detection counted: the index built with the proposal should find as many. */
  count: number;
}

export interface Proposal {
  /** The schema as YAML, ready to write. */
  yaml: string;
  found: Found[];
  log: string | null;
}

/**
 * Folders never worth reading for a project's state. Of `.plancia/` only the notes for the agent: the mirrors of
 * outside tools (`.plancia/mirror/`) are items like any other.
 */
export const INIT_EXCLUDE = ["node_modules/**", "**/node_modules/**", "dist/**", "build/**", "out/**", "vendor/**", ".next/**", "coverage/**", ".plancia/inbox/**", ".github/**", ".obsidian/**", ".trash/**"];

const MD = /\.md$/i;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MIN_LINES = 3;
const MIN_RECORDS = 2;

// ---------------------------------------------------------------- lines

/** Status emoji people use in roadmaps, and what they mean. */
const EMOJI: Record<string, string> = { "⬜": "to do", "🔲": "to do", "🟡": "in progress", "🟠": "in progress", "🔵": "in progress", "✅": "done", "✔️": "done", "☑️": "done", "🟢": "done", "⛔": "blocked", "🔴": "blocked", "🚧": "in progress" };
const CHECKBOX: Record<string, string> = { " ": "to do", x: "done", X: "done", "~": "in progress", "/": "in progress", "-": "in progress", "!": "blocked" };

const CHECK_RE = /^\s*[-*+] \[(.)\] (.+)$/u;
const EMOJI_RE = new RegExp(`^\\s*[-*+] (${Object.keys(EMOJI).map(escape).join("|")}) (.+)$`, "u");
/** An ID at the start of the text, maybe in bold: `T3`, `PRJ-12`, `1.4`. */
const LEAD_ID = /^(?:\*\*)?([A-Z]{1,5}-?\d+|\d+(?:\.\d+)+)\b/u;

type Family = "checkbox" | "emoji";

interface LineHit {
  family: Family;
  status: string;
  text: string;
}

function lineHits(parsed: ParsedMarkdown): LineHit[] {
  const out: LineHit[] = [];
  for (const l of parsed.textLines) {
    const c = CHECK_RE.exec(l);
    if (c) {
      out.push({ family: "checkbox", status: c[1]!, text: c[2]! });
      continue;
    }
    const e = EMOJI_RE.exec(l);
    if (e) out.push({ family: "emoji", status: e[1]!, text: e[2]! });
  }
  return out;
}

/** The shape of the IDs lines start with, as a regular expression; null when fewer than a third have one. */
function idShape(texts: string[]): { re: string; all: boolean; letters: string[] } | null {
  const ids = texts.map((t) => LEAD_ID.exec(t)?.[1]).filter((x): x is string => Boolean(x));
  if (ids.length < Math.max(2, texts.length * 0.3)) return null;
  const dotted = ids.filter((i) => /^\d/.test(i));
  if (dotted.length >= ids.length / 2) return { re: "\\d+(?:\\.\\d+)+", all: dotted.length === texts.length, letters: [] };
  const prefixes = [...new Set(ids.filter((i) => !/^\d/.test(i)).map((i) => /^[A-Z]+-?/.exec(i)![0]))].sort();
  const re = prefixes.length === 1 ? `${escape(prefixes[0]!)}\\d+` : `(?:${prefixes.map(escape).join("|")})\\d+`;
  const count = texts.filter((t) => new RegExp(`^(?:\\*\\*)?${re}\\b`, "u").test(t)).length;
  return { re, all: count === texts.length, letters: prefixes.map((p) => p.replace(/-$/, "")) };
}

/** The pattern of a family of lines: status, ID when most have one, owner and due read ahead, the title. */
function linesPattern(family: Family, statuses: string[], texts: string[]): { pattern: string; letters: string[] } {
  const marker = family === "checkbox" ? "\\[(?<status>.)\\]" : `(?<status>${statuses.map(escape).join("|")})`;
  const shape = idShape(texts);
  const id = shape ? `(?:\\*\\*)?(?<id>${shape.re})\\b(?:\\*\\*)?[\\s·:.—–-]*` : "";
  const due = texts.some((t) => /\b(?:due|entro|scadenza|deadline)\b:?\s*\d{4}-\d{2}-\d{2}/iu.test(t))
    ? "(?=(?:.*?\\b(?:due|entro|scadenza|deadline):?\\s*(?<due>\\d{4}-\\d{2}-\\d{2}))?)"
    : "";
  const owner = texts.some((t) => /\b(?:owner|chi|assignee):\s*\S/iu.test(t))
    ? "(?=(?:.*?\\b(?:owner|chi|assignee):\\s*(?<owner>[^·|—;,]+?)\\s*(?:[·|—;,]|$))?)"
    : "";
  const idPart = shape ? (shape.all ? id : `(?:${id})?`) : "";
  // The title stops where the owner or the due date begin, and leaves out a closing bold.
  const tail = due || owner ? "(?:\\s*[—–·|,;-]\\s*(?:owner|chi|assignee|due|entro|scadenza|deadline)\\b.*)?" : "";
  return { pattern: `^\\s*[-*+] ${marker} ${due}${owner}${idPart}(?<title>.+?)(?:\\*\\*)?${tail}\\s*$`, letters: shape?.letters ?? [] };
}

/**
 * `docs/phase-2.md` and `docs/phase-3-north.md` → `docs/phase-*.md`: a numbered name stands for its siblings,
 * from its first number on. Otherwise the file itself.
 */
function stemGlob(file: string): string {
  const dir = path.dirname(file);
  const base = path.basename(file);
  // "01-prices.md": numbered pages of the same folder.
  const m = /^\d+[-_ ]/u.test(base) ? ["", ""] : /^([^\d]+)\d/u.exec(base);
  if (!m) return file;
  const glob = `${m[1]}*.md`;
  return dir === "." ? glob : `${dir}/${glob}`;
}

/** The same file name in sibling folders (cities/milan/todo.md, cities/turin/todo.md): one glob, the folder that differs as a star. */
function mergeSiblings<G extends { files: string[] }>(groups: Map<string, G>, merge: (a: G, b: G) => G): Map<string, G> {
  const out = new Map<string, G>();
  for (const [key, g] of groups) {
    const [family, glob] = key.split("|") as [string, string];
    const parts = glob.split("/");
    const wide = parts.length >= 3 ? [...parts.slice(0, -2), "*", parts[parts.length - 1]].join("/") : glob;
    const siblings = [...groups.keys()].filter((k) => {
      const [f, other] = k.split("|") as [string, string];
      const o = other.split("/");
      return f === family && o.length === parts.length && [...o.slice(0, -2), "*", o[o.length - 1]].join("/") === wide;
    });
    const target = siblings.length >= 2 && !glob.includes("archive:") ? `${family}|${wide}` : key;
    out.set(target, out.has(target) ? merge(out.get(target)!, g) : g);
  }
  return out;
}

/** Drafts and templates are not where the work is. */
const isTemplate = (file: string) => /^_|template/iu.test(path.basename(file));

/** `.plancia/mirror/<tool>`: the snapshot of an outside tool (2.21); its pages of text are documents. */
const isMirror = (dir: string) => /^\.plancia\/mirror\/[^/]+$/u.test(dir);
const MIRROR_PAGES = /^\.plancia\/mirror\/[^/]+\/pages\//u;

const isArchiveName = (file: string) => /(^|[/_-])(done|archive|archivio|completed|chiuse|fatti)(\.md$|[/_-])/iu.test(file);

// ---------------------------------------------------------------- tables

const TABLE_ID = /^([A-Z]{1,5})-?\d+$/u;

function headingStatus(h: string): string {
  const s = h.toLowerCase();
  if (/(taken|made|decided|prese|presa|accepted|approved)/u.test(s)) return "taken";
  if (/(open|aperte|aperta|pending|to decide|da decidere|proposed)/u.test(s)) return "open";
  if (/(done|closed|chiuse|resolved|risolte)/u.test(s)) return "done";
  if (/(superseded|superate|rejected|respinte)/u.test(s)) return "superseded";
  return s.replace(/^[^\p{L}\p{N}]+/u, "").trim();
}

// ---------------------------------------------------------------- the proposal

function typeName(wanted: string, taken: Set<string>): string {
  let name = wanted;
  for (let i = 2; taken.has(name); i++) name = `${wanted}-${i}`;
  taken.add(name);
  return name;
}

const singular = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^[-\d]+|-$/g, "").replace(/ies$/, "y").replace(/([^s])s$/, "$1") || "record";

/**
 * Reads the repo and proposes its schema. `project` names it (the folder's name, usually); `exclude` adds
 * folders to leave out, like the ones git ignores (`bench/runs/**`).
 */
export async function proposeSchema(source: Source, project: string, { exclude = [] as string[] } = {}): Promise<Proposal> {
  const excluded = picomatch([...INIT_EXCLUDE, ...exclude], { dot: true });
  const listed = (await source.list()).filter((p) => MD.test(p) && !excluded(p));
  const parsed = new Map<string, ParsedMarkdown>();
  for (const p of listed) {
    try {
      parsed.set(p, parseMarkdown(await source.read(p)));
    } catch {
      // A file that cannot be parsed proposes nothing; `check` will name it (file-not-read).
    }
  }
  const all = listed.filter((p) => parsed.has(p));

  const types: Record<string, Record<string, unknown>> = {};
  const found: Found[] = [];
  const taken = new Set<string>();
  const letters = new Set<string>();
  const claimed = new Set<string>();

  // Logs: a folder of files named by day.
  const dated = all.filter((p) => /(^|\/)\d{4}-\d{2}-\d{2}\.md$/u.test(p));
  const byDir = (ps: string[]) => ps.reduce((m, p) => m.set(path.dirname(p), [...(m.get(path.dirname(p)) ?? []), p]), new Map<string, string[]>());
  let log: string | null = null;
  const logDir = [...byDir(dated)].filter(([, ps]) => ps.length >= 2).sort((a, b) => b[1].length - a[1].length)[0];
  if (logDir) {
    const dir = logDir[0] === "." ? "" : `${logDir[0]}/`;
    log = `${dir}YYYY-MM-DD.md`;
    types[typeName("log", taken)] = { source: `${dir}*.md`, format: "document" };
    found.push({ type: "log", format: "document", source: [`${dir}*.md`], count: logDir[1].length });
    for (const p of logDir[1]) claimed.add(p);
  }

  // Lines: files with at least a few lines of the same family, grouped by name (phase-1, phase-2…).
  const byName = new Map<string, { family: Family; files: string[]; hits: LineHit[] }>();
  for (const [p, md] of parsed) {
    // A mirror's text comes from another tool: its checklists are not this repo's tasks.
    if (claimed.has(p) || isTemplate(p) || isMirrorPath(p)) continue;
    const hits = lineHits(md);
    for (const family of ["checkbox", "emoji"] as const) {
      const mine = hits.filter((h) => h.family === family);
      if (mine.length < 1) continue;
      const key = `${family}|${isArchiveName(p) ? `archive:${path.dirname(p)}` : stemGlob(p)}`;
      const g = byName.get(key) ?? { family, files: [], hits: [] };
      g.files.push(p);
      g.hits.push(...mine);
      byName.set(key, g);
    }
  }
  const groups = mergeSiblings(byName, (a, b) => ({ family: a.family, files: [...a.files, ...b.files], hits: [...a.hits, ...b.hits] }));
  const archives = [...groups].filter(([k]) => k.includes("|archive:")).map(([, g]) => g);
  const lineGroups = [...groups].filter(([k, g]) => !k.includes("|archive:") && g.hits.length >= MIN_LINES).sort((a, b) => b[1].hits.length - a[1].hits.length);
  for (const [key, g] of lineGroups) {
    const glob = key.split("|")[1]!;
    const dir = path.dirname(g.files[0]!);
    // A file of done items next to (or under) a roadmap of the same family is its archive.
    const archive = g.family === "emoji" ? archives.find((a) => a.family === g.family && a.files.length === 1 && !claimed.has(a.files[0]!) && (path.dirname(a.files[0]!) + "/").startsWith(dir === "." ? "" : `${dir}/`)) : undefined;
    const archiveFile = archive?.files[0] ?? null;
    const hits = [...g.hits, ...(archive ? archive.hits : [])];
    const statuses = [...new Set(hits.map((h) => h.status))];
    const { pattern, letters: l } = linesPattern(g.family, statuses, hits.map((h) => h.text));
    l.forEach((x) => letters.add(x));
    const step = pattern.includes("\\d+(?:\\.\\d+)+") || g.family === "emoji";
    const generic = step ? "step" : "task";
    // The biggest family takes the generic name; the others are named after their file (incidents → incident).
    const stem = path.basename(glob, ".md").replace(/\*/g, "");
    const name = typeName(taken.has(generic) ? singular(stem || path.basename(path.dirname(glob))) : generic, taken);
    const map = g.family === "checkbox" ? CHECKBOX : EMOJI;
    types[name] = {
      source: glob,
      ...(archiveFile ? { archive: archiveFile } : {}),
      format: "lines",
      ...(name === "task" ? {} : { role: "task" }),
      pattern,
      statuses: Object.fromEntries(statuses.map((s) => [s, map[s] ?? s])),
    };
    found.push({ type: name, format: "lines", source: archiveFile ? [glob, archiveFile] : [glob], count: hits.length });
    for (const f of [...g.files, ...(archiveFile ? [archiveFile] : [])]) claimed.add(f);
  }

  // Tables whose first column is an ID: one type per ID prefix, across files, unless two files use the same
  // IDs for different things (B3 in the roadmap and B3 in an audit): then each keeps its own type.
  const perFile = new Map<string, Map<string, { ids: Set<string>; sections: Set<string>; rows: number }>>();
  for (const [p, md] of parsed) {
    if (isTemplate(p) || isMirrorPath(p)) continue;
    for (const t of md.tables) {
      const cells = t.rows.map((r) => r.cells[0]?.trim().replace(/\*\*/g, "") ?? "");
      const ids = cells.map((c) => TABLE_ID.exec(c)?.[1]).filter((x): x is string => Boolean(x));
      if (!t.rows.length || ids.length < t.rows.length * 0.7) continue;
      const prefix = [...new Set(ids)].sort((a, b) => ids.filter((x) => x === b).length - ids.filter((x) => x === a).length)[0]!;
      const files = perFile.get(prefix) ?? new Map();
      const e = files.get(p) ?? { ids: new Set<string>(), sections: new Set<string>(), rows: 0 };
      for (const c of cells) if (TABLE_ID.exec(c)?.[1] === prefix) e.ids.add(c);
      if (t.section) e.sections.add(t.section);
      e.rows += t.rows.length;
      files.set(p, e);
      perFile.set(prefix, files);
    }
  }
  const tableGroups: { prefix: string; files: string[]; sections: Set<string>; rows: number }[] = [];
  for (const [prefix, files] of perFile) {
    const groups: { prefix: string; files: string[]; ids: Set<string>; sections: Set<string>; rows: number }[] = [];
    for (const [p, e] of [...files].sort((a, b) => b[1].rows - a[1].rows)) {
      const g = groups.find((x) => ![...e.ids].some((id) => x.ids.has(id)));
      if (g) {
        g.files.push(p);
        e.ids.forEach((id) => g.ids.add(id));
        e.sections.forEach((h) => g.sections.add(h));
        g.rows += e.rows;
      } else groups.push({ prefix, files: [p], ids: new Set(e.ids), sections: new Set(e.sections), rows: e.rows });
    }
    tableGroups.push(...groups);
  }
  for (const e of tableGroups.sort((a, b) => b.rows - a.rows)) {
    const prefix = e.prefix;
    if (e.rows < MIN_LINES) continue;
    const files = [...e.files].sort();
    const text = `${files.join(" ")} ${[...e.sections].join(" ")}`.toLowerCase();
    // The first word of the heading, numbering left out ("3. Visits to make" → visit).
    const heading = [...e.sections][0]?.replace(/^[^\p{L}]+/u, "").split(/\s+/)[0];
    const wanted =
      prefix === "D" || (prefix !== "Q" && /decision|decisioni|adr/u.test(text)) ? "decision"
      : prefix === "B" || /blocker|needs you|blocked|serve da te/u.test(text) ? "blocker"
      : heading ? singular(heading)
      : singular(path.basename(files[0]!, ".md"));
    const name = typeName(wanted, taken);
    // Decisions and blockers are cited in the text; other tables' IDs are usually local labels.
    if (wanted === "decision" || wanted === "blocker") letters.add(prefix);
    // Several sections in the same files (taken, open): each gives its rows a status.
    const sections = e.sections.size >= 2 ? Object.fromEntries([...e.sections].map((s) => [s.replace(/^[^\p{L}\p{N}]+/u, "").trim(), headingStatus(s)])) : null;
    // Other tables in the same files (another prefix, a summary): the type reads only its own sections.
    const otherTables = files.some((f) => parsed.get(f)!.tables.some((t) => !t.rows.some((r) => TABLE_ID.exec(r.cells[0]?.trim().replace(/\*\*/g, "") ?? "")?.[1] === prefix)));
    types[name] = {
      source: files.length === 1 ? files[0] : files,
      format: "table",
      id: `${escape(prefix)}-?\\d+`,
      ...(sections
        ? { sections }
        : wanted === "blocker" && e.sections.size
          ? { sections: Object.fromEntries([...e.sections].map((s) => [s.replace(/^[^\p{L}\p{N}]+/u, "").trim(), "open"])) }
          : otherTables && e.sections.size
            ? { tables: [...e.sections].map((s) => s.replace(/^[^\p{L}\p{N}]+/u, "").trim()) }
            : {}),
    };
    found.push({ type: name, format: "table", source: files, count: e.rows });
  }

  // ADRs: a folder of numbered records (`0007-use-postgres.md`) with a Status heading or field, as adr-tools
  // and most teams write them. The number is the ID (`ADR-0007`), the line under "Status" the status.
  const numbered = all.filter((p) => !claimed.has(p) && path.dirname(p) !== "." && /^\d{3,4}-.+\.md$/iu.test(path.basename(p)));
  for (const [dir, ps] of byDir(numbered)) {
    const decided = ps.filter((p) => parsed.get(p)!.headings.some((h) => /^status\b/iu.test(h.text)) || parsed.get(p)!.frontMatter?.["status"] !== undefined);
    if (ps.length < 2 || decided.length < ps.length * 0.6) continue;
    const name = typeName(/adr|decision/iu.test(dir) ? "adr" : singular(path.basename(dir)), taken);
    const source = `${dir}/[0-9]*.md`;
    types[name] = { source, format: "file-per-record", role: "decision", id_from_name: "^(\\d+)-", id_prefix: "ADR-", status_heading: "Status" };
    letters.add("ADR");
    found.push({ type: name, format: "file-per-record", source: [source], count: ps.length });
    for (const p of ps) claimed.add(p);
  }

  // Folders of records: at least a few files with front matter, most of them sharing keys. Folders whose
  // records have the same keys are one type, read from their common folder down.
  const records: { dir: string; files: string[]; keys: string[] }[] = [];
  for (const [dir, ps] of byDir(all.filter((p) => !claimed.has(p) && path.dirname(p) !== "." && !MIRROR_PAGES.test(p)))) {
    const fm = ps.filter((p) => parsed.get(p)!.frontMatter && !/^(readme|index)\.md$/iu.test(path.basename(p)) && !isTemplate(p));
    if (fm.length < MIN_RECORDS || fm.length < ps.length * 0.6) continue;
    const keys = new Map<string, number>();
    for (const p of fm) for (const k of Object.keys(parsed.get(p)!.frontMatter!)) keys.set(k, (keys.get(k) ?? 0) + 1);
    const common = [...keys].filter(([, n]) => n >= fm.length * 0.5).map(([k]) => k).sort();
    // Records have an ID or a status (a stage, a state): pages of notes with front matter are documents.
    if (common.length < 2 || !common.some((k) => /^(id|status|stato|stage|fase|state)$/iu.test(k))) continue;
    records.push({ dir, files: fm, keys: common });
  }
  // Folders whose keys mostly agree (two thirds in common) hold the same kind of record.
  const clusters: { keys: string[]; members: typeof records }[] = [];
  for (const r of records.sort((a, b) => b.files.length - a.files.length)) {
    // The mirror of each tool is a type of its own, named after the tool (`linear`), never merged with another.
    const c = isMirror(r.dir) ? undefined : clusters.find((x) => {
      if (x.members.some((m) => isMirror(m.dir))) return false;
      const shared = x.keys.filter((k) => r.keys.includes(k)).length;
      return shared / new Set([...x.keys, ...r.keys]).size >= 2 / 3;
    });
    if (c) {
      c.members.push(r);
      c.keys = c.keys.filter((k) => r.keys.includes(k));
    } else clusters.push({ keys: r.keys, members: [r] });
  }
  for (const { keys, members: group } of clusters) {
    const dirs = group.map((r) => r.dir);
    let root = dirs[0]!.split("/");
    for (const d of dirs.slice(1)) {
      const parts = d.split("/");
      let i = 0;
      while (i < root.length && root[i] === parts[i]) i++;
      root = root.slice(0, i);
    }
    const base = root.join("/");
    // A README or index next to the records (the index of a folder of sources) is not one of them: when the
    // records' names share a leading prefix (`S1-…`, `S2-…`), the glob keeps to it.
    const readmeNext = group.length === 1 && all.some((p) => path.dirname(p) === dirs[0] && /^(readme|index)\.md$/iu.test(path.basename(p)));
    const prefix = readmeNext ? namePrefix(group[0]!.files.map((p) => path.basename(p))) : "";
    const glob = group.length === 1 ? `${dirs[0]}/${prefix}*.md` : base ? `${base}/**/*.md` : "**/*.md";
    // A common folder that also holds other pages would read them too: then one type per folder.
    const inside = all.filter((p) => picomatch(glob)(p));
    const exact = inside.every((p) => group.some((r) => r.files.includes(p)) || /^(readme|index)\.md$/iu.test(path.basename(p)));
    // Otherwise one glob per folder, still one type.
    const sources = exact || group.length === 1 ? [glob] : dirs.sort().map((d) => `${d}/*.md`);
    const files = group.flatMap((r) => r.files);
    const name = typeName(singular(path.basename(group.length === 1 ? dirs[0]! : base || "record")), taken);
    for (const p of files) {
      const id = parsed.get(p)!.frontMatter!.id;
      const m = typeof id === "string" ? TABLE_ID.exec(id) : null;
      if (m) letters.add(m[1]!);
    }
    types[name] = { source: sources.length === 1 ? sources[0] : sources, format: "file-per-record", fields: keys.filter((k) => !["id", "title", "name"].includes(k)) };
    found.push({ type: name, format: "file-per-record", source: sources, count: files.length });
  }

  const taskTypes = Object.entries(types).filter(([n, t]) => t.format === "lines" && (n === "task" || t.role === "task")).map(([n]) => n);
  const schema: Record<string, unknown> = {
    project,
    index: ["**/*.md"],
    exclude: [...INIT_EXCLUDE, ...exclude],
    types,
    ...(log ? { log } : {}),
    ...(letters.size ? { citable_ids: `\\b((?:${[...letters].sort().map(escape).join("|")})-?\\d+)\\b` } : {}),
    ...(taskTypes.length ? { views: [{ name: "Work", type: "kanban", of: taskTypes.length === 1 ? taskTypes[0] : taskTypes, columns: "status" }] } : {}),
  };
  const header = "# Proposed by `plancia init` from the files already in this repo: check it, then `plancia check`.\n# What the keys mean: https://plancia.xyz/docs/schema/\n";
  return { yaml: header + stringify(schema, { lineWidth: 0 }), found, log };
}

/** The letters every name starts with, before a digit (`S` for `S1-a.md`, `S2-b.md`); empty when they differ. */
function namePrefix(names: string[]): string {
  const prefixes = new Set(names.map((n) => /^([A-Za-z]+)\d/.exec(n)?.[1] ?? ""));
  return prefixes.size === 1 ? [...prefixes][0]! : "";
}
