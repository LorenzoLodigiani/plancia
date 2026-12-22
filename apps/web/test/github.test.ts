import { execFileSync } from "node:child_process";
import { createHmac, createVerify, generateKeyPairSync } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Index } from "@plancia/core";
import { describe, expect, it } from "vitest";
import { appJwt, convertManifest, githubClient, manifest, validSignature, type GitHubClient } from "../lib/github";
import { indexNow, indexPush, pushCommits, type IndexStore, type PushEvent } from "../lib/github-index";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs1", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });

/** The demo as GitHub would give it: one top folder, gzip. */
function demoTarball(without: string[] = [], files: Record<string, string> = {}): Uint8Array {
  const dir = mkdtempSync(path.join(tmpdir(), "plancia-gh-"));
  cpSync(DEMO, path.join(dir, "acme-demo-abc"), { recursive: true });
  for (const p of without) rmSync(path.join(dir, "acme-demo-abc", p), { recursive: true });
  for (const [p, text] of Object.entries(files)) writeFileSync(path.join(dir, "acme-demo-abc", p), text);
  const out = path.join(dir, "t.tar.gz");
  execFileSync("tar", ["-czf", out, "-C", dir, "acme-demo-abc"], { env: { ...process.env, COPYFILE_DISABLE: "1" } });
  return new Uint8Array(readFileSync(out));
}

describe("the App's credentials and signatures", () => {
  it("signs a JWT GitHub accepts: RS256, issued a minute back, nine minutes long", () => {
    const now = Date.UTC(2026, 10, 30, 12);
    const [head, body, sig] = appJwt(42, privateKey, now).split(".") as [string, string, string];
    expect(JSON.parse(Buffer.from(head, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    const claims = JSON.parse(Buffer.from(body, "base64url").toString());
    expect(claims).toEqual({ iss: "42", iat: now / 1000 - 60, exp: now / 1000 - 60 + 540 });
    const v = createVerify("RSA-SHA256");
    v.update(`${head}.${body}`);
    expect(v.verify(publicKey, Buffer.from(sig, "base64url"))).toBe(true);
  });

  it("accepts only bodies signed with the webhook secret", () => {
    const body = '{"zen":"ok"}';
    const good = `sha256=${createHmac("sha256", "s3cret").update(body).digest("hex")}`;
    expect(validSignature("s3cret", body, good)).toBe(true);
    expect(validSignature("other", body, good)).toBe(false);
    expect(validSignature("s3cret", `${body} `, good)).toBe(false);
    expect(validSignature("s3cret", body, null)).toBe(false);
    expect(validSignature("s3cret", body, "sha1=abc")).toBe(false);
  });

  it("describes an App that only reads and hears about pushes", () => {
    const m = manifest("https://plancia.example.com/", "Plancia example");
    expect(m.hook_attributes.url).toBe("https://plancia.example.com/api/github");
    expect(m.redirect_url).toBe("https://plancia.example.com/setup/github/created");
    expect(m.default_permissions).toEqual({ contents: "read", metadata: "read", pull_requests: "read", checks: "read", statuses: "read" });
    expect(m.default_events).toEqual(["push"]);
    expect(m.public).toBe(false);
  });

  it("turns the manifest code into the App's keys", async () => {
    const fake = (async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://api.github.com/app-manifests/c0de/conversions");
      expect(init?.method).toBe("POST");
      return Response.json({ id: 7, slug: "plancia-x", name: "Plancia x", html_url: "https://github.com/apps/plancia-x", owner: { login: "acme" }, client_id: "Iv1", client_secret: "cs", webhook_secret: "whs", pem: "PEM" });
    }) as typeof fetch;
    expect(await convertManifest("c0de", fake)).toEqual({ appId: 7, slug: "plancia-x", name: "Plancia x", htmlUrl: "https://github.com/apps/plancia-x", owner: "acme", clientId: "Iv1", clientSecret: "cs", webhookSecret: "whs", privateKey: "PEM" });
  });
});

describe("the GitHub client", () => {
  it("finds the installation of a repo, or says it is not installed", async () => {
    const calls: string[] = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/repos/acme/demo/installation")) return Response.json({ id: 99 });
      if (url.endsWith("/app/installations/99/access_tokens")) return Response.json({ token: "ghs_x" });
      return new Response("not found", { status: 404 });
    }) as typeof fetch;
    const gh = githubClient({ appId: 1, privateKey }, fake);
    expect(await gh.repoToken("acme/demo")).toBe("ghs_x");
    expect(await gh.repoToken("acme/other")).toBeNull();
    expect(calls).toContain("POST https://api.github.com/app/installations/99/access_tokens");
  });
});

// ---------------------------------------------------------------- indexing a push

const HEAD = "a1b2c3";
function fakes(opts: { installed?: boolean; head?: string; tar?: Uint8Array; saveFails?: boolean } = {}) {
  const saved: { workspace: string; index: Index; commit: string | null }[] = [];
  const failures: { workspace: string; commit: string; reason: string }[] = [];
  const store: IndexStore = {
    workspaceFor: async (repo, branch) => (repo.toLowerCase() === "acme/demo" && branch === "main" ? "ws-1" : null),
    replaceIndex: async (workspace, index, commit) => {
      if (opts.saveFails) throw new Error("unsupported Unicode escape sequence");
      return saved.push({ workspace, index, commit });
    },
    recordFailure: async (workspace, commit, reason) => void failures.push({ workspace, commit, reason }),
  };
  const tar = opts.tar ?? demoTarball();
  const github = {
    repoToken: async () => (opts.installed === false ? null : "ghs_x"),
    head: async () => opts.head ?? HEAD,
    tarball: async (_r: string, ref: string) => {
      expect(ref).toBe(HEAD);
      return tar;
    },
    commits: async () => [{ sha: HEAD, author: "Marta", date: "2026-11-30T10:00:00Z", message: "D3: North", files: [] }],
  } as unknown as GitHubClient;
  return { store, github, saved, failures };
}

const push = (over: Partial<PushEvent> = {}): PushEvent => ({
  ref: "refs/heads/main",
  after: HEAD,
  repository: { full_name: "acme/demo" },
  commits: [
    { id: "c1", message: "First\n\nbody", timestamp: "2026-11-30T09:00:00Z", author: { name: "Luca" }, added: ["a.md"], modified: [], removed: [] },
    { id: HEAD, message: "D3: North", timestamp: "2026-11-30T10:00:00Z", author: { name: "Marta" }, added: [], modified: ["work/decisions.md"], removed: ["old.md"] },
  ],
  ...over,
});

describe("indexing a push", () => {
  it("indexes the pushed commit of the workspace's branch, with the push's commits newest first", async () => {
    const f = fakes();
    const r = await indexPush(f, push());
    expect(r).toMatchObject({ status: "indexed", workspace: "ws-1", commit: HEAD });
    expect(f.saved).toHaveLength(1);
    expect(f.saved[0]!.index.items.length).toBeGreaterThan(20);
    expect(f.saved[0]!.index.commits?.map((c) => [c.sha, c.message, c.files])).toEqual([
      [HEAD, "D3: North", ["work/decisions.md", "old.md"]],
      ["c1", "First", ["a.md"]],
    ]);
  });

  it("skips what is not the branch of a workspace, a deleted branch, a repo without the App", async () => {
    expect(await indexPush(fakes(), push({ ref: "refs/tags/v1" }))).toEqual({ status: "skipped", reason: "not-a-branch" });
    expect(await indexPush(fakes(), push({ deleted: true }))).toEqual({ status: "skipped", reason: "not-a-branch" });
    expect(await indexPush(fakes(), push({ ref: "refs/heads/dev" }))).toEqual({ status: "skipped", reason: "no-workspace" });
    expect(await indexPush(fakes({ installed: false }), push())).toEqual({ status: "skipped", reason: "not-installed" });
  });

  it("does not let an older push overwrite a newer one", async () => {
    const f = fakes({ head: "newer" });
    expect(await indexPush(f, push())).toEqual({ status: "skipped", reason: "superseded" });
    expect(f.saved).toHaveLength(0);
  });

  it("says so when the repo has no schema", async () => {
    expect(await indexPush(fakes({ tar: demoTarball([".plancia"]) }), push())).toEqual({ status: "skipped", reason: "no-schema" });
  });

  it("keeps why a push was not indexed, for the screen of the index", async () => {
    const f = fakes({ tar: demoTarball([], { ".plancia/schema.yaml": "project: X\ntypes:\n  t: { source: a.md, format: nope }\n" }) });
    const r = await indexPush(f, push());
    expect(r).toMatchObject({ status: "failed" });
    expect(f.saved).toHaveLength(0);
    expect(f.failures).toMatchObject([{ workspace: "ws-1", commit: HEAD, reason: expect.stringContaining("types.t.format") }]);
  });

  it("keeps a failure of the database too, and none for a push a newer one replaced", async () => {
    const f = fakes({ saveFails: true });
    expect(await indexPush(f, push())).toMatchObject({ status: "failed", reason: "unsupported Unicode escape sequence" });
    expect(f.failures).toHaveLength(1);
    const old = fakes({ head: "newer", tar: demoTarball([], { ".plancia/schema.yaml": "project: X\ntypes:\n  t: { source: a.md, format: nope }\n" }) });
    expect(await indexPush(old, push())).toEqual({ status: "skipped", reason: "superseded" });
    expect(old.failures).toHaveLength(0);
  });

  it("indexes the branch as it is now, with the recent commits, for the first run", async () => {
    const f = fakes();
    expect(await indexNow(f, "acme/demo", "main")).toMatchObject({ status: "indexed", commit: HEAD });
    expect(f.saved[0]!.index.commits?.[0]?.author).toBe("Marta");
  });

  it("keeps a push's commit list in git's order", () => {
    expect(pushCommits(push()).map((c) => c.sha)).toEqual([HEAD, "c1"]);
    expect(pushCommits({})).toEqual([]);
  });
});
