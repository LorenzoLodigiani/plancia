import { execFileSync } from "node:child_process";
import type { Commit } from "./modello.ts";

const SEP_COMMIT = "\x1e";
const SEP_CAMPO = "\x1f";

/**
 * Gli ultimi commit del repo in `radice`, dal più recente: autore, data, messaggio e file toccati.
 * Funziona anche su un clone parziale senza blob (`--filter=blob:none`): servono solo commit e alberi.
 * Se `radice` non è un repo git, o git non c'è, restituisce un elenco vuoto.
 */
export function commitRecenti(radice: string, { giorni = 14, massimo = 200 } = {}): Commit[] {
  let uscita: string;
  try {
    uscita = execFileSync(
      "git",
      ["log", `--since=${giorni}.days`, `-n${massimo}`, "--no-merges", "--no-renames", "--name-only", `--format=${SEP_COMMIT}%H${SEP_CAMPO}%an${SEP_CAMPO}%aI${SEP_CAMPO}%s`],
      { cwd: radice, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
    );
  } catch {
    return [];
  }
  return uscita
    .split(SEP_COMMIT)
    .filter((b) => b.trim())
    .map((blocco) => {
      const [testa = "", ...righe] = blocco.split("\n");
      const [sha = "", autore = "", data = "", messaggio = ""] = testa.split(SEP_CAMPO);
      return { sha, autore, data, messaggio, file: righe.map((r) => r.trim()).filter(Boolean).slice(0, 100) };
    })
    .filter((c) => c.sha);
}
