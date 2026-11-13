/**
 * Convenzioni sui nomi dei tipi e degli stati, in un posto solo. Lo schema di un progetto può chiamare
 * i tipi come vuole; queste sono le parole che le schermate riconoscono (vedi METODO.md, V3).
 */

export const TIPO = {
  task: "task",
  decisione: "decisione",
  bloccante: "bloccante",
} as const;

/** Ordine delle colonne nel kanban; gli stati sconosciuti vanno in fondo. */
export const ORDINE_STATI = ["da fare", "in corso", "bloccata", "bloccato", "da approvare", "aperta", "aperto", "fatta", "fatto", "presa", "chiusa"];

export const statoChiuso = (stato: string | null) => /^(fatt[oa]|chius[oa]|pres[oa]|archiviat[oa])$/i.test(stato ?? "");
export const statoBloccato = (stato: string | null) => /^bloccat[oa]$/i.test(stato ?? "");
export const statoInCorso = (stato: string | null) => /^in corso$/i.test(stato ?? "");
export const statoAperto = (stato: string | null) => /^apert[oa]$/i.test(stato ?? "");

export function ordinaStati(stati: string[]): string[] {
  const pos = (s: string) => {
    const i = ORDINE_STATI.indexOf(s.toLowerCase());
    return i === -1 ? ORDINE_STATI.length : i;
  };
  return [...new Set(stati)].sort((a, b) => pos(a) - pos(b) || a.localeCompare(b, "it"));
}
