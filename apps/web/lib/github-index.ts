/**
 * Indexing through the GitHub App (D24): a push to a workspace's branch, or a request to index it now,
 * becomes a new index built from the commit's tarball, with the same core as the CLI and `plancia publish`.
 * Nothing runs in the linked repo. The database and GitHub come in as interfaces, for the tests.
 */
import { buildIndex, parseSchema, type Commit, type Index } from "@plancia/core";
import { tarSource } from "@plancia/core/tar";
import type { GitHubClient } from "./github";
import { checkIndex } from "./receive";

export interface IndexStore {
  /** The workspace that follows this repo and branch, or null. */
  workspaceFor(repo: string, branch: string): Promise<string | null>;
  replaceIndex(workspace: string, index: Index, commit: string | null, durationMs: number | null): Promise<number>;
  /** A push that could not be indexed: kept on the workspace for its screens, until the next good one. */
  recordFailure(workspace: string, commit: string, reason: string): Promise<void>;
}

/** The part of GitHub's push event Plancia reads. */
export interface PushEvent {
  ref?: string;
  after?: string;
  deleted?: boolean;
  repository?: { full_name?: string };
  commits?: { id: string; message: string; timestamp: string; author?: { name?: string }; added?: string[]; modified?: string[]; removed?: string[] }[];
}

export type Outcome =
  | { status: "indexed"; workspace: string; commit: string; indexing: number; items: number; durationMs: number }
  | { status: "skipped"; reason: "not-a-branch" | "no-workspace" | "not-installed" | "superseded" | "no-schema" }
  | { status: "failed"; reason: string };

/** The commits of a push, as the index keeps them (newest first, as git log gives them). */
export function pushCommits(event: PushEvent): Commit[] {
  return (event.commits ?? [])
    .map((c) => ({
      sha: c.id,
      author: c.author?.name ?? "",
      date: c.timestamp,
      message: c.message.split("\n")[0] ?? "",
      files: [...(c.added ?? []), ...(c.modified ?? []), ...(c.removed ?? [])].slice(0, 100),
    }))
    .reverse();
}

/** Builds the index of one commit of a repo and saves it for the workspace. */
export async function indexCommit(
  deps: { store: IndexStore; github: GitHubClient },
  target: { workspace: string; repo: string; branch: string; commit: string; commits: Commit[]; token: string },
): Promise<Outcome> {
  const { store, github } = deps;
  const t0 = performance.now();
  // Is this commit still the head of the branch? An older push that fails says nothing about the index on screen.
  const current = async () => {
    try {
      return (await github.head(target.repo, target.branch, target.token)) === target.commit;
    } catch {
      return true; // GitHub unreachable: the failure is worth showing
    }
  };
  // Every failure goes on the screen of the index (0.35), unless a newer push has already replaced this one.
  const fail = async (e: unknown): Promise<Outcome> => {
    const reason = (e instanceof Error ? e.message : String(e)).slice(0, 2000);
    if (!(await current())) return { status: "skipped", reason: "superseded" };
    await store.recordFailure(target.workspace, target.commit, reason).catch((err) => console.error("failure not recorded", err));
    return { status: "failed", reason };
  };

  let index: Index;
  try {
    // A tarball beyond 512 MB uncompressed cannot be read: the error says so (`tar-source.ts`).
    const source = tarSource(await github.tarball(target.repo, target.commit, target.token));
    let schemaText: string;
    try {
      schemaText = await source.read(".plancia/schema.yaml");
    } catch {
      return { status: "skipped", reason: "no-schema" };
    }
    // A schema that does not parse is the commonest: its message says which key, and goes on screen.
    index = await buildIndex(source, parseSchema(schemaText));
  } catch (e) {
    return fail(e);
  }
  index.commits = target.commits;
  const durationMs = Math.round(performance.now() - t0);
  const problem = checkIndex(index);
  if (problem) return fail(new Error(problem));
  // Two pushes close together: the older must not overwrite the newer, which has its own run.
  if (!(await current())) return { status: "skipped", reason: "superseded" };
  try {
    const indexing = await store.replaceIndex(target.workspace, index, target.commit, durationMs);
    return { status: "indexed", workspace: target.workspace, commit: target.commit, indexing, items: index.items.length, durationMs };
  } catch (e) {
    return fail(e);
  }
}

/** A push event from GitHub: indexed when it moves the branch of a workspace. */
export async function indexPush(deps: { store: IndexStore; github: GitHubClient }, event: PushEvent): Promise<Outcome> {
  const repo = event.repository?.full_name;
  const branch = event.ref?.startsWith("refs/heads/") ? event.ref.slice("refs/heads/".length) : null;
  if (!repo || !branch || !event.after || event.deleted) return { status: "skipped", reason: "not-a-branch" };
  const workspace = await deps.store.workspaceFor(repo, branch);
  if (!workspace) return { status: "skipped", reason: "no-workspace" };
  const token = await deps.github.repoToken(repo);
  if (!token) return { status: "skipped", reason: "not-installed" };
  return indexCommit(deps, { workspace, repo, branch, commit: event.after, commits: pushCommits(event), token });
}

/** Indexes a workspace's branch as it is now, with its last 30 days of commits: the first run after linking. */
export async function indexNow(deps: { store: IndexStore; github: GitHubClient }, repo: string, branch: string, now = new Date()): Promise<Outcome> {
  const workspace = await deps.store.workspaceFor(repo, branch);
  if (!workspace) return { status: "skipped", reason: "no-workspace" };
  const token = await deps.github.repoToken(repo);
  if (!token) return { status: "skipped", reason: "not-installed" };
  const commit = await deps.github.head(repo, branch, token);
  const commits = await deps.github.commits(repo, branch, new Date(now.getTime() - 30 * 86_400_000), token);
  return indexCommit(deps, { workspace, repo, branch, commit, commits, token });
}
