import { execFileSync } from "node:child_process";
import type { Commit } from "./model.ts";

const COMMIT_SEP = "\x1e";
const FIELD_SEP = "\x1f";

/**
 * The latest commits of the repo in `root`, newest first: author, date, message and files touched.
 * Works on a partial clone without blobs too (`--filter=blob:none`): only commits and trees are needed.
 * If `root` is not a git repo, or git is missing, returns an empty list.
 */
export function recentCommits(root: string, { days = 14, max = 200 } = {}): Commit[] {
  let output: string;
  try {
    output = execFileSync(
      "git",
      ["log", `--since=${days}.days`, `-n${max}`, "--no-merges", "--no-renames", "--name-only", `--format=${COMMIT_SEP}%H${FIELD_SEP}%an${FIELD_SEP}%aI${FIELD_SEP}%s`],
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

/**
 * The history of the files that match `globs`, for the changelog: every commit of the current branch that
 * touched them, oldest first, with those files as the commit left them. Merges count as one commit on the
 * branch (`--first-parent`), dated when the work arrived. Empty outside a git repo; `shallow` when the clone is cut.
 */
export function fileHistory(root: string, globs: string[]): { commits: { sha: string; date: string; message: string; files: { path: string; content: string | null }[] }[]; shallow: boolean } {
  const run = (args: string[], input?: string) =>
    execFileSync("git", ["-c", "core.quotePath=false", ...args], { cwd: root, input, maxBuffer: 512 * 1024 * 1024, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "ignore"] });
  let log: string;
  let shallow = false;
  try {
    shallow = run(["rev-parse", "--is-shallow-repository"]).toString().trim() === "true";
    log = run([
      "log", "--reverse", "--first-parent", "--diff-merges=first-parent", "--no-renames", "--name-status",
      `--format=${COMMIT_SEP}%H${FIELD_SEP}%aI${FIELD_SEP}%s`, "--", ...globs.map((g) => `:(glob)${g}`),
    ]).toString();
  } catch {
    return { commits: [], shallow: false };
  }
  const commits = log
    .split(COMMIT_SEP)
    .filter((b) => b.trim())
    .map((block) => {
      const [head = "", ...lines] = block.split("\n");
      const [sha = "", date = "", message = ""] = head.split(FIELD_SEP);
      const files = lines
        .map((l) => /^([A-Z])\d*\t(.+)$/.exec(l.trim()))
        .filter((m): m is RegExpExecArray => m !== null)
        .map((m) => ({ path: m[2]!, deleted: m[1] === "D" }));
      return { sha, date, message, files };
    })
    .filter((c) => c.sha);

  // Every file version in one `git cat-file --batch`: blobs come back in the order they were asked.
  const wanted = commits.flatMap((c) => c.files.filter((f) => !f.deleted).map((f) => `${c.sha}:${f.path}`));
  const blobs = new Map<string, string | null>();
  if (wanted.length) {
    let out: Buffer;
    try {
      out = run(["cat-file", "--batch"], `${wanted.join("\n")}\n`);
    } catch {
      return { commits: [], shallow };
    }
    let at = 0;
    for (const w of wanted) {
      const nl = out.indexOf(10, at);
      if (nl === -1) break;
      const header = out.subarray(at, nl).toString();
      const size = /^[0-9a-f]+ blob (\d+)$/.exec(header);
      if (!size) {
        blobs.set(w, null);
        at = nl + 1;
        continue;
      }
      const n = Number(size[1]);
      blobs.set(w, out.subarray(nl + 1, nl + 1 + n).toString("utf8"));
      at = nl + 1 + n + 1;
    }
  }
  return {
    shallow,
    commits: commits.map((c) => ({
      sha: c.sha,
      date: c.date,
      message: c.message,
      files: c.files.map((f) => ({ path: f.path, content: f.deleted ? null : (blobs.get(`${c.sha}:${f.path}`) ?? null) })),
    })),
  };
}
