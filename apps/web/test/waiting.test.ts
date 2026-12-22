import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { GitHubApp } from "../lib/github";
import { askGitHub, waiting, type Checks, type PullRequest, type RepoAnswer } from "../lib/waiting";

const ws = (id: string, over = {}) => ({ id, name: id.toUpperCase(), repo: `acme/${id}`, branch: "main", ...over });
const pull = (number: number, checks: Checks, over: Partial<PullRequest> = {}): PullRequest => ({ number, title: `PR ${number}`, url: `https://github.com/acme/a/pull/${number}`, draft: false, author: "marta", base: "main", checks, createdAt: `2026-01-0${number}T00:00:00Z`, ...over });
const shown = (a: RepoAnswer[]) => waiting(a).map((e) => (e.kind === "branch" ? `${e.ws.id}:${e.ws.branch}` : `${e.ws.id}#${e.pull.number}`));

describe("what waits for a person", () => {
  it("puts red branches first, then what is ready for a yes, oldest first, and leaves drafts out", () => {
    expect(shown([
      { ws: ws("a"), state: { branch: "passed", pulls: [pull(1, "running"), pull(2, "failed"), pull(3, "passed"), pull(4, "passed", { draft: true })] } },
      { ws: ws("b"), state: { branch: "failed", pulls: [pull(1, "passed"), pull(5, "none")] } },
      { ws: ws("c"), state: "permission" },
      { ws: ws("d"), state: null },
    ])).toEqual(["b:main", "b#1", "a#3", "b#5", "a#2", "a#1"]);
  });
  it("shows a pull request once when two workspaces follow the same repo", () => {
    const state = { branch: "failed" as const, pulls: [pull(1, "passed")] };
    expect(shown([{ ws: ws("a"), state }, { ws: ws("a2", { repo: "Acme/A", branch: "product" }), state }])).toEqual(["a:main", "a2:product", "a#1"]);
  });
});

describe("asking GitHub", () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  const app = (appId: number) => ({ appId, privateKey }) as GitHubApp;
  const all = { contents: "read", metadata: "read", pull_requests: "read", checks: "read", statuses: "read" };
  const fake = (graphql: () => Response, permissions: Record<string, string> = all, calls: string[] = []) =>
    (async (url: string, init?: RequestInit) => {
      calls.push(url);
      expect(init?.signal).toBeDefined();
      if (url.includes("/repos/acme/gone/")) return new Response("", { status: 404 });
      if (url.endsWith("/installation")) return Response.json({ id: 9 });
      if (url.endsWith("/access_tokens")) return Response.json({ token: "ghs_x", permissions });
      return graphql();
    }) as typeof fetch;
  const answer = () => Response.json({ data: { repository: {
    branch: { target: { statusCheckRollup: { state: "ERROR" } } },
    pullRequests: { nodes: [{ number: 7, title: "North", url: "https://github.com/acme/a/pull/7", isDraft: false, createdAt: "2026-01-01T00:00:00Z", baseRefName: "main", author: null, commits: { nodes: [{ commit: { statusCheckRollup: { state: "EXPECTED" } } }] } }] },
  } } });

  it("reads branch and pull requests, and keeps the answer for a minute", async () => {
    const calls: string[] = [];
    const f = fake(answer, all, calls);
    const [a] = await askGitHub(app(1), [ws("a")], f);
    expect(a!.state).toEqual({ branch: "failed", pulls: [{ number: 7, title: "North", url: "https://github.com/acme/a/pull/7", draft: false, author: null, base: "main", checks: "running", createdAt: "2026-01-01T00:00:00Z" }] });
    await askGitHub(app(1), [ws("a")], f);
    expect(calls).toHaveLength(3);
  });
  it("says when the App may not read them, without asking", async () => {
    const calls: string[] = [];
    const [a] = await askGitHub(app(2), [ws("a")], fake(answer, { contents: "read", metadata: "read" }, calls));
    expect(a!.state).toBe("permission");
    expect(calls).toHaveLength(2);
  });
  it("never takes a partial or failed answer for nothing to do, and one repo does not hide the others", async () => {
    const partial = () => Response.json({ data: { repository: { branch: null, pullRequests: { nodes: [] } } }, errors: [{ message: "Resource not accessible by integration" }] });
    expect((await askGitHub(app(3), [ws("a")], fake(partial)))[0]!.state).toBeNull();
    const [a, gone] = await askGitHub(app(4), [ws("a"), ws("gone")], fake(answer));
    expect(a!.state).not.toBeNull();
    expect(gone!.state).toBeNull();
  });
});
