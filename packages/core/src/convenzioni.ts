import type { Oggetto } from "./modello.ts";

/**
 * Le convenzioni con cui Plancia legge stati, ruoli e scadenze, qualunque nome abbiano nello schema.
 * Le usano la sintesi per la panoramica (qui) e le schermate della web app: una sola implementazione.
 */

/** I ruoli che le schermate riconoscono. Un tipo li prende dallo schema (`ruolo:`) o dal nome. */
export const RUOLI = ["task", "decisione", "bloccante"] as const;
export type Ruolo = (typeof RUOLI)[number];

/** Il ruolo di un tipo: quello dichiarato nell'indice, altrimenti il nome stesso se è un ruolo (indici vecchi). */
export function ruoloDi(tipo: string, ruoli?: Record<string, Ruolo>): Ruolo | null {
  if (ruoli && tipo in ruoli) return ruoli[tipo]!;
  return (RUOLI as readonly string[]).includes(tipo) ? (tipo as Ruolo) : null;
}

export const statoChiuso = (stato: string | null) => /^(fatt[oa]|chius[oa]|pres[oa]|archiviat[oa])$/i.test(stato ?? "");
export const statoBloccato = (stato: string | null) => /^bloccat[oa]$/i.test(stato ?? "");
export const statoInCorso = (stato: string | null) => /^in corso$/i.test(stato ?? "");
export const statoAperto = (stato: string | null) => /^apert[oa]$/i.test(stato ?? "");

/** Le quattro categorie con cui si colorano gli stati. */
export type Categoria = "fatta" | "inCorso" | "daFare" | "bloccata";
export const CATEGORIE: Categoria[] = ["fatta", "inCorso", "bloccata", "daFare"];

export function categoria(stato: string | null): Categoria {
  if (statoChiuso(stato)) return "fatta";
  if (statoBloccato(stato)) return "bloccata";
  if (statoInCorso(stato)) return "inCorso";
  return "daFare";
}

export type Conteggio = Record<Categoria, number> & { totale: number };

export function contaStati(oggetti: Pick<Oggetto, "stato">[]): Conteggio {
  const c: Conteggio = { fatta: 0, inCorso: 0, daFare: 0, bloccata: 0, totale: 0 };
  for (const o of oggetti) {
    c[categoria(o.stato)]++;
    c.totale++;
  }
  return c;
}

/** Un oggetto che blocca: bloccato, oppure un bloccante non ancora chiuso. */
export const blocca = (o: Pick<Oggetto, "tipo" | "stato">, ruoli?: Record<string, Ruolo>) =>
  statoBloccato(o.stato) || (ruoloDi(o.tipo, ruoli) === "bloccante" && !statoChiuso(o.stato));

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

/**
 * La data di una scadenza scritta a mano: "2026-11-26 (proposta)", "26/11/2026", "gennaio 2027"
 * (fine del mese). Null se il testo non contiene una data ("prima della prima conversazione HR").
 */
export function dataScadenza(testo: unknown): Date | null {
  if (typeof testo !== "string") return null;
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(testo);
  if (iso) return new Date(Date.UTC(+iso[1]!, +iso[2]! - 1, +iso[3]!));
  const it = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(testo);
  if (it) return new Date(Date.UTC(+it[3]!, +it[2]! - 1, +it[1]!));
  const mese = new RegExp(`\\b(${MESI.join("|")})\\s+(\\d{4})\\b`, "i").exec(testo);
  if (mese) return new Date(Date.UTC(+mese[2]!, MESI.indexOf(mese[1]!.toLowerCase()) + 1, 0));
  return null;
}
