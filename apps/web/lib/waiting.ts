import { githubClient, type GitHubApp } from "./github";
import type { Workspace } from "./data";

/**
 * What waits for a person on GitHub, across projects: open pull requests, and branches whose checks are red.
 * Asked of GitHub when the overview is opened, never stored. The caller passes only the workspaces the
 * user can read: nothing here checks access.
 */

export type Checks = "passed" | "failed" | "running" | "none";

export interface PullRequest {
  number: number;
  title: string;
  url: string;
  draft: boolean;
  author: string | null;
  base: string;
  checks: Checks;
  createdAt: string;
}

export interface RepoState {
  /** The checks of the last commit on the workspace's branch. */
  branch: Checks;
  pulls: PullRequest[];
}

type Repo = Pick<Workspace, "id" | "name" | "repo" | "branch">;
/** A repo's state; "permission" when the App may not read pull requests or checks, null when GitHub did not answer or the App is not installed. */
export type RepoAnswer = { ws: Repo; state: RepoState | "permission" | null };

export type WaitingEntry = { kind: "branch"; ws: Repo; url: string } | { kind: "pull"; ws: Repo; pull: PullRequest };

/** The permissions the view needs beyond the ones indexing does. An App created before them does not have them. */
const NEEDED = ["pull_requests", "checks", "statuses"];

/** Red branches first, then the pull requests ready for a yes, the ones without checks, the red ones, those still running; oldest first. Drafts wait for nobody. */
export function waiting(answers: RepoAnswer[]): WaitingEntry[] {
  const order: Record<Checks, number> = { passed: 1, none: 2, failed: 3, running: 4 };
  const rank = (e: WaitingEntry) => (e.kind === "branch" ? 0 : order[e.pull.checks]);
  const since = (e: WaitingEntry) => (e.kind === "branch" ? "" : e.pull.createdAt);
  const entries: WaitingEntry[] = [];
  const seen = new Set<string>();
  for (const { ws, state } of answers) {
    if (!state || state === "permission") continue;
    if (state.branch === "failed") entries.push({ kind: "branch", ws, url: `https://github.com/${ws.repo}/commits/${encodeURIComponent(ws.branch)}` });
    // Two workspaces can follow two branches of one repo: its pull requests appear once.
    if (seen.has(ws.repo.toLowerCase())) continue;
    seen.add(ws.repo.toLowerCase());
    for (const pull of state.pulls) if (!pull.draft) entries.push({ kind: "pull", ws, pull });
  }
  return entries.sort((a, b) => rank(a) - rank(b) || since(a).localeCompare(since(b)) || a.ws.name.localeCompare(b.ws.name));
}

const TIMEOUT = 5000;
const FRESH = 60_000;
const kept = new Map<string, { at: number; state: RepoAnswer["state"] }>();

/** Asks GitHub about each repo, all together. An answer is kept for a minute; a repo that fails does not hide the others. */
export async function askGitHub(app: GitHubApp, repos: Repo[], f: typeof fetch = fetch): Promise<RepoAnswer[]> {
  const signal = AbortSignal.timeout(TIMEOUT);
  const gh = githubClient(app, ((url: string, init?: RequestInit) => f(url, { ...init, signal })) as typeof fetch);
  return Promise.all(
    repos.map(async (ws) => {
      const key = `${app.appId}|${ws.repo}|${ws.branch}`;
      const known = kept.get(key);
      if (known && Date.now() - known.at < FRESH) return { ws, state: known.state };
      try {
        const access = await gh.repoAccess(ws.repo);
        const state = !access ? null : NEEDED.some((p) => !access.permissions[p]) ? ("permission" as const) : await gh.open(ws.repo, ws.branch, access.token);
        kept.set(key, { at: Date.now(), state });
        return { ws, state };
      } catch (e) {
        console.error(`waiting: ${ws.repo}: ${e instanceof Error ? e.message : e}`);
        return { ws, state: null };
      }
    }),
  );
}
