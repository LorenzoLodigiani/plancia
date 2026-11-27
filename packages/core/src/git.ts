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
