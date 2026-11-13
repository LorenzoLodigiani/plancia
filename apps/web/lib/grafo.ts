import type { Legame, Oggetto, TipoLegame } from "@plancia/core";
import type { DocumentoBreve } from "./dati";
import { nodiPerChiave, nodoDi } from "./vista";

/**
 * Il grafo dell'indice in forma compatta, per la schermata Grafo: solo i campi che servono al disegno.
 * Funzioni pure, senza rete: si provano nei test.
 */

export interface NodoGrafo {
  chiave: string;
  /** Tipo dell'oggetto, `documento` per un file, `id` per un ID citato che non corrisponde a nessun oggetto. */
  tipo: string;
  titolo: string;
  id: string | null;
  area: string | null;
  /** Quanti archi (distinti) toccano il nodo, con i filtri correnti. */
  grado: number;
}

export interface ArcoGrafo {
  da: string;
  a: string;
  tipo: TipoLegame;
  /** Quante occorrenze dello stesso legame sono state riunite in questo arco. */
  peso: number;
}

export interface Grafo {
  nodi: NodoGrafo[];
  archi: ArcoGrafo[];
}

export const TIPI_LEGAME_GRAFO: TipoLegame[] = ["cita", "link", "campo", "sostituisce", "contiene"];
/** `contiene` (documento → oggetto) fa solo rumore: è spento finché non lo si chiede. */
export const LEGAMI_PREDEFINITI: TipoLegame[] = ["cita", "link", "campo", "sostituisce"];

/** Nodi per ogni documento, oggetto e ID non risolto; archi riuniti per (da, a, tipo), senza anelli. */
export function costruisciGrafo(documenti: DocumentoBreve[], oggetti: Oggetto[], legami: Legame[]): Grafo {
  const nodi = nodiPerChiave(documenti, oggetti);
  const perArco = new Map<string, ArcoGrafo>();
  for (const l of legami) {
    if (l.da === l.a) continue;
    const k = `${l.da}\u0000${l.a}\u0000${l.tipo}`;
    const esistente = perArco.get(k);
    if (esistente) esistente.peso++;
    else perArco.set(k, { da: l.da, a: l.a, tipo: l.tipo, peso: 1 });
  }
  const archi = [...perArco.values()];

  const chiavi = new Set<string>(nodi.keys());
  for (const a of archi) {
    chiavi.add(a.da);
    chiavi.add(a.a);
  }
  const lista: NodoGrafo[] = [...chiavi].map((k) => {
    const n = nodoDi(nodi, k);
    return { chiave: k, tipo: n.tipo, titolo: n.titolo, id: n.id, area: n.area, grado: 0 };
  });
  return conGrado({ nodi: lista, archi }, LEGAMI_PREDEFINITI);
}

/** Ricalcola il grado di ogni nodo contando solo gli archi dei tipi indicati. */
function conGrado(g: Grafo, legami: TipoLegame[]): Grafo {
  const grado = new Map<string, number>();
  for (const a of g.archi) {
    if (!legami.includes(a.tipo)) continue;
    grado.set(a.da, (grado.get(a.da) ?? 0) + 1);
    grado.set(a.a, (grado.get(a.a) ?? 0) + 1);
  }
  return { nodi: g.nodi.map((n) => ({ ...n, grado: grado.get(n.chiave) ?? 0 })), archi: g.archi };
}

export const SENZA_AREA = "—";

export interface Filtri {
  /** Tipi di nodo visibili. */
  tipi: Set<string>;
  /** Aree visibili (`SENZA_AREA` per i nodi senza area); null = tutte. */
  aree: Set<string> | null;
  legami: Set<TipoLegame>;
  nascondiIsolati: boolean;
}

/**
 * Il sottografo visibile con i filtri: nodi dei tipi e delle aree scelti, archi dei tipi scelti fra
 * nodi visibili, grado ricalcolato sugli archi visibili. Gli ID non risolti non hanno area: restano
 * visibili se il loro tipo lo è.
 */
export function filtraGrafo(g: Grafo, f: Filtri): Grafo {
  const areaOk = (n: NodoGrafo) => !f.aree || n.tipo === "id" || f.aree.has(n.area ?? SENZA_AREA);
  const visibili = new Set(g.nodi.filter((n) => f.tipi.has(n.tipo) && areaOk(n)).map((n) => n.chiave));
  const archi = g.archi.filter((a) => f.legami.has(a.tipo) && visibili.has(a.da) && visibili.has(a.a));
  const grado = new Map<string, number>();
  for (const a of archi) {
    grado.set(a.da, (grado.get(a.da) ?? 0) + 1);
    grado.set(a.a, (grado.get(a.a) ?? 0) + 1);
  }
  const nodi = g.nodi
    .filter((n) => visibili.has(n.chiave))
    .map((n) => ({ ...n, grado: grado.get(n.chiave) ?? 0 }))
    .filter((n) => !f.nascondiIsolati || n.grado > 0);
  return { nodi, archi };
}

/** Quanti nodi per valore (tipo o area), in ordine decrescente. */
export function conteggi(nodi: NodoGrafo[], valore: (n: NodoGrafo) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const n of nodi) m.set(valore(n), (m.get(valore(n)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "it"));
}

/** Le chiavi dei nodi con il grado più alto: sono quelli che mostrano l'etichetta anche da lontano. */
export function piuCollegati(nodi: NodoGrafo[], quanti: number): Set<string> {
  return new Set(
    [...nodi]
      .filter((n) => n.grado > 0)
      .sort((a, b) => b.grado - a.grado)
      .slice(0, quanti)
      .map((n) => n.chiave),
  );
}
