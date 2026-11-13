import type { Legame, Oggetto, VistaIndice } from "@plancia/core";
import type { DocumentoBreve } from "./dati";
import { contaStati, type Categoria, type Conteggio } from "./oggi";

/**
 * La vista `roadmap` dello schema: un file per fase, le attività raggruppate per sezione del file,
 * le sotto-voci sotto la voce che le contiene.
 */

export interface Voce {
  oggetto: Oggetto;
  /** Tutte le sotto-voci, a qualunque profondità, nell'ordine del file; livello 1 = figlia diretta. */
  figli: { oggetto: Oggetto; livello: number }[];
  /** Quanti documenti e oggetti diversi citano la voce o sono citati da lei (sotto-voci escluse). */
  collegamenti: number;
}

export interface GruppoFase {
  sezione: string;
  voci: Voce[];
  conteggio: Conteggio;
}

export interface Fase {
  percorso: string;
  /** "Fase 2" quando il titolo è "Fase 2 · Territorio", altrimenti null. */
  sigla: string | null;
  nome: string;
  conteggio: Conteggio;
  categoria: Categoria;
  gruppi: GruppoFase[];
}

/** "Fase 2 · Territorio + modulistica — 🟡" → sigla "Fase 2", nome "Territorio + modulistica". */
export function nomeFase(titolo: string): { sigla: string | null; nome: string } {
  const pulito = titolo.replace(/\s*[—–-]\s*[\p{Extended_Pictographic}⬜✅⛔️]+\s*$/u, "").trim();
  const m = /^(.{1,24}?)\s+[·:|–—-]\s+(.+)$/.exec(pulito);
  return m ? { sigla: m[1]!.trim(), nome: m[2]!.trim() } : { sigla: null, nome: pulito };
}

/** Lo stato di una fase dalle sue attività: fatta se tutte fatte, in corso se qualcosa si è mosso. */
export function categoriaFase(c: Conteggio): Categoria {
  if (c.totale > 0 && c.fatta === c.totale) return "fatta";
  if (c.fatta + c.inCorso + c.bloccata > 0) return c.inCorso === 0 && c.bloccata > 0 ? "bloccata" : "inCorso";
  return "daFare";
}

export function collegamentiPerChiave(legami: Legame[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  const aggiungi = (k: string, altro: string) => m.set(k, (m.get(k) ?? new Set()).add(altro));
  for (const l of legami) {
    if (l.tipo === "contiene" || l.da === l.a) continue;
    aggiungi(l.da, l.a);
    aggiungi(l.a, l.da);
  }
  return m;
}

export function fasiDellaRoadmap(vista: VistaIndice, oggetti: Oggetto[], documenti: DocumentoBreve[], legami: Legame[]): Fase[] {
  const tipi = new Set(vista.di);
  const delle = oggetti.filter((o) => tipi.has(o.tipo));
  const chiavi = new Set(delle.map((o) => o.chiave));
  const perChiave = new Map(delle.map((o) => [o.chiave, o]));
  // Le sotto-voci: legami `contiene` tra due attività della roadmap.
  const padreDi = new Map<string, string>();
  for (const l of legami) if (l.tipo === "contiene" && chiavi.has(l.da) && chiavi.has(l.a)) padreDi.set(l.a, l.da);
  const collegati = collegamentiPerChiave(legami);
  const titoli = new Map(documenti.map((d) => [d.percorso, d.titolo]));

  const perFile = new Map<string, Oggetto[]>();
  for (const o of delle) perFile.set(o.percorso, [...(perFile.get(o.percorso) ?? []), o]);

  return [...perFile]
    .sort(([a], [b]) => a.localeCompare(b, "it", { numeric: true }))
    .map(([percorso, lista]) => {
      lista.sort((a, b) => a.riga - b.riga);
      const figliDi = new Map<string, Oggetto[]>();
      for (const o of lista) {
        const p = padreDi.get(o.chiave);
        if (p) figliDi.set(p, [...(figliDi.get(p) ?? []), o]);
      }
      const gruppi: GruppoFase[] = [];
      for (const o of lista) {
        if (padreDi.has(o.chiave) && perChiave.has(padreDi.get(o.chiave)!)) continue;
        const sezione = o.sezione ?? "Senza sezione";
        let g = gruppi.at(-1);
        if (!g || g.sezione !== sezione) gruppi.push((g = { sezione, voci: [], conteggio: contaStati([]) }));
        const discendenti: Voce["figli"] = [];
        const scendi = (k: string, livello: number) => {
          for (const f of figliDi.get(k) ?? []) {
            discendenti.push({ oggetto: f, livello });
            scendi(f.chiave, livello + 1);
          }
        };
        scendi(o.chiave, 1);
        g.voci.push({ oggetto: o, figli: discendenti, collegamenti: collegati.get(o.chiave)?.size ?? 0 });
      }
      for (const g of gruppi) g.conteggio = contaStati(g.voci.flatMap((v) => [v.oggetto, ...v.figli.map((f) => f.oggetto)]));
      const conteggio = contaStati(lista);
      return { percorso, ...nomeFase(titoli.get(percorso) ?? percorso), conteggio, categoria: categoriaFase(conteggio), gruppi };
    });
}

/** La fase da aprire se l'indirizzo non ne chiede una: la prima in corso, poi la prima non finita. */
export function faseIniziale(fasi: Fase[]): Fase | undefined {
  return fasi.find((f) => f.categoria === "inCorso" || f.categoria === "bloccata") ?? fasi.find((f) => f.categoria !== "fatta") ?? fasi[0];
}

