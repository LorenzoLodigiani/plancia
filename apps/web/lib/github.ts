/**
 * Plancia's GitHub App: the client of GitHub's API the web app needs, and the checks on what GitHub
 * sends. Server side only. Kept apart from the routes so it can be tested with a fake `fetch`.
 */
import { createHmac, createSign, timingSafeEqual } from "node:crypto";
import type { Checks, RepoState } from "./waiting";

/** The App as GitHub returns it when it is created from the manifest, and as the database keeps it. */
export interface GitHubApp {
  appId: number;
  slug: string;
  name: string;
  htmlUrl: string;
  owner: string;
  clientId: string;
  clientSecret: string;
  webhookSecret: string;
  privateKey: string;
}

type Fetch = typeof fetch;
const API = "https://api.github.com";
const base64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** The App's own token: a JWT signed with its private key, valid for nine minutes (GitHub allows ten). */
export function appJwt(appId: number, privateKey: string, now = Date.now()): string {
  const iat = Math.floor(now / 1000) - 60; // clocks drift: GitHub advises a minute in the past
  const head = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = base64url(JSON.stringify({ iat, exp: iat + 540, iss: String(appId) }));
  const sign = createSign("RSA-SHA256");
  sign.update(`${head}.${body}`);
  return `${head}.${body}.${base64url(sign.sign(privateKey))}`;
}

/** Whether a webhook body was signed with the App's secret (`X-Hub-Signature-256`). */
export function validSignature(secret: string, body: string, header: string | null): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const want = Buffer.from(`sha256=${createHmac("sha256", secret).update(body).digest("hex")}`);
  const got = Buffer.from(header);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** What the web app asks GitHub for: only reading, and only through an installation on the repo. */
export function manifest(baseUrl: string, name: string) {
  const url = baseUrl.replace(/\/$/, "");
  return {
    name,
    url,
    hook_attributes: { url: `${url}/api/github`, active: true },
    redirect_url: `${url}/setup/github/created`,
    setup_url: `${url}/setup/github`,
    setup_on_update: true,
    public: false,
    // Indexing reads, and the web app never writes. The last three are for what waits on the overview.
    default_permissions: { contents: "read", metadata: "read", pull_requests: "read", checks: "read", statuses: "read" },
    default_events: ["push"],
  };
}

export class GitHubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const OPEN = `query($owner: String!, $name: String!, $branch: String!) {
  repository(owner: $owner, name: $name) {
    branch: ref(qualifiedName: $branch) { target { ... on Commit { statusCheckRollup { state } } } }
    pullRequests(states: OPEN, first: 50, orderBy: { field: CREATED_AT, direction: ASC }) {
      nodes { number title url isDraft createdAt baseRefName author { login } commits(last: 1) { nodes { commit { statusCheckRollup { state } } } } }
    }
  }
}`;
type Rollup = { state: string } | null;
interface OpenAnswer {
  branch: { target: { statusCheckRollup?: Rollup } | null } | null;
  pullRequests: { nodes: { number: number; title: string; url: string; isDraft: boolean; createdAt: string; baseRefName: string; author: { login: string } | null; commits: { nodes: { commit: { statusCheckRollup: Rollup } }[] } }[] };
}

/** GitHub's five states of the checks of a commit, as the four the screen shows. */
const checksOf = (r: Rollup | undefined): Checks => (!r ? "none" : r.state === "SUCCESS" ? "passed" : r.state === "FAILURE" || r.state === "ERROR" ? "failed" : "running");

export function githubClient(app: Pick<GitHubApp, "appId" | "privateKey">, f: Fetch = fetch) {
  async function call(path: string, token: string, init: RequestInit & { accept?: string } = {}): Promise<Response> {
    const r = await f(`${API}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, accept: init.accept ?? "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "plancia" },
    });
    if (!r.ok) throw new GitHubError(r.status, `GitHub ${init.method ?? "GET"} ${path}: ${r.status}`);
    return r;
  }
  const jwt = () => appJwt(app.appId, app.privateKey);
  return {
    /** A token for one repo, through the installation that covers it; null when the App is not installed there. */
    async repoToken(repo: string): Promise<string | null> {
      return (await this.repoAccess(repo))?.token ?? null;
    },
    /** The same token, with what the installation was allowed (`{ contents: "read", … }`). */
    async repoAccess(repo: string): Promise<{ token: string; permissions: Record<string, string> } | null> {
      let installation: { id: number };
      try {
        installation = (await (await call(`/repos/${repo}/installation`, jwt())).json()) as { id: number };
      } catch (e) {
        if (e instanceof GitHubError && e.status === 404) return null;
        throw e;
      }
      const r = await call(`/app/installations/${installation.id}/access_tokens`, jwt(), { method: "POST" });
      const { token, permissions } = (await r.json()) as { token: string; permissions?: Record<string, string> };
      return { token, permissions: permissions ?? {} };
    },
    /** The commit a branch points to now. */
    async head(repo: string, branch: string, token: string): Promise<string> {
      const r = await call(`/repos/${repo}/commits/${encodeURIComponent(branch)}`, token, { accept: "application/vnd.github.sha" });
      return (await r.text()).trim();
    },
    /** The open pull requests and the checks of a branch, in one call. */
    async open(repo: string, branch: string, token: string): Promise<RepoState> {
      const [owner, name] = repo.split("/");
      const r = await call("/graphql", token, { method: "POST", body: JSON.stringify({ query: OPEN, variables: { owner, name, branch: `refs/heads/${branch}` } }) });
      const { data, errors } = (await r.json()) as { data?: { repository: OpenAnswer | null }; errors?: { message: string }[] };
      // GitHub can answer in part: a missing piece would read as "nothing waits".
      if (errors?.length || !data?.repository) throw new GitHubError(r.status, `GitHub graphql ${repo}: ${errors?.[0]?.message ?? "no repository"}`);
      const { branch: ref, pullRequests } = data.repository;
      return {
        branch: checksOf(ref?.target?.statusCheckRollup),
        pulls: pullRequests.nodes.map((p) => ({
          number: p.number,
          title: p.title,
          url: p.url,
          draft: p.isDraft,
          author: p.author?.login ?? null,
          base: p.baseRefName,
          checks: checksOf(p.commits.nodes[0]?.commit.statusCheckRollup),
          createdAt: p.createdAt,
        })),
      };
    },
    /** The files of a commit as a gzip tarball (GitHub answers with a redirect, which fetch follows). */
    async tarball(repo: string, ref: string, token: string): Promise<Uint8Array> {
      const r = await call(`/repos/${repo}/tarball/${ref}`, token);
      return new Uint8Array(await r.arrayBuffer());
    },
    /** The commits of a branch since a date, newest first, without the files they touched (one call, not one per commit). */
    async commits(repo: string, branch: string, since: Date, token: string): Promise<{ sha: string; author: string; date: string; message: string; files: string[] }[]> {
      const r = await call(`/repos/${repo}/commits?sha=${encodeURIComponent(branch)}&since=${since.toISOString()}&per_page=100`, token);
      const list = (await r.json()) as { sha: string; commit: { author: { name: string; date: string }; message: string } }[];
      return list.map((c) => ({ sha: c.sha, author: c.commit.author.name, date: c.commit.author.date, message: c.commit.message.split("\n")[0] ?? "", files: [] }));
    },
  };
}
export type GitHubClient = ReturnType<typeof githubClient>;

/** Turns the code GitHub gives after the manifest flow into the App's credentials. Valid once, for an hour. */
export async function convertManifest(code: string, f: Fetch = fetch): Promise<GitHubApp> {
  const r = await f(`${API}/app-manifests/${encodeURIComponent(code)}/conversions`, {
    method: "POST",
    headers: { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "plancia" },
  });
  if (!r.ok) throw new GitHubError(r.status, `GitHub could not create the App (${r.status})`);
  const a = (await r.json()) as { id: number; slug: string; name: string; html_url: string; owner: { login: string }; client_id: string; client_secret: string; webhook_secret: string; pem: string };
  return { appId: a.id, slug: a.slug, name: a.name, htmlUrl: a.html_url, owner: a.owner.login, clientId: a.client_id, clientSecret: a.client_secret, webhookSecret: a.webhook_secret, privateKey: a.pem };
}
