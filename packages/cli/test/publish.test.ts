import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildIndex, parseSchema, pruner, type Index } from "@plancia/core";
import { localSource } from "@plancia/core/local";
import { endpointOf, pickCommit, publish } from "../src/publish.ts";

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/main.ts");
const TSX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../node_modules/.bin/tsx");

const SCHEMA = `project: Test
types:
  step:
    source: "roadmap/phase-*.md"
    format: lines
    pattern: '^- (?<status>⬜|✅) (?<id>\\d+\\.\\d+) (?<title>.+)$'
    statuses: { "⬜": to do, "✅": done }
`;

let base: string;
let root: string;
let pushed: string;
const git = (cwd: string, ...a: string[]) =>
  execFileSync("git", ["-c", "user.name=Marta Rossi", "-c", "user.email=marta@example.com", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8" }).trim();
const write = (p: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
  writeFileSync(path.join(root, p), text);
};

/** A fetch that answers like `POST /api/index` and keeps what it was sent. */
function fakeFetch(answer: { status: number; body?: unknown; location?: string }) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const headers = answer.location ? { location: answer.location } : undefined;
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), { status: answer.status, headers });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const sentBody = (init: RequestInit) => JSON.parse(gunzipSync(init.body as Buffer).toString("utf8")) as { index: Index; commit: string; durationMs: number };

beforeAll(() => {
  base = realpathSync(mkdtempSync(path.join(tmpdir(), "plancia-publish-")));
  root = path.join(base, "work");
  mkdirSync(root);
  git(root, "init", "-q", "-b", "main");
  write(".plancia/schema.yaml", SCHEMA);
  write("roadmap/phase-1.md", "# Phase 1\n\n- ✅ 1.1 First\n- ⬜ 1.2 Second\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "First: the roadmap");
  // A remote with the first commit, then a commit not pushed and an edit not committed: neither is published.
  git(base, "init", "-q", "--bare", "-b", "main", "remote.git");
  git(root, "remote", "add", "origin", path.join(base, "remote.git"));
  git(root, "push", "-q", "-u", "origin", "main");
  pushed = git(root, "rev-parse", "HEAD");
  write("roadmap/phase-1.md", "# Phase 1\n\n- ✅ 1.1 First\n- ✅ 1.2 Second\n- ⬜ 1.3 Third\n");
  git(root, "commit", "-q", "-am", "Second: not pushed");
  write("roadmap/phase-1.md", "# Phase 1\n\n- ⬜ 1.9 Only in the working folder\n");
});
afterAll(() => rmSync(base, { recursive: true, force: true }));

describe("pickCommit", () => {
  it("takes the upstream, what the remote has; HEAD or a named revision when asked", () => {
    expect(pickCommit(root)).toEqual({ ref: "origin/main", commit: pushed });
    expect(pickCommit(root, "HEAD")?.commit).toBe(git(root, "rev-parse", "HEAD"));
    expect(pickCommit(root, "no-such-branch")).toBeNull();
    expect(pickCommit(root, "--all")).toBeNull();
  });
});

describe("endpointOf", () => {
  it("adds /api/index, keeps one already there, and refuses what would leak the token", () => {
    expect(endpointOf("https://plancia.example.com")).toBe("https://plancia.example.com/api/index");
    expect(endpointOf("https://example.com/plancia/")).toBe("https://example.com/plancia/api/index");
    expect(endpointOf("https://plancia.example.com/api/index")).toBe("https://plancia.example.com/api/index");
    expect(endpointOf("http://localhost:3000")).toBe("http://localhost:3000/api/index");
    expect(endpointOf("http://plancia.example.com")).toBe("insecure-url");
    expect(endpointOf("https://user:pw@plancia.example.com")).toBe("bad-url");
    expect(endpointOf("ftp://plancia.example.com")).toBe("bad-url");
    expect(endpointOf("plancia.example.com")).toBe("bad-url");
  });
});

describe("publish", () => {
  it("sends the index of the pushed commit, gzip-compressed, with the token and the commits", async () => {
    const { f, calls } = fakeFetch({ status: 200, body: { indexing: 7, documents: 2, items: 2, relations: 0 } });
    const r = await publish({ root, url: "https://plancia.example.com", token: "plc_test ", fetch: f });
    expect(r).toMatchObject({ status: "sent", ref: "origin/main", commit: pushed, indexing: 7, items: 2, endpoint: "https://plancia.example.com/api/index" });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0]!;
    expect(url).toBe("https://plancia.example.com/api/index");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer plc_test");
    expect(init.redirect).toBe("manual");
    const body = sentBody(init);
    expect(body.commit).toBe(pushed);
    expect(Number.isInteger(body.durationMs)).toBe(true);
    expect(body.index.items.map((i) => [i.id, i.status])).toEqual([["1.1", "done"], ["1.2", "to do"]]);
    expect(body.index.commits?.map((c) => c.message)).toEqual(["First: the roadmap"]);
  });

  it("builds the same index as the files of the commit read from disk", async () => {
    const { f, calls } = fakeFetch({ status: 200, body: { indexing: 1 } });
    await publish({ root, ref: "HEAD", url: "https://plancia.example.com", token: "plc_test", fetch: f });
    const clean = path.join(base, "clean");
    git(base, "clone", "-q", root, clean);
    const schema = parseSchema(SCHEMA);
    const fromDisk = await buildIndex(localSource(clean, pruner(schema)), schema);
    const { commits, ...sent } = sentBody(calls[0]!.init).index;
    expect(commits?.map((c) => c.message)).toEqual(["Second: not pushed", "First: the roadmap"]);
    expect(sent).toEqual(fromDisk);
  });

  it("measures without sending on a dry run, with no address or token", async () => {
    const { f, calls } = fakeFetch({ status: 500 });
    const r = await publish({ root, dryRun: true, fetch: f });
    expect(r).toMatchObject({ status: "dry-run", ref: "origin/main", items: 2, documents: 1, commits: 1, problems: 0 });
    expect(r.status === "dry-run" && r.bytes).toBeGreaterThan(0);
    expect(calls).toHaveLength(0);
  });

  it("stops before the work when the address or the token is missing or unsafe", async () => {
    const { f, calls } = fakeFetch({ status: 200, body: { indexing: 1 } });
    expect(await publish({ root, token: "plc_x", fetch: f })).toEqual({ status: "failed", reason: "no-url" });
    expect(await publish({ root, url: "https://p.example.com", fetch: f })).toEqual({ status: "failed", reason: "no-token" });
    expect(await publish({ root, url: "http://p.example.com", token: "plc_x", fetch: f })).toMatchObject({ reason: "insecure-url" });
    expect(await publish({ root, ref: "nope", url: "https://p.example.com", token: "plc_x", fetch: f })).toMatchObject({ reason: "no-ref", detail: "nope" });
    expect(await publish({ root: tmpdir(), url: "https://p.example.com", token: "plc_x", fetch: f })).toMatchObject({ reason: "no-git" });
    expect(calls).toHaveLength(0);
  });

  it("says what the instance answered when it refuses, redirects or is not there", async () => {
    const o = { root, url: "https://p.example.com", token: "plc_x" };
    expect(await publish({ ...o, fetch: fakeFetch({ status: 401, body: { error: "invalid or revoked token" } }).f })).toMatchObject({ status: "failed", reason: "refused", detail: "401 invalid or revoked token" });
    expect(await publish({ ...o, fetch: fakeFetch({ status: 308, location: "https://www.p.example.com/api/index" }).f })).toMatchObject({ reason: "redirect", detail: "https://www.p.example.com/api/index" });
    expect(await publish({ ...o, fetch: fakeFetch({ status: 200, body: { hello: 1 } }).f })).toMatchObject({ reason: "refused" });
    const down = (async () => {
      throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    }) as unknown as typeof fetch;
    expect(await publish({ ...o, fetch: down })).toMatchObject({ reason: "unreachable", detail: "ECONNREFUSED" });
  });

  it("needs the schema in the commit, or one given", async () => {
    const bare = realpathSync(mkdtempSync(path.join(tmpdir(), "plancia-publish-noschema-")));
    try {
      git(bare, "init", "-q", "-b", "main");
      writeFileSync(path.join(bare, "README.md"), "# Hi\n");
      git(bare, "add", "-A");
      git(bare, "commit", "-q", "-m", "No schema");
      expect(await publish({ root: bare, dryRun: true })).toMatchObject({ status: "failed", reason: "no-schema", detail: "HEAD" });
      writeFileSync(path.join(base, "schema.yaml"), SCHEMA);
      expect(await publish({ root: bare, dryRun: true, schemaFile: path.join(base, "schema.yaml") })).toMatchObject({ status: "dry-run", documents: 1 });
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });
});

describe("plancia publish, as a command", () => {
  const run = (args: string[], env: Record<string, string> = {}) =>
    spawnSync(TSX, [CLI, "publish", ...args], { cwd: root, encoding: "utf8", env: { ...process.env, INIT_CWD: root, PLANCIA_LANG: "en", PLANCIA_URL: "", PLANCIA_TOKEN: "", ...env } });

  it("prints what it would send on a dry run", () => {
    const r = run(["--dry-run"]);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(new RegExp(`^Would publish origin/main \\(${pushed.slice(0, 7)}\\): 2 items, 1 documents, 1 commits, [\\d.]+ MB compressed\\. Nothing sent\\.`));
  });

  it("refuses a token on the command line, and says where the address goes", () => {
    const token = run(["--token", "plc_secret"]);
    expect(token.status).toBe(2);
    expect(token.stderr).toContain("PLANCIA_TOKEN");
    const url = run([], { PLANCIA_TOKEN: "plc_x" });
    expect(url.status).toBe(2);
    expect(url.stderr).toContain("No address");
  });
});
