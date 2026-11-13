import type { Legame, Oggetto, TipoLegame } from "@plancia/core";
import type { DocumentoBreve } from "./dati";

/** Funzioni pure che le schermate usano sui dati dell'indice. Senza rete: si provano nei test. */

export interface Nodo {
  chiave: string;
  /** Il tipo dell'oggetto, `documento` per un file, `id` per un ID non risolto. */
  tipo: string;
  titolo: string;
  id: string | null;
  stato: string | null;
  percorso: string | null;
  area: string | null;
}

/** Tutti i nodi dell'indice per chiave: serve a dare un nome a ogni estremo di un legame. */
export function nodiPerChiave(documenti: DocumentoBreve[], oggetti: Oggetto[]): Map<string, Nodo> {
  const m = new Map<string, Nodo>();
  for (const d of documenti) m.set(d.chiave, { chiave: d.chiave, tipo: d.tipo ?? "documento", titolo: d.titolo, id: null, stato: null, percorso: d.percorso, area: d.area });
  for (const o of oggetti) m.set(o.chiave, { chiave: o.chiave, tipo: o.tipo, titolo: o.titolo, id: o.id, stato: o.stato, percorso: o.percorso, area: o.area });
  return m;
}

export function nodoDi(nodi: Map<string, Nodo>, chiave: string): Nodo {
  const n = nodi.get(chiave);
  if (n) return n;
  if (chiave.startsWith("id:")) return { chiave, tipo: "id", titolo: chiave.slice(3), id: chiave.slice(3), stato: null, percorso: null, area: null };
  return { chiave, tipo: "sconosciuto", titolo: chiave, id: null, stato: null, percorso: null, area: null };
}

export interface Gruppo {
  tipo: string;
  voci: { nodo: Nodo; legami: Legame[] }[];
}

/**
 * Il raggio di un nodo: chi lo cita, lo collega o ne dipende (legami in entrata, escluso `contiene`),
 * raggruppato per tipo di chi punta e con le occorrenze riunite per sorgente.
 */
export function raggio(chiave: string, legami: Legame[], nodi: Map<string, Nodo>, tipi: TipoLegame[] = ["cita", "link", "campo", "sostituisce"]): Gruppo[] {
  return raggruppa(legami.filter((l) => l.a === chiave && tipi.includes(l.tipo)), (l) => l.da, nodi);
}

/** Cosa cita o collega un nodo (legami in uscita, escluso `contiene`). */
export function uscenti(chiave: string, legami: Legame[], nodi: Map<string, Nodo>, tipi: TipoLegame[] = ["cita", "link", "campo", "sostituisce"]): Gruppo[] {
  return raggruppa(legami.filter((l) => l.da === chiave && tipi.includes(l.tipo)), (l) => l.a, nodi);
}

function raggruppa(lista: Legame[], estremo: (l: Legame) => string, nodi: Map<string, Nodo>): Gruppo[] {
  const perNodo = new Map<string, Legame[]>();
  for (const l of lista) perNodo.set(estremo(l), [...(perNodo.get(estremo(l)) ?? []), l]);
  const perTipo = new Map<string, Gruppo>();
  for (const [k, ls] of perNodo) {
    const nodo = nodoDi(nodi, k);
    const g = perTipo.get(nodo.tipo) ?? { tipo: nodo.tipo, voci: [] };
    g.voci.push({ nodo, legami: ls });
    perTipo.set(nodo.tipo, g);
  }
  const gruppi = [...perTipo.values()];
  for (const g of gruppi) g.voci.sort((a, b) => b.legami.length - a.legami.length || a.nodo.titolo.localeCompare(b.nodo.titolo, "it"));
  return gruppi.sort((a, b) => b.voci.length - a.voci.length);
}

/** Quante sorgenti distinte citano ogni chiave (legami `cita`, `link`, `campo`). */
export function contaCitazioni(legami: Legame[]): Map<string, number> {
  const fonti = new Map<string, Set<string>>();
  for (const l of legami) {
    if (l.tipo === "contiene" || l.tipo === "sostituisce") continue;
    fonti.set(l.a, (fonti.get(l.a) ?? new Set()).add(l.da));
  }
  return new Map([...fonti].map(([k, s]) => [k, s.size]));
}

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

/** Giorni da oggi alla data (negativi se passata), a mezzanotte UTC. */
export function giorniA(data: Date, oggi = new Date()): number {
  const a = Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth(), oggi.getUTCDate());
  return Math.round((data.getTime() - a) / 86_400_000);
}

/** Se un campo owner ("Lorenzo + Bruno", "CEO + Claude") nomina la persona, per nome di battesimo. */
export function nomina(owner: unknown, nome: string): boolean {
  if (typeof owner !== "string" || !nome.trim()) return false;
  const primo = nome.trim().split(/\s+/)[0]!.toLowerCase();
  return owner.toLowerCase().split(/[^\p{L}]+/u).includes(primo);
}

/** Le persone citate in un campo owner, separate da + , / e. */
export function persone(owner: unknown): string[] {
  if (typeof owner !== "string") return [];
  return owner.split(/\s*(?:\+|,|\/|\be\b)\s*/).map((s) => s.trim()).filter(Boolean);
}

/** Un estratto del testo attorno alla prima occorrenza, per i risultati di ricerca. */
export function estratto(testo: string, cercato: string, larghezza = 90): string | null {
  const i = testo.toLowerCase().indexOf(cercato.toLowerCase());
  if (i === -1) return null;
  const da = Math.max(0, i - larghezza);
  const a = Math.min(testo.length, i + cercato.length + larghezza);
  return `${da > 0 ? "…" : ""}${testo.slice(da, a).replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim()}${a < testo.length ? "…" : ""}`;
}

/** Il testo di una riga Markdown senza sintassi: "**FNA (B1)** e `misure.md`" → "FNA (B1) e misure.md". */
export function testoSemplice(md: string): string {
  return md
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * La mezzanotte di ieri in un fuso orario (di default Roma), come istante assoluto.
 * "Cosa è cambiato da ieri" parte da qui.
 */
export function inizioDiIeri(adesso = new Date(), fuso = "Europe/Rome"): Date {
  const parti = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(adesso)
      .map((p) => [p.type, p.value]),
  );
  // Scarto tra il fuso e UTC in questo istante, poi mezzanotte locale di ieri.
  const localeComeUtc = Date.UTC(+parti.year!, +parti.month! - 1, +parti.day!, +parti.hour!, +parti.minute!);
  const scarto = localeComeUtc - Math.floor(adesso.getTime() / 60_000) * 60_000;
  return new Date(Date.UTC(+parti.year!, +parti.month! - 1, +parti.day! - 1) - scarto);
}
