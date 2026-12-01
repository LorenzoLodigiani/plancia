import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { INDEX_FORMAT, RELATION_KINDS, STATUS_KINDS, type Index } from "@plancia/core";

/**
 * Receives an index built elsewhere (`plancia publish`, from a repo not on GitHub) and replaces the workspace's index with it.
 * Kept apart from the route and the database so it can be tested without network.
 */

export interface Store {
  /** The workspace of the token (given as SHA-256 hash), or null if it does not exist or was revoked. */
  verifyToken(hash: string): Promise<string | null>;
  replaceIndex(workspace: string, index: Index, commit: string | null, durationMs: number | null): Promise<number>;
}

/** The body `plancia publish` sends (`packages/cli/src/publish.ts`), as JSON, usually gzip-compressed. */
export interface Upload {
  index: Index;
  commit?: string | null;
  durationMs?: number | null;
}

/**
 * Beyond this, uncompressed, the body is refused. The compressed body has a lower ceiling set by the host:
 * Vercel refuses requests over 4.5 MB before they get here, and `plancia publish` says how large its body was.
 */
export const MAX_BYTES = 64 * 1024 * 1024;
/** Beyond these, the index is refused: a repo this large is not what Plancia is for. */
export const LIMITS = { documents: 20_000, items: 100_000, relations: 500_000, commits: 2_000 };

/** What the index endpoint reads of a body, compressed: Vercel stops at 4.5 MB anyway, another host would not. */
export const MAX_BODY = 16 * 1024 * 1024;

/**
 * The body of a request, up to `max` bytes; null beyond. Read as a stream, so a host without a limit of its own
 * never holds more than `max` in memory for a request that lies about its length or sends none.
 */
export async function readLimited(request: Request, max: number): Promise<Buffer | null> {
  const declared = Number(request.headers.get("content-length") ?? NaN);
  if (Number.isFinite(declared) && declared > max) return null;
  if (!request.body) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function receiveIndex(request: Request, store: Store): Promise<Response> {
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return fail(401, "missing token");
  const workspace = await store.verifyToken(hashToken(token));
  if (!workspace) return fail(401, "invalid or revoked token");

  const raw = await readLimited(request, MAX_BODY);
  if (!raw) return fail(413, `body larger than ${MAX_BODY / 1024 / 1024} MB`);
  let upload: Upload;
  try {
    const gzip = raw[0] === 0x1f && raw[1] === 0x8b;
    const text = (gzip ? gunzipSync(raw, { maxOutputLength: MAX_BYTES }) : raw).toString("utf8");
    upload = JSON.parse(text) as Upload;
  } catch {
    return fail(400, "unreadable body: expected JSON, optionally gzip-compressed");
  }

  const problem = checkIndex(upload?.index);
  if (problem) return fail(400, problem);

  try {
    const id = await store.replaceIndex(workspace, upload.index, typeof upload.commit === "string" ? upload.commit : null, Number.isFinite(upload.durationMs) ? upload.durationMs! : null);
    const { documents, items, relations } = upload.index;
    return Response.json({ indexing: id, documents: documents.length, items: items.length, relations: relations.length });
  } catch (e) {
    // The details go to the server log, not to the caller.
    console.error("index not saved", e);
    return fail(500, "index not saved");
  }
}

/** The shape the database relies on: arrays of objects with the fields that are not nullable. */
export function checkIndex(ix: unknown): string | null {
  if (!ix || typeof ix !== "object") return "missing index";
  const i = ix as Record<string, unknown>;
  // An index without `format` comes from an indexer older than the field: same shape as format 1.
  if (i.format !== undefined && i.format !== INDEX_FORMAT) {
    return `index format ${String(i.format)} not supported (this Plancia reads format ${INDEX_FORMAT}): the indexer and the web app are out of step, update the older one`;
  }
  for (const k of ["documents", "items", "relations"] as const) {
    if (!Array.isArray(i[k])) return `index without ${k}`;
    if ((i[k] as unknown[]).length > LIMITS[k]) return `too many ${k} (more than ${LIMITS[k]})`;
  }
  if (i.commits !== undefined && (!Array.isArray(i.commits) || i.commits.length > LIMITS.commits)) return "invalid commits";
  const str = (v: unknown) => typeof v === "string";
  // The database keeps lines and sizes as int4: a fraction or a number beyond it would fail there, as a 500.
  const num = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 2_147_483_647;
  for (const d of i.documents as Record<string, unknown>[]) {
    if (!d || !str(d.key) || !str(d.path) || !str(d.title) || !num(d.tokens) || !num(d.bytes) || !str(d.content)) return "invalid document";
  }
  for (const o of i.items as Record<string, unknown>[]) {
    if (!o || !str(o.key) || !str(o.type) || !str(o.title) || !str(o.path) || !num(o.line) || !num(o.endLine)) return "invalid item";
    if (o.kind !== undefined && o.kind !== null && !(STATUS_KINDS as readonly unknown[]).includes(o.kind)) return "invalid item";
  }
  for (const l of i.relations as Record<string, unknown>[]) {
    if (!l || !str(l.from) || !str(l.to) || !(RELATION_KINDS as readonly unknown[]).includes(l.kind) || !str(l.path) || !num(l.line) || typeof l.resolved !== "boolean") return "invalid relation";
  }
  // What the screens read besides the three tables: a wrong shape here would break a page, not the database.
  const obj = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
  const optional = (v: unknown, ok: (x: unknown) => boolean) => v === undefined || v === null || ok(v);
  for (const d of i.documents as Record<string, unknown>[]) {
    if (!optional(d.headings, (h) => Array.isArray(h) && h.every((x) => obj(x) && str((x as Record<string, unknown>).text) && num((x as Record<string, unknown>).level)))) return "invalid document";
  }
  for (const o of i.items as Record<string, unknown>[]) {
    if (!optional(o.fields, obj) || !optional(o.id, str) || !optional(o.status, str) || !optional(o.elsewhere, Array.isArray)) return "invalid item";
  }
  if (!optional(i.diagnostics, (v) => Array.isArray(v) && v.every((d) => obj(d) && str((d as Record<string, unknown>).code) && str((d as Record<string, unknown>).message) && ["error", "warning", "info"].includes((d as Record<string, unknown>).level as string)))) return "invalid diagnostics";
  if (!optional(i.views, (v) => Array.isArray(v) && v.every(obj))) return "invalid views";
  if (!optional(i.labels, obj) || !optional(i.roles, obj)) return "invalid labels or roles";
  const entries = (v: unknown) => Array.isArray(v) && v.every((e) => obj(e) && str((e as Record<string, unknown>).key) && str((e as Record<string, unknown>).title));
  if (!optional(i.summary, (s) => obj(s) && Array.isArray((s as Record<string, unknown>).statuses) && num((s as Record<string, unknown>).openDecisions) && entries((s as Record<string, unknown>).blockers) && entries((s as Record<string, unknown>).deadlines))) return "invalid summary";
  if (Array.isArray(i.commits) && !i.commits.every((c) => obj(c) && str(c.sha) && str(c.author) && str(c.date) && !Number.isNaN(Date.parse(c.date)) && str(c.message) && optional(c.files, (f) => Array.isArray(f) && f.every(str))))
    return "invalid commits";
  // Keys are unique per workspace in the database: the same key twice is refused here, not by a constraint.
  const twice = (list: Record<string, unknown>[]) => new Set(list.map((x) => x.key)).size !== list.length;
  if (twice(i.documents as Record<string, unknown>[])) return "the same document key twice";
  if (twice(i.items as Record<string, unknown>[])) return "the same item key twice";
  return null;
}

function fail(status: number, message: string): Response {
  return Response.json({ error: message }, { status });
}
