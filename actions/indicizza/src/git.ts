import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Schema, Source } from "@plancia/core";

/**
 * The schema's paths in sparse-checkout syntax (non-cone, like .gitignore), so the Action downloads
 * only what it indexes. Null when a glob does not translate: then everything is downloaded.
 */
export function sparsePatterns(schema: Schema): string[] | null {
  const translate = (g: string) => (g.startsWith("**/") ? g : `/${g.replace(/^\.\//, "")}`);
  const untranslatable = (g: string) => /[{}]/.test(g) || g.startsWith("!");
  if ([...schema.index, ...schema.exclude].some(untranslatable)) return null;
  return ["/.plancia/", ...schema.index.map(translate), ...schema.exclude.map((g) => `!${translate(g)}`)];
}

/**
 * Source on a git checkout, even a partial one: the list comes from git's index (every file of the
 * commit, also those not downloaded, so a link to them does not look broken); reading is from disk,
 * or from git when the file was not downloaded.
 */
export function gitSource(root: string): Source {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return {
    list: async () => git("ls-files", "-z").split("\0").filter(Boolean).sort(),
    async read(p) {
      try {
        return await readFile(path.join(root, p), "utf8");
      } catch {
        return git("show", `HEAD:${p}`);
      }
    },
  };
}

export function applySparse(root: string, patterns: string[] | null): void {
  const options = { cwd: root, stdio: ["pipe", "inherit", "inherit"] as ("pipe" | "inherit")[] };
  if (patterns) execFileSync("git", ["sparse-checkout", "set", "--no-cone", "--stdin"], { ...options, input: patterns.join("\n") });
  else execFileSync("git", ["sparse-checkout", "disable"], options);
}
