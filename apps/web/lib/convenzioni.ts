/**
 * Convenzioni sui nomi dei tipi e degli stati, in un posto solo. Lo schema di un progetto può chiamare
 * i tipi come vuole e dichiararne il ruolo; queste sono le parole che le schermate riconoscono (vedi METODO.md, V3).
 */

/** Il ruolo di un tipo (`task`, `decisione`, `bloccante`) e gli stati: stanno in core, li usa anche la sintesi. */
export { blocca, ruoloDi, statoAperto, statoBloccato, statoChiuso, statoInCorso, type Ruolo } from "@plancia/core/convenzioni";

/** Ordine delle colonne nel kanban; gli stati sconosciuti vanno in fondo. */
export const ORDINE_STATI = ["da fare", "in corso", "bloccata", "bloccato", "da approvare", "aperta", "aperto", "fatta", "fatto", "presa", "chiusa"];

export function ordinaStati(stati: string[]): string[] {
  const pos = (s: string) => {
    const i = ORDINE_STATI.indexOf(s.toLowerCase());
    return i === -1 ? ORDINE_STATI.length : i;
  };
  return [...new Set(stati)].sort((a, b) => pos(a) - pos(b) || a.localeCompare(b, "it"));
}
