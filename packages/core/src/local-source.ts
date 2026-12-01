import { lstatSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { repoPathProblem } from "./schema.ts";
import type { Source } from "./source.ts";

const ALWAYS_SKIPPED = new Set([".git", "node_modules", ".next", ".vercel", ".venv"]);

/**
 * Source on the local disk (the CLI and `inspect`). `prune` gets the relative path of a folder and says
 * whether to skip it entirely: on a repo with hundreds of excluded MB it avoids visiting them.
 */
export function localSource(root: string, prune?: (folder: string) => boolean): Source {
  return {
    async list() {
      const found: string[] = [];
      const visit = async (rel: string) => {
        const entries = await readdir(path.join(root, rel), { withFileTypes: true });
        for (const e of entries) {
          const r = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory()) {
            if (ALWAYS_SKIPPED.has(e.name) || prune?.(r)) continue;
            await visit(r);
          } else if (e.isFile()) {
            found.push(r);
          }
        }
      };
      await visit("");
      return found.sort();
    },
    read: (p) => readFile(path.join(root, p), "utf8"),
  };
}

/** A write the CLI refused because the path would leave the repo. */
export class UnsafePathError extends Error {
  constructor(
    readonly path: string,
    readonly reason: string,
  ) {
    super(`${path}: ${reason}`);
    this.name = "UnsafePathError";
  }
}

/**
 * The absolute path of `rel` inside `root`, checked before a write: relative, without `..` or `.git`, and
 * with no symbolic link on the way (a repo can commit `docs -> ~` and have `docs/x.md` land in the home).
 * Folders that do not exist yet are fine: they are created inside the repo.
 */
export function insideRoot(root: string, rel: string): string {
  const problem = repoPathProblem(rel);
  if (problem) throw new UnsafePathError(rel, problem);
  const base = realpathSync(root);
  let at = base;
  for (const part of rel.split(/[\\/]+/).filter(Boolean)) {
    at = path.join(at, part);
    let link = false;
    try {
      link = lstatSync(at).isSymbolicLink();
    } catch {
      break; // the rest does not exist yet
    }
    if (link) throw new UnsafePathError(rel, "a symbolic link on the way");
  }
  const target = path.join(base, rel);
  if (path.relative(base, target).startsWith("..")) throw new UnsafePathError(rel, "a path inside the repo");
  return target;
}

/** Writes a file of the repo, creating its folders, only where `insideRoot` allows. */
export function writeInside(root: string, rel: string, text: string): void {
  const target = insideRoot(root, rel);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, text);
}

/** Removes a file of the repo, only where `insideRoot` allows. */
export function removeInside(root: string, rel: string): void {
  rmSync(insideRoot(root, rel), { force: true });
}

/**
 * Applies a plan (archive, mirror) to the repo: every path is checked before the first write, so a plan
 * with one path refused changes nothing, instead of moving a line out of a file and never into the other.
 */
export function applyInside(root: string, edits: { path: string; after: string }[], removed: string[] = []): void {
  for (const p of [...edits.map((e) => e.path), ...removed]) insideRoot(root, p);
  for (const e of edits) writeInside(root, e.path, e.after);
  for (const p of removed) removeInside(root, p);
}
