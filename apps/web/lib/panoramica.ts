import type { Commit, Conteggio, VoceSintesi } from "@plancia/core";
import type { Indicizzazione, Workspace } from "./dati";
import { giorniA } from "./vista";

/**
 * La panoramica di tutti i progetti: una riga per progetto e le voci da guardare, tutte insieme.
 * Legge solo la sintesi dell'ultima indicizzazione e i commit recenti, mai gli oggetti.
 */

export const SENZA_CATEGORIA = "senza categoria";
/** Oltre questi giorni senza commit un progetto è fermo. */
export const GIORNI_FERMO = 14;

export interface Progetto {
  ws: Workspace;
  ultima: Indicizzazione | null;
  /** I commit recenti (bastano gli ultimi 30 giorni). */
  commit: Commit[];
}

export interface RigaProgetto {
  ws: Workspace;
  categoria: string | null;
  /** Le task di tutti i tipi con ruolo task, sommate. */
  task: Conteggio;
  /** Gli altri tipi con stato (fasi, attività…), per tipo. */
  altri: { tipo: string; conteggio: Conteggio }[];
  blocchi: number;
  scadute: number;
  /** Task aperte in scadenza da oggi a `giorni`. */
  imminenti: number;
  decisioni: number;
  ultimoCommit: Date | null;
  commitSettimana: number;
  /** Indicizzato ma senza sintesi: l'indice è stato mandato prima della panoramica. */
  senzaSintesi: boolean;
  indicizzato: boolean;
}

const VUOTO: Conteggio = { fatta: 0, inCorso: 0, daFare: 0, bloccata: 0, totale: 0 };

function somma(conteggi: Conteggio[]): Conteggio {
  return conteggi.reduce((a, c) => ({
    fatta: a.fatta + c.fatta,
    inCorso: a.inCorso + c.inCorso,
    daFare: a.daFare + c.daFare,
    bloccata: a.bloccata + c.bloccata,
    totale: a.totale + c.totale,
  }), VUOTO);
}

/** I giorni da oggi alla scadenza di una voce (negativi se passata); null senza data. */
export const giorniVoce = (v: VoceSintesi, oggi = new Date()) => (v.entro ? giorniA(new Date(`${v.entro}T00:00:00Z`), oggi) : null);

export function rigaProgetto({ ws, ultima, commit }: Progetto, oggi = new Date(), giorni = 14): RigaProgetto {
  const s = ultima?.sintesi ?? null;
  const giorniScadenze = (s?.scadenze ?? []).map((v) => giorniVoce(v, oggi)!);
  const settimana = oggi.getTime() - 7 * 86_400_000;
  const ultimo = commit.reduce<string | null>((m, c) => (m === null || c.data > m ? c.data : m), null);
  return {
    ws,
    categoria: ultima?.categoria ?? null,
    task: somma((s?.stati ?? []).filter((x) => x.ruolo === "task").map((x) => x.conteggio)),
    altri: (s?.stati ?? []).filter((x) => x.ruolo !== "task").map(({ tipo, conteggio }) => ({ tipo, conteggio })),
    blocchi: s?.blocchi.length ?? 0,
    scadute: giorniScadenze.filter((g) => g < 0).length,
    imminenti: giorniScadenze.filter((g) => g >= 0 && g <= giorni).length,
    decisioni: s?.decisioniAperte ?? 0,
    ultimoCommit: ultimo ? new Date(ultimo) : null,
    commitSettimana: commit.filter((c) => new Date(c.data).getTime() >= settimana).length,
    senzaSintesi: !!ultima && !s,
    indicizzato: !!ultima,
  };
}

/** Le categorie presenti, in ordine alfabetico; i progetti senza categoria in fondo. */
export function categorie(righe: RigaProgetto[]): string[] {
  const nomi = [...new Set(righe.map((r) => r.categoria ?? SENZA_CATEGORIA))];
  return nomi.sort((a, b) => (a === SENZA_CATEGORIA ? 1 : 0) - (b === SENZA_CATEGORIA ? 1 : 0) || a.localeCompare(b, "it"));
}

/** Le righe raggruppate per categoria, nell'ordine di `categorie()`; dentro, per nome. */
export function perCategoria(righe: RigaProgetto[]): [string, RigaProgetto[]][] {
  return categorie(righe).map((c) => [
    c,
    righe.filter((r) => (r.categoria ?? SENZA_CATEGORIA) === c).sort((a, b) => a.ws.nome.localeCompare(b.ws.nome, "it")),
  ]);
}

export interface VoceDaGuardare {
  ws: Workspace;
  voce: VoceSintesi;
  bloccata: boolean;
  giorni: number | null;
}

/**
 * Cosa guardare in tutti i progetti: prima i blocchi, poi le scadenze entro `giorni` (scadute comprese),
 * dalla più vicina. Una task bloccata e in scadenza compare una volta sola, tra i blocchi.
 */
export function daGuardare(progetti: Progetto[], oggi = new Date(), giorni = 14): VoceDaGuardare[] {
  const voci: VoceDaGuardare[] = [];
  const viste = new Set<string>();
  for (const { ws, ultima } of progetti) {
    for (const v of ultima?.sintesi?.blocchi ?? []) {
      viste.add(`${ws.id}|${v.chiave}`);
      voci.push({ ws, voce: v, bloccata: true, giorni: giorniVoce(v, oggi) });
    }
  }
  for (const { ws, ultima } of progetti) {
    for (const v of ultima?.sintesi?.scadenze ?? []) {
      const g = giorniVoce(v, oggi);
      if (g === null || g > giorni || viste.has(`${ws.id}|${v.chiave}`)) continue;
      voci.push({ ws, voce: v, bloccata: false, giorni: g });
    }
  }
  const ordine = (x: VoceDaGuardare) => x.giorni ?? Infinity;
  return voci.sort((a, b) => (a.bloccata === b.bloccata ? 0 : a.bloccata ? -1 : 1) || ordine(a) - ordine(b) || a.ws.nome.localeCompare(b.ws.nome, "it"));
}

/** I totali di tutti i progetti, per la riga di cifre in alto. */
export function totali(righe: RigaProgetto[], oggi = new Date()) {
  return {
    task: somma(righe.map((r) => r.task)),
    blocchi: righe.reduce((n, r) => n + r.blocchi, 0),
    scadute: righe.reduce((n, r) => n + r.scadute, 0),
    imminenti: righe.reduce((n, r) => n + r.imminenti, 0),
    decisioni: righe.reduce((n, r) => n + r.decisioni, 0),
    fermi: righe.filter((r) => fermo(r, oggi)).length,
  };
}

/** Un progetto fermo: nessun commit da più di GIORNI_FERMO giorni (o nessuno noto). */
export function fermo(r: RigaProgetto, oggi = new Date()): boolean {
  return !r.ultimoCommit || oggi.getTime() - r.ultimoCommit.getTime() > GIORNI_FERMO * 86_400_000;
}
