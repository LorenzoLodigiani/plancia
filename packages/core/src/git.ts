import { execFileSync } from "node:child_process";
import type { Commit } from "./model.ts";

const COMMIT_SEP = "\x1e";
const FIELD_SEP = "\x1f";

/**
 * The latest commits of the repo in `root`, newest first: author, date, message and files touched.
 * Works on a partial clone without blobs too (`--filter=blob:none`): only commits and trees are needed.
 * If `root` is not a git repo, or git is missing, returns an empty list. When `root` is a folder inside a
 * bigger repo (the demo inside Plancia's), only the commits that touched it count, with paths relative to it.
 * `ref` reads the history of another commit than HEAD (`plancia publish` reads the one it sends).
 */
export function recentCommits(root: string, { days = 14, max = 200, ref = "HEAD" } = {}): Commit[] {
  if (ref.startsWith("-")) return []; // a revision, never an option of git log
  let output: string;
  try {
    output = execFileSync(
      "git",
      ["log", ref, `--since=${days}.days`, `-n${max}`, "--no-merges", "--no-renames", "--name-only", "--relative", `--format=${COMMIT_SEP}%H${FIELD_SEP}%an${FIELD_SEP}%aI${FIELD_SEP}%s`, "--", "."],
      { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
    );
  } catch {
    return [];
  }
  return output
    .split(COMMIT_SEP)
    .filter((b) => b.trim())
    .map((block) => {
      const [head = "", ...lines] = block.split("\n");
      const [sha = "", author = "", date = "", message = ""] = head.split(FIELD_SEP);
      return { sha, author, date, message, files: lines.map((r) => r.trim()).filter(Boolean).slice(0, 100) };
    })
    .filter((c) => c.sha);
}

type Run = (args: string[], input?: string) => Buffer;

const runner = (root: string): Run => (args, input) =>
  execFileSync("git", ["-c", "core.quotePath=false", ...args], { cwd: root, input, maxBuffer: 512 * 1024 * 1024, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "ignore"] });

/** Commits with the files they touched (`--name-status`), in the order `git log` gave them. */
function parseLog(log: string, fields: number): { head: string[]; files: { path: string; status: string }[] }[] {
  return log
    .split(COMMIT_SEP)
    .filter((b) => b.trim())
    .map((block) => {
      const [first = "", ...lines] = block.split("\n");
      const head = first.split(FIELD_SEP);
      while (head.length < fields) head.push("");
      const files = lines
        .map((l) => /^([A-Z])\d*\t(.+)$/.exec(l.trim()))
        .filter((m): m is RegExpExecArray => m !== null)
        .map((m) => ({ path: m[2]!, status: m[1]! }));
      return { head, files };
    })
    .filter((c) => c.head[0]);
}

/** Many file versions (`<rev>:<path>`) in one `git cat-file --batch`; null for what does not exist. */
function readBlobs(run: Run, wanted: string[]): Map<string, string | null> {
  const blobs = new Map<string, string | null>();
  if (!wanted.length) return blobs;
  const out = run(["cat-file", "--batch"], `${wanted.join("\n")}\n`);
  let at = 0;
  for (const w of wanted) {
    const nl = out.indexOf(10, at);
    if (nl === -1) break;
    const size = /^[0-9a-f]+ blob (\d+)$/.exec(out.subarray(at, nl).toString());
    if (!size) {
      blobs.set(w, null);
      at = nl + 1;
      continue;
    }
    const n = Number(size[1]);
    blobs.set(w, out.subarray(nl + 1, nl + 1 + n).toString("utf8"));
    at = nl + 1 + n + 1;
  }
  return blobs;
}

const pathspecs = (globs: string[]) => globs.map((g) => `:(glob)${g}`);

/**
 * The history of the files that match `globs`, for the changelog: every commit of the current branch that
 * touched them, oldest first, with those files as the commit left them. Merges count as one commit on the
 * branch (`--first-parent`), dated when the work arrived. Empty outside a git repo; `shallow` when the clone is cut.
 */
export function fileHistory(root: string, globs: string[]): { commits: { sha: string; date: string; message: string; files: { path: string; content: string | null }[] }[]; shallow: boolean } {
  const run = runner(root);
  let shallow = false;
  try {
    shallow = run(["rev-parse", "--is-shallow-repository"]).toString().trim() === "true";
    const log = run([
      "log", "--reverse", "--first-parent", "--diff-merges=first-parent", "--no-renames", "--name-status",
      `--format=${COMMIT_SEP}%H${FIELD_SEP}%aI${FIELD_SEP}%s`, "--", ...pathspecs(globs),
    ]).toString();
    const commits = parseLog(log, 3);
    const blobs = readBlobs(run, commits.flatMap((c) => c.files.filter((f) => f.status !== "D").map((f) => `${c.head[0]}:${f.path}`)));
    return {
      shallow,
      commits: commits.map(({ head: [sha = "", date = "", message = ""], files }) => ({
        sha,
        date,
        message,
        files: files.map((f) => ({ path: f.path, content: f.status === "D" ? null : (blobs.get(`${sha}:${f.path}`) ?? null) })),
      })),
    };
  } catch {
    return { commits: [], shallow: false };
  }
}

/** A recent commit with the files it touched as they were before and after it. */
export interface CommitChange {
  sha: string;
  author: string;
  /** ISO 8601 */
  date: string;
  message: string;
  /** False when the commit is on the upstream branch and not yet in the local one (`git pull` brings it). */
  pulled: boolean;
  files: { path: string; before: string | null; after: string | null }[];
}

/**
 * The commits of the last `days` that touched the files matching `globs`, newest first, each with those
 * files before and after it: what the local branch has, and what its upstream has that was not pulled yet
 * (as far as the last fetch knows). The first commit of the repo is not a change. Empty outside a git repo.
 */
export function recentChanges(root: string, globs: string[], { days = 7, max = 100 } = {}): CommitChange[] {
  const run = runner(root);
  try {
    let upstream = false;
    try {
      upstream = run(["rev-parse", "--verify", "--quiet", "@{upstream}"]).toString().trim() !== "";
    } catch {
      /* no upstream: the local branch only */
    }
    const refs = upstream ? ["HEAD", "@{upstream}"] : ["HEAD"];
    const log = run([
      "log", ...refs, `--since=${days}.days`, `-n${max}`, "--no-merges", "--no-renames", "--name-status",
      `--format=${COMMIT_SEP}%H${FIELD_SEP}%an${FIELD_SEP}%aI${FIELD_SEP}%s${FIELD_SEP}%P`, "--", ...pathspecs(globs),
    ]).toString();
    const notPulled = new Set(upstream ? run(["rev-list", "HEAD..@{upstream}"]).toString().split("\n").filter(Boolean) : []);
    // The first commit of a repo creates it: nothing in it is a change.
    const commits = parseLog(log, 5).filter((c) => c.head[4]);
    const blobs = readBlobs(run, commits.flatMap((c) => c.files.flatMap((f) => [
      ...(f.status === "A" ? [] : [`${c.head[0]}^:${f.path}`]),
      ...(f.status === "D" ? [] : [`${c.head[0]}:${f.path}`]),
    ])));
    return commits.map(({ head: [sha = "", author = "", date = "", message = ""], files }) => ({
      sha,
      author,
      date,
      message,
      pulled: !notPulled.has(sha),
      files: files.map((f) => ({
        path: f.path,
        before: f.status === "A" ? null : (blobs.get(`${sha}^:${f.path}`) ?? null),
        after: f.status === "D" ? null : (blobs.get(`${sha}:${f.path}`) ?? null),
      })),
    }));
  } catch {
    return [];
  }
}
