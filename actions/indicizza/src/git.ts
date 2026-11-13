import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Schema, Sorgente } from "@plancia/core";

/**
 * I percorsi dello schema in sintassi sparse-checkout (non-cone, come .gitignore), così l'Action
 * scarica solo quello che indicizza. Null se un glob non si traduce: allora si scarica tutto.
 */
export function modelliSparse(schema: Schema): string[] | null {
  const traduci = (g: string) => (g.startsWith("**/") ? g : `/${g.replace(/^\.\//, "")}`);
  const intraducibile = (g: string) => /[{}]/.test(g) || g.startsWith("!");
  if ([...schema.indicizza, ...schema.escludi].some(intraducibile)) return null;
  return ["/.plancia/", ...schema.indicizza.map(traduci), ...schema.escludi.map((g) => `!${traduci(g)}`)];
}

/**
 * Sorgente su un checkout git, anche parziale: l'elenco viene dall'indice di git (tutti i file
 * del commit, anche quelli non scaricati, così un link verso di loro non risulta rotto); la
 * lettura dal disco, oppure da git se il file non è stato scaricato.
 */
export function sorgenteGit(radice: string): Sorgente {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: radice, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  return {
    elenca: async () => git("ls-files", "-z").split("\0").filter(Boolean).sort(),
    async leggi(p) {
      try {
        return await readFile(path.join(radice, p), "utf8");
      } catch {
        return git("show", `HEAD:${p}`);
      }
    },
  };
}

export function applicaSparse(radice: string, modelli: string[] | null): void {
  const opzioni = { cwd: radice, stdio: ["pipe", "inherit", "inherit"] as ("pipe" | "inherit")[] };
  if (modelli) execFileSync("git", ["sparse-checkout", "set", "--no-cone", "--stdin"], { ...opzioni, input: modelli.join("\n") });
  else execFileSync("git", ["sparse-checkout", "disable"], opzioni);
}
