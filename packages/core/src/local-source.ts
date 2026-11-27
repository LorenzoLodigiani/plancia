import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Source } from "./source.ts";

const ALWAYS_SKIPPED = new Set([".git", "node_modules", ".next", ".vercel", ".venv"]);

/**
 * Source on the local disk (CLI and Action). `prune` gets the relative path of a folder and says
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
