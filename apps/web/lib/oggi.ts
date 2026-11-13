import type { Commit, Oggetto } from "@plancia/core";
import type { DocumentoBreve } from "./dati";
import { statoBloccato, statoChiuso, statoInCorso } from "./convenzioni";
import { persone } from "./vista";

/** Le quattro categorie con cui Oggi colora gli stati, qualunque nome abbiano nello schema. */
export type Categoria = "fatta" | "inCorso" | "daFare" | "bloccata";
export const CATEGORIE: Categoria[] = ["fatta", "inCorso", "bloccata", "daFare"];

/** Colori di stato, uguali in tutta l'app: verde fatto, giallo in corso, rosso bloccato, grigio da fare. */
export const COLORE_CATEGORIA: Record<Categoria, string> = {
  fatta: "bg-emerald-500",
  inCorso: "bg-amber-400",
  bloccata: "bg-rose-500",
  daFare: "bg-zinc-200",
};

export const NOME_CATEGORIA: Record<Categoria, string> = {
  fatta: "fatte",
  inCorso: "in corso",
  bloccata: "bloccate",
  daFare: "da fare",
};

export function categoria(stato: string | null): Categoria {
  if (statoChiuso(stato)) return "fatta";
  if (statoBloccato(stato)) return "bloccata";
  if (statoInCorso(stato)) return "inCorso";
  return "daFare";
}

export type Conteggio = Record<Categoria, number> & { totale: number };

export function contaStati(oggetti: Oggetto[]): Conteggio {
  const c: Conteggio = { fatta: 0, inCorso: 0, daFare: 0, bloccata: 0, totale: 0 };
  for (const o of oggetti) {
    c[categoria(o.stato)]++;
    c.totale++;
  }
  return c;
}

/** Il giorno di calendario ("2026-11-13") di un istante, in un fuso orario. */
export function giornoLocale(data: Date, fuso = "Europe/Rome"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).format(data);
}

export const FUORI_INDICE = "fuori indice";

export interface GiornoAttivita {
  giorno: string;
  /** Commit per area: ogni commit va all'area dove ha toccato più documenti indicizzati. */
  perArea: Record<string, number>;
  totale: number;
}

/**
 * I commit degli ultimi `giorni` giorni, uno per colonna, dal più vecchio a oggi.
 * Le aree sono in ordine di commit, decrescente; quelli che non toccano documenti indicizzati in fondo.
 */
export function attivitaPerGiorno(
  commit: Commit[],
  documenti: DocumentoBreve[],
  giorni: number,
  adesso = new Date(),
  fuso = "Europe/Rome",
): { giorni: GiornoAttivita[]; aree: string[] } {
  const area = new Map(documenti.map((d) => [d.percorso, d.area ?? "altro"]));
  const colonne: GiornoAttivita[] = [];
  // A mezzogiorno UTC il giorno locale non salta con l'ora legale.
  const base = Date.UTC(adesso.getUTCFullYear(), adesso.getUTCMonth(), adesso.getUTCDate(), 12);
  const oggi = giornoLocale(adesso, fuso);
  const scarto = giornoLocale(new Date(base), fuso) === oggi ? 0 : oggi > giornoLocale(new Date(base), fuso) ? 1 : -1;
  for (let i = giorni - 1; i >= 0; i--) {
    colonne.push({ giorno: giornoLocale(new Date(base + (scarto - i) * 86_400_000), fuso), perArea: {}, totale: 0 });
  }
  const perGiorno = new Map(colonne.map((c) => [c.giorno, c]));
  const totali = new Map<string, number>();
  for (const c of commit) {
    const colonna = perGiorno.get(giornoLocale(new Date(c.data), fuso));
    if (!colonna) continue;
    const conta = new Map<string, number>();
    for (const f of new Set(c.file)) if (area.has(f)) conta.set(area.get(f)!, (conta.get(area.get(f)!) ?? 0) + 1);
    const a = [...conta].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], "it"))[0]?.[0] ?? FUORI_INDICE;
    colonna.perArea[a] = (colonna.perArea[a] ?? 0) + 1;
    colonna.totale++;
    totali.set(a, (totali.get(a) ?? 0) + 1);
  }
  const aree = [...totali]
    .sort((x, y) => (x[0] === FUORI_INDICE ? 1 : 0) - (y[0] === FUORI_INDICE ? 1 : 0) || y[1] - x[1] || x[0].localeCompare(y[0], "it"))
    .map(([a]) => a);
  return { giorni: colonne, aree };
}

export const SENZA_OWNER = "senza owner";

/** Le task aperte per persona citata nel campo owner; una task di due persone conta per entrambe. */
export function caricoPerOwner(task: Oggetto[]): { persona: string; conteggio: Conteggio }[] {
  const perPersona = new Map<string, Oggetto[]>();
  for (const t of task) {
    const chi = persone(t.campi.owner);
    for (const p of chi.length ? chi : [SENZA_OWNER]) perPersona.set(p, [...(perPersona.get(p) ?? []), t]);
  }
  return [...perPersona]
    .map(([persona, lista]) => ({ persona, conteggio: contaStati(lista) }))
    .sort((a, b) => (a.persona === SENZA_OWNER ? 1 : 0) - (b.persona === SENZA_OWNER ? 1 : 0) || b.conteggio.totale - a.conteggio.totale || a.persona.localeCompare(b.persona, "it"));
}

/**
 * Le task con scadenza sulla linea del tempo: una colonna per le scadute, poi una per giorno da oggi a `giorni`.
 * Dentro la colonna prima quelle in corso.
 */
export function colonneScadenze<T extends { oggetto: Oggetto; giorni: number | null }>(voci: T[], giorni = 14): { scadute: T[]; perGiorno: T[][] } {
  const ordina = (a: T, b: T) => (statoInCorso(b.oggetto.stato) ? 1 : 0) - (statoInCorso(a.oggetto.stato) ? 1 : 0) || (a.giorni ?? 0) - (b.giorni ?? 0);
  const scadute = voci.filter((v) => v.giorni !== null && v.giorni < 0).sort(ordina);
  const perGiorno = Array.from({ length: giorni + 1 }, (_, g) => voci.filter((v) => v.giorni === g).sort(ordina));
  return { scadute, perGiorno };
}
