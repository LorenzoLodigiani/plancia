import { stringify } from "yaml";
import type { FileEdit } from "./archive.ts";
import type { Index } from "./model.ts";

/**
 * Mirrors of tools outside the repo (2.21, D36): Linear issues, Notion pages, read through the tool's MCP
 * server by the agent and written here as read-only Markdown snapshots, one file per issue or page, in
 * `.plancia/mirror/<tool>/`. The tool stays the truth for those items; the mirror only lets the index link
 * them to the rest. A schema type reads them like any `file-per-record`; pages of text, without a status,
 * go in `pages/` and are indexed as documents.
 *
 * The rule lives here once: the agent hands the records over as JSON (`plancia mirror <tool>`), this file
 * decides what each file says, which ones change, and which ones go.
 */

export const MIRROR_ROOT = ".plancia/mirror";

/** Beyond this many characters the body is cut: the mirror is for linking, the full text is in the tool. */
export const MIRROR_MAX_BODY = 4000;

/** After this many days without a refresh, a mirror is reported as old (`plancia today`, session start). */
export const MIRROR_STALE_DAYS = 14;

/** One issue or page as the agent read it from the tool. */
export interface MirrorRecord {
  /** The tool's ID (`WEB-12`, a Notion page ID): the name of the file and the item's ID. */
  id: string;
  title: string;
  status?: string | null;
  owner?: string | null;
  /** YYYY-MM-DD */
  due?: string | null;
  url?: string | null;
  /** When the tool last changed it, YYYY-MM-DD or ISO 8601. */
  updated?: string | null;
  /** `page`: a page of text with no status, written under `pages/` and indexed as a document. */
  kind?: "item" | "page";
  /** The description or the text of the page, in Markdown. */
  body?: string | null;
  /** Other fields of the tool kept in the front matter (priority, labels, project). */
  fields?: Record<string, unknown>;
}

/** `.plancia/mirror/<tool>.json`: when the mirror was last refreshed, and of what. */
export interface MirrorMeta {
  tool: string;
  refreshed: string;
  scope?: string;
  items: number;
  pages: number;
}

export interface MirrorPlan {
  tool: string;
  /** Files to write: the records that changed, and the meta file. */
  edits: FileEdit[];
  /** Files of records the tool no longer returned and nothing outside the mirror cites: they go. */
  removed: string[];
  /** Files of records the tool no longer returned but the repo still cites: they stay as they were. */
  kept: string[];
  unchanged: number;
  /** Records that cannot be written; with any of them, nothing is written. */
  invalid: string[];
}

const TOOL_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** A tool's name is a folder: lower case, digits and dashes (`linear`, `notion`, `github-issues`). */
export const isMirrorTool = (tool: string) => TOOL_RE.test(tool);

/** Whether a file is part of a mirror: its text was written in another tool. */
export const isMirrorPath = (p: string) => p.startsWith(`${MIRROR_ROOT}/`);

export const mirrorFolder = (tool: string) => `${MIRROR_ROOT}/${tool}`;
export const mirrorMetaPath = (tool: string) => `${MIRROR_ROOT}/${tool}.json`;

/** The file of a record: `<tool>/<ID>.md`, pages in `<tool>/pages/<ID>.md`. */
export function mirrorPath(tool: string, r: Pick<MirrorRecord, "id" | "kind">): string {
  const name = r.id.trim().replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+|-+$/g, "");
  return `${mirrorFolder(tool)}/${r.kind === "page" ? "pages/" : ""}${name || "record"}.md`;
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : v === null || v === undefined ? "" : String(v).trim());

/** The Markdown of a record: front matter with the fields, a line that says where it comes from, the title, the body. */
export function mirrorMarkdown(tool: string, r: MirrorRecord, mirrored: string): string {
  const front: Record<string, unknown> = { id: text(r.id), title: text(r.title) };
  if (r.kind !== "page") for (const k of ["status", "owner", "due"] as const) if (text(r[k])) front[k] = text(r[k]);
  for (const k of ["url", "updated"] as const) if (text(r[k])) front[k] = text(r[k]);
  front.mirrored = mirrored;
  for (const [k, v] of Object.entries(r.fields ?? {})) {
    if (k in front || ["kind", "body"].includes(k) || v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) continue;
    front[k] = v;
  }
  let body = (r.body ?? "").replace(/\r\n/g, "\n").trim();
  if (body.length > MIRROR_MAX_BODY) {
    const cut = body.slice(0, MIRROR_MAX_BODY);
    body = `${cut.slice(0, Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(" "), MIRROR_MAX_BODY / 2)).trimEnd()}\n\n[…] (cut here: the full text is in ${tool}${text(r.url) ? `, ${text(r.url)}` : ""})`;
  }
  const yaml = stringify(front, { lineWidth: 0 }).trimEnd();
  const note = `<!-- Mirror of ${tool}, written by \`plancia mirror ${tool}\`: change it in ${tool}, not here. -->`;
  return `---\n${yaml}\n---\n${note}\n\n# ${text(r.title)}\n${body ? `\n${body}\n` : ""}`;
}

const MIRRORED_RE = /^mirrored:\s*["']?(\d{4}-\d{2}-\d{2})["']?\s*$/m;

/**
 * Reads what the agent hands over: a list of records, or `{ scope, items }`. Fields with other names
 * (`assignee`, `dueDate`, `state`) are not guessed: the agent maps them, the plan says what is missing.
 */
export function parseMirrorInput(input: unknown): { records: MirrorRecord[]; scope?: string; errors: string[] } {
  const errors: string[] = [];
  const list = Array.isArray(input) ? input : input && typeof input === "object" && Array.isArray((input as { items?: unknown }).items) ? (input as { items: unknown[] }).items : null;
  if (!list) return { records: [], errors: ["expected a JSON list of records, or { \"scope\": \"…\", \"items\": [ … ] }"] };
  const scope = !Array.isArray(input) && typeof (input as { scope?: unknown }).scope === "string" ? (input as { scope: string }).scope : undefined;
  const records: MirrorRecord[] = [];
  list.forEach((x, i) => {
    if (!x || typeof x !== "object") return errors.push(`record ${i + 1}: not an object`);
    const o = x as Record<string, unknown>;
    if (!text(o.id)) return errors.push(`record ${i + 1}: no id`);
    if (!text(o.title)) return errors.push(`${text(o.id)}: no title`);
    if (o.kind !== undefined && o.kind !== "item" && o.kind !== "page") return errors.push(`${text(o.id)}: kind is "item" or "page"`);
    if (text(o.due) && !/^\d{4}-\d{2}-\d{2}$/.test(text(o.due))) return errors.push(`${text(o.id)}: due is YYYY-MM-DD, not "${text(o.due)}"`);
    const known = new Set(["id", "title", "status", "owner", "due", "url", "updated", "kind", "body", "fields"]);
    const extra = Object.fromEntries(Object.entries(o).filter(([k]) => !known.has(k)));
    const fields = { ...extra, ...(o.fields && typeof o.fields === "object" ? (o.fields as Record<string, unknown>) : {}) };
    records.push({
      id: text(o.id),
      title: text(o.title),
      status: text(o.status) || null,
      owner: text(o.owner) || null,
      due: text(o.due) || null,
      url: text(o.url) || null,
      updated: text(o.updated) || null,
      kind: o.kind === "page" ? "page" : "item",
      body: typeof o.body === "string" ? o.body : null,
      ...(Object.keys(fields).length ? { fields } : {}),
    });
  });
  return { records, ...(scope ? { scope } : {}), errors };
}

/**
 * What a refresh changes. `existing` holds the files already in the tool's folder (path → content);
 * `cited` says whether something outside the mirror cites the record of a file. A record the tool no longer
 * returns goes, unless it is cited: then it stays, so the citation does not break. A file whose record did
 * not change keeps its `mirrored` date and is not written again.
 */
export function planMirror(
  tool: string,
  records: MirrorRecord[],
  existing: Map<string, string>,
  { date, scope, cited = () => false }: { date: string; scope?: string; cited?: (path: string) => boolean },
): MirrorPlan {
  const plan: MirrorPlan = { tool, edits: [], removed: [], kept: [], unchanged: 0, invalid: [] };
  if (!isMirrorTool(tool)) plan.invalid.push(`"${tool}" is not a tool name: lower case letters, digits and dashes`);
  const folder = `${mirrorFolder(tool)}/`;
  const mine = [...existing.keys()].filter((p) => p.startsWith(folder) && p.endsWith(".md"));
  if (!records.length && mine.length) plan.invalid.push(`no records: the ${mine.length} files of the mirror would all go. Nothing written (did the read from ${tool} fail?)`);
  const seen = new Map<string, string>();
  for (const r of records) {
    const p = mirrorPath(tool, r);
    const other = seen.get(p);
    if (other !== undefined) plan.invalid.push(`${r.id} and ${other} would both be ${p}`);
    seen.set(p, r.id);
  }
  if (plan.invalid.length) return plan;

  for (const r of records) {
    const p = mirrorPath(tool, r);
    const before = existing.get(p) ?? null;
    const was = before ? MIRRORED_RE.exec(before)?.[1] : undefined;
    if (before !== null && was && mirrorMarkdown(tool, r, was) === before) {
      plan.unchanged++;
      continue;
    }
    plan.edits.push({ path: p, before, after: mirrorMarkdown(tool, r, date) });
  }
  for (const p of mine.sort()) {
    if (seen.has(p)) continue;
    (cited(p) ? plan.kept : plan.removed).push(p);
  }
  const meta: MirrorMeta = {
    tool,
    refreshed: date,
    ...(scope ? { scope } : {}),
    items: records.filter((r) => r.kind !== "page").length,
    pages: records.filter((r) => r.kind === "page").length,
  };
  const metaPath = mirrorMetaPath(tool);
  const metaText = `${JSON.stringify(meta, null, 2)}\n`;
  if (existing.get(metaPath) !== metaText) plan.edits.push({ path: metaPath, before: existing.get(metaPath) ?? null, after: metaText });
  return plan;
}

/**
 * The files of a tool's mirror that something outside the mirror cites or links: an ID in a task, a link
 * in a page. They survive a refresh that no longer returns them.
 */
export function citedMirrorFiles(index: Pick<Index, "items" | "documents" | "relations">, tool: string): Set<string> {
  const folder = `${mirrorFolder(tool)}/`;
  const pathOf = new Map<string, string>();
  for (const i of index.items) if (i.path.startsWith(folder)) pathOf.set(i.key, i.path);
  for (const d of index.documents) if (d.path.startsWith(folder)) pathOf.set(d.key, d.path);
  const out = new Set<string>();
  for (const r of index.relations) {
    const target = pathOf.get(r.to);
    if (target && r.resolved && !r.path.startsWith(folder)) out.add(target);
  }
  return out;
}

/** The mirrors not refreshed for `days` or more, oldest first, from their meta files (`<tool>.json`). */
export function staleMirrors(metas: { path: string; content: string }[], today: string, days = MIRROR_STALE_DAYS): { tool: string; refreshed: string; days: number }[] {
  const out: { tool: string; refreshed: string; days: number }[] = [];
  for (const m of metas) {
    let meta: Partial<MirrorMeta>;
    try {
      meta = JSON.parse(m.content) as Partial<MirrorMeta>;
    } catch {
      continue;
    }
    if (typeof meta.refreshed !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(meta.refreshed)) continue;
    const age = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${meta.refreshed}T00:00:00Z`)) / 86_400_000);
    if (age >= days) out.push({ tool: meta.tool ?? m.path.split("/").pop()!.replace(/\.json$/, ""), refreshed: meta.refreshed, days: age });
  }
  return out.sort((a, b) => b.days - a.days);
}
