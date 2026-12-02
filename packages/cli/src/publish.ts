/**
 * `plancia publish`: the index of a commit, sent to a Plancia instance. For a repo not on GitHub,
 * where the GitHub App cannot fetch the push: run by hand after a push, or by any CI.
 *
 * It indexes a commit, never the working folder: `git archive` gives the commit's files and core reads them
 * with the same `tarSource` the GitHub App reads its tarball with, so a repo indexed either way gives the
 * same index. The commit is the branch's upstream (what the remote has, as of the last fetch), otherwise
 * HEAD (a CI checkout), otherwise the one `--ref` names. The body is what `POST /api/index` reads
 * (`apps/web/lib/receive.ts`): `{ index, commit, durationMs }` as gzip-compressed JSON, with the token of
 * the workspace as a Bearer header.
 *
 * The only command that uses the network. Kept apart from `main.ts` so the tests run it with a fake `fetch`.
 */
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { buildIndex, parseSchema, type Index } from "@plancia/core";
import { recentCommits } from "@plancia/core/git";
import { MAX_TAR_BYTES, tarSource } from "@plancia/core/tar";

/** The commits sent with the index: the server keeps 90 days and adds them, so a month covers a missed run. */
export const PUBLISH_COMMITS = { days: 30, max: 400 };
/** How long to wait for the instance: it indexes in one transaction, a large repo takes seconds. */
const TIMEOUT_MS = 120_000;

export interface PublishOptions {
  root: string;
  /** A revision to publish; default the upstream of the branch, otherwise HEAD. */
  ref?: string;
  /** A schema file in place of the commit's `.plancia/schema.yaml`. */
  schemaFile?: string;
  /** The address of the instance (`https://plancia.example.com`) or of its endpoint (`…/api/index`). */
  url?: string;
  token?: string;
  /** Build and measure, send nothing: no address or token needed. */
  dryRun?: boolean;
  fetch?: typeof fetch;
}

export interface Built {
  /** What was asked for or chosen (`origin/main`, `HEAD`, a tag), and the commit it is. */
  ref: string;
  commit: string;
  documents: number;
  items: number;
  relations: number;
  commits: number;
  problems: number;
  /** The compressed body. */
  bytes: number;
}

export type PublishResult =
  | ({ status: "dry-run" } & Built)
  | ({ status: "sent"; endpoint: string; indexing: number } & Built)
  | { status: "failed"; reason: PublishFailure; detail?: string; built?: Built };

export type PublishFailure =
  | "no-git"
  | "no-ref"
  | "no-schema"
  | "too-large"
  | "no-url"
  | "bad-url"
  | "insecure-url"
  | "no-token"
  | "redirect"
  | "unreachable"
  | "refused";

const git = (root: string, args: string[], maxBuffer = 16 * 1024 * 1024): Buffer =>
  execFileSync("git", args, { cwd: root, maxBuffer, stdio: ["ignore", "pipe", "ignore"] });

function tryGit(root: string, args: string[]): string | null {
  try {
    return git(root, args).toString("utf8").trim() || null;
  } catch {
    return null;
  }
}

/** The revision to publish and its commit; null when it does not name a commit. */
export function pickCommit(root: string, ref?: string): { ref: string; commit: string } | null {
  const resolve = (r: string) => (r.startsWith("-") ? null : tryGit(root, ["rev-parse", "--verify", "--quiet", `${r}^{commit}`]));
  if (ref !== undefined) {
    const commit = resolve(ref);
    return commit ? { ref, commit } : null;
  }
  const upstream = tryGit(root, ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"]);
  const upstreamCommit = upstream ? resolve(upstream) : null;
  if (upstream && upstreamCommit) return { ref: upstream, commit: upstreamCommit };
  const head = resolve("HEAD");
  return head ? { ref: "HEAD", commit: head } : null;
}

/**
 * Where to send it: `<instance>/api/index` (or the `endpoint` given), over HTTPS (the token travels with it).
 * Plain HTTP only to this machine, for an instance running locally. A string when the address cannot be used,
 * the failure's name.
 */
export function endpointOf(url: string, endpoint = "/api/index"): string | "bad-url" | "insecure-url" {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return "bad-url";
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return u.protocol === "http:" ? "insecure-url" : "bad-url";
  if (u.username || u.password || u.search || u.hash) return "bad-url";
  const base = u.pathname.replace(/\/+$/, "");
  u.pathname = base.endsWith(endpoint) ? base : `${base.replace(/\/api\/[a-z]+$/, "")}${endpoint}`;
  return u.toString();
}

/** The index of a commit, built from its files as `git archive` gives them. */
async function indexCommit(root: string, commit: string, schemaFile?: string): Promise<Index | "no-schema" | "too-large"> {
  let tar: Buffer;
  try {
    tar = git(root, ["archive", "--format=tar", commit], MAX_TAR_BYTES);
  } catch (e) {
    if ((e as { code?: string }).code === "ENOBUFS") return "too-large";
    throw e;
  }
  const source = tarSource(new Uint8Array(tar.buffer, tar.byteOffset, tar.byteLength), { stripFirst: false });
  let schemaText: string;
  try {
    schemaText = schemaFile ? await readFile(schemaFile, "utf8") : await source.read(".plancia/schema.yaml");
  } catch {
    return "no-schema";
  }
  return buildIndex(source, parseSchema(schemaText));
}

export async function publish(o: PublishOptions): Promise<PublishResult> {
  if (!tryGit(o.root, ["rev-parse", "--git-dir"])) return { status: "failed", reason: "no-git" };
  const picked = pickCommit(o.root, o.ref);
  if (!picked) return { status: "failed", reason: "no-ref", detail: o.ref ?? "HEAD" };

  // The address and the token are checked before the work, so a CI misconfigured fails at once.
  let endpoint = "";
  if (!o.dryRun) {
    if (!o.url) return { status: "failed", reason: "no-url" };
    const e = endpointOf(o.url);
    if (e === "bad-url" || e === "insecure-url") return { status: "failed", reason: e, detail: o.url };
    endpoint = e;
    if (!o.token?.trim()) return { status: "failed", reason: "no-token" };
  }

  const t0 = performance.now();
  const index = await indexCommit(o.root, picked.commit, o.schemaFile);
  if (index === "no-schema") return { status: "failed", reason: "no-schema", detail: picked.ref };
  if (index === "too-large") return { status: "failed", reason: "too-large", detail: String(MAX_TAR_BYTES / 1024 / 1024) };
  index.commits = recentCommits(o.root, { ...PUBLISH_COMMITS, ref: picked.commit });
  const durationMs = Math.round(performance.now() - t0);
  const body = gzipSync(JSON.stringify({ index, commit: picked.commit, durationMs }));
  const built: Built = {
    ...picked,
    documents: index.documents.length,
    items: index.items.length,
    relations: index.relations.length,
    commits: index.commits.length,
    problems: index.diagnostics.filter((d) => d.level !== "info").length,
    bytes: body.byteLength,
  };
  if (o.dryRun) return { status: "dry-run", ...built };

  let response: Response;
  try {
    response = await (o.fetch ?? fetch)(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${o.token!.trim()}`, "content-type": "application/gzip" },
      body,
      // A redirect would turn the POST into a GET, or carry the token elsewhere: say where it goes instead.
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const cause = (e as { cause?: { code?: string; message?: string } }).cause;
    return { status: "failed", reason: "unreachable", detail: cause?.code ?? cause?.message ?? (e as Error).message, built };
  }
  if (response.status >= 300 && response.status < 400) {
    return { status: "failed", reason: "redirect", detail: response.headers.get("location") ?? String(response.status), built };
  }
  const answer = (await response.json().catch(() => null)) as { error?: unknown; indexing?: unknown } | null;
  if (!response.ok || typeof answer?.indexing !== "number") {
    const said = typeof answer?.error === "string" ? answer.error : response.statusText || "unexpected answer";
    return { status: "failed", reason: "refused", detail: `${response.status} ${said}`, built };
  }
  return { status: "sent", endpoint, indexing: answer.indexing, ...built };
}
