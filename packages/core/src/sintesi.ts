import { blocca, contaStati, dataScadenza, ruoloDi, statoAperto, statoChiuso, type Conteggio, type Ruolo } from "./convenzioni.ts";
import type { Oggetto } from "./modello.ts";

/**
 * La sintesi di un progetto per la panoramica di tutti i progetti: pochi numeri e le voci da guardare.
 * Si calcola con l'indice, così la panoramica legge una riga per progetto e non tutti gli oggetti.
 * Le scadenze restano date: i giorni mancanti si contano quando si guarda.
 */

export interface VoceSintesi {
  chiave: string;
  tipo: string;
  id: string | null;
  titolo: string;
  stato: string | null;
  owner: string | null;
  /** La scadenza letta dal campo `entro`, come giorno ISO ("2026-11-26"); null se non c'è una data. */
  entro: string | null;
}

export interface Sintesi {
  /** Gli oggetti con uno stato, per tipo: prima i tipi con ruolo task, poi gli altri nell'ordine dello schema. */
  stati: { tipo: string; ruolo: Ruolo | null; conteggio: Conteggio }[];
  decisioniAperte: number;
  /** Task bloccate e bloccanti aperti. */
  blocchi: VoceSintesi[];
  /** Task aperte con una data nel campo `entro`, dalla più vicina (le scadute per prime). */
  scadenze: VoceSintesi[];
}

export const MASSIMO_VOCI = 50;

/**
 * `tipi`: i tipi che contano per lo stato, nell'ordine dello schema (i registri, come persone e aziende, no).
 * Senza, contano tutti i tipi che hanno uno stato.
 */
export function sintesi(oggetti: Oggetto[], ruoli: Record<string, Ruolo>, tipi?: string[]): Sintesi {
  const ruolo = (o: Oggetto) => ruoloDi(o.tipo, ruoli);
  const ordine = tipi ?? [];
  const posizione = (t: string) => (ordine.includes(t) ? ordine.indexOf(t) : ordine.length);
  const conta = (t: string) => !tipi || tipi.includes(t);

  const perTipo = new Map<string, Oggetto[]>();
  for (const o of oggetti) if (conta(o.tipo) && (o.stato !== null || ruolo(o) === "task")) perTipo.set(o.tipo, [...(perTipo.get(o.tipo) ?? []), o]);
  const stati = [...perTipo]
    .map(([tipo, lista]) => ({ tipo, ruolo: ruoloDi(tipo, ruoli), conteggio: contaStati(lista) }))
    .sort((a, b) => (a.ruolo === "task" ? 0 : 1) - (b.ruolo === "task" ? 0 : 1) || posizione(a.tipo) - posizione(b.tipo) || a.tipo.localeCompare(b.tipo));

  const voce = (o: Oggetto): VoceSintesi => {
    const data = dataScadenza(o.campi.entro);
    return {
      chiave: o.chiave,
      tipo: o.tipo,
      id: o.id,
      titolo: o.titolo,
      stato: o.stato,
      owner: typeof o.campi.owner === "string" ? o.campi.owner : null,
      entro: data ? data.toISOString().slice(0, 10) : null,
    };
  };

  const blocchi = oggetti.filter((o) => blocca(o, ruoli)).slice(0, MASSIMO_VOCI).map(voce);
  const scadenze = oggetti
    .filter((o) => ruolo(o) === "task" && !statoChiuso(o.stato))
    .map(voce)
    .filter((v) => v.entro !== null)
    .sort((a, b) => a.entro!.localeCompare(b.entro!))
    .slice(0, MASSIMO_VOCI);
  const decisioniAperte = oggetti.filter((o) => ruolo(o) === "decisione" && statoAperto(o.stato)).length;

  return { stati, decisioniAperte, blocchi, scadenze };
}
