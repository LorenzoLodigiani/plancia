import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Sorgente } from "./sorgente.js";

const SEMPRE_ESCLUSE = new Set([".git", "node_modules", ".next", ".vercel", ".venv"]);

/**
 * Sorgente sul disco locale (CLI e Action). `pota` riceve il percorso relativo di una cartella e
 * dice se saltarla per intero: su un repo con centinaia di MB esclusi evita di visitarli.
 */
export function sorgenteLocale(radice: string, pota?: (cartella: string) => boolean): Sorgente {
  return {
    async elenca() {
      const trovati: string[] = [];
      const visita = async (rel: string) => {
        const voci = await readdir(path.join(radice, rel), { withFileTypes: true });
        for (const v of voci) {
          const r = rel ? `${rel}/${v.name}` : v.name;
          if (v.isDirectory()) {
            if (SEMPRE_ESCLUSE.has(v.name) || pota?.(r)) continue;
            await visita(r);
          } else if (v.isFile()) {
            trovati.push(r);
          }
        }
      };
      await visita("");
      return trovati.sort();
    },
    leggi: (p) => readFile(path.join(radice, p), "utf8"),
  };
}
