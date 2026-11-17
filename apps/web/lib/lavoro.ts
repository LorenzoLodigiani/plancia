import type { Legame, Oggetto } from "@plancia/core";
import { ordinaStati, statoChiuso } from "./convenzioni";
import { persone } from "./vista";

/** Helper puri delle schermate Lavoro, Decisioni e Oggetto. */

/** Toglie la sintassi Markdown più comune da un titolo: `codice`, **grassetto**, ~~barrato~~, [testo](link). */
export function testoPiano(s: string): string {
  return s
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .trim();
}

/** Toglie dal titolo un prefisso uguale all'ID ("D1: il contratto…" → "il contratto…"), già mostrato a parte. */
const escapeRegex = (s: string) => s.replace(/[.*+?^$|()[\]\\{}]/g, "\\$&");

export function senzaPrefissoId(titolo: string, id: string | null): string {
  if (!id) return titolo;
  const prefisso = new RegExp("^" + escapeRegex(id) + "\\s*[:·—–-]\\s*");
  const t = titolo.replace(prefisso, "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : titolo;
}

/** "Lorenzo" → "L", "Clinical lead" → "CL", "CEO" → "CE". */
export function iniziali(nome: string): string {
  // "Claude (bozza)" → "Claude": le parentesi sono note, non nomi.
  const parole = nome.replace(/\([^)]*\)/g, " ").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (parole.length >= 2) return (parole[0]![0]! + parole[1]![0]!).toUpperCase();
  return (parole[0] ?? "?").slice(0, 2).toUpperCase().replace(/^(.)(.)$/, (_, a: string, b: string) => a + b.toLowerCase());
}

export interface FiltriLavoro {
  tipo: string | null;
  owner: string | null;
  area: string | null;
}

/** Gli oggetti di lavoro: con uno stato, esclusi i tipi che hanno una schermata propria. */
export function oggettiDiLavoro(oggetti: Oggetto[], escluso: (tipo: string) => boolean): Oggetto[] {
  return oggetti.filter((o) => o.stato && !escluso(o.tipo));
}

export function filtra(oggetti: Oggetto[], f: FiltriLavoro): Oggetto[] {
  return oggetti.filter(
    (o) =>
      (!f.tipo || o.tipo === f.tipo) &&
      (!f.area || o.area === f.area) &&
      (!f.owner || persone(o.campi["owner"]).some((p) => p.toLowerCase() === f.owner!.toLowerCase())),
  );
}

export interface Colonna {
  stato: string;
  chiusa: boolean;
  oggetti: Oggetto[];
}

/** Il valore di un campo per le colonne di una vista: `stato` è lo stato; le liste danno il primo elemento. */
export function valoreCampo(o: Oggetto, campo: string): string | null {
  if (campo === "stato") return o.stato;
  const v = o.campi[campo];
  const primo = Array.isArray(v) ? v[0] : v;
  return primo === undefined || primo === null || primo === "" ? null : String(primo);
}

export const SENZA_VALORE = "—";

/**
 * Le colonne del kanban: per lo stato nell'ordine degli stati, per un altro campo (per esempio lo
 * stadio di una pipeline) nell'ordine in cui i valori compaiono nel repo. Gli oggetti senza valore
 * vanno in una colonna "—" in fondo.
 */
export function colonne(oggetti: Oggetto[], campo = "stato"): Colonna[] {
  const valori = oggetti.map((o) => valoreCampo(o, campo) ?? SENZA_VALORE);
  const ordine = campo === "stato" ? ordinaStati(valori.filter((v) => v !== SENZA_VALORE)) : [...new Set(valori.filter((v) => v !== SENZA_VALORE))];
  if (valori.includes(SENZA_VALORE)) ordine.push(SENZA_VALORE);
  return ordine.map((stato) => ({
    stato,
    chiusa: campo === "stato" && statoChiuso(stato),
    oggetti: oggetti.filter((o) => (valoreCampo(o, campo) ?? SENZA_VALORE) === stato),
  }));
}

/**
 * Il filtro `dove` di una vista: `campo~testo` (contiene, senza maiuscole, anche dentro una lista)
 * o `campo=valore` (uguale). Senza filtro, tutto passa; un filtro scritto male non fa passare niente.
 */
export function soddisfa(o: Oggetto, dove: string | undefined): boolean {
  if (!dove?.trim()) return true;
  const m = /^\s*([\p{L}\p{N}_-]+)\s*(~|=)\s*(.+?)\s*$/u.exec(dove);
  if (!m) return false;
  const [, campo, op, atteso] = m as unknown as [string, string, string, string];
  const v = campo === "stato" ? o.stato : campo === "tipo" ? o.tipo : o.campi[campo];
  const valori = (Array.isArray(v) ? v : [v]).filter((x) => x !== undefined && x !== null).map((x) => String(x).toLowerCase());
  const a = atteso.toLowerCase();
  return op === "~" ? valori.some((x) => x.includes(a)) : valori.some((x) => x === a);
}

/** Valori distinti di un elenco, ordinati, senza vuoti. */
export function distinti(valori: (string | null | undefined)[]): string[] {
  return [...new Set(valori.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, "it"));
}

export type TonoScadenza = "scaduta" | "vicina" | "normale";
export function tonoScadenza(giorni: number): TonoScadenza {
  return giorni < 0 ? "scaduta" : giorni <= 7 ? "vicina" : "normale";
}

/** "oggi", "domani", "tra 5 giorni", "3 giorni fa". */
export function quando(giorni: number): string {
  if (giorni === 0) return "oggi";
  if (giorni === 1) return "domani";
  if (giorni === -1) return "ieri";
  return giorni > 0 ? `tra ${giorni} giorni` : `${-giorni} giorni fa`;
}

/** Le sostituzioni: chi è superato da chi, e chi sostituisce chi (legami `sostituisce` da nuovo a vecchio). */
export function sostituzioni(legami: Legame[]): { superataDa: Map<string, string>; sostituisce: Map<string, string[]> } {
  const superataDa = new Map<string, string>();
  const sostituisce = new Map<string, string[]>();
  for (const l of legami) {
    if (l.tipo !== "sostituisce") continue;
    superataDa.set(l.a, l.da);
    sostituisce.set(l.da, [...(sostituisce.get(l.da) ?? []), l.a]);
  }
  return { superataDa, sostituisce };
}

export type Pezzo = { testo: string } | { id: string };

/** Divide un testo in pezzi, isolando gli ID noti (parole intere) per renderli link. */
export function segmentaId(testo: string, ids: Set<string>): Pezzo[] {
  if (ids.size === 0) return [{ testo }];
  const pezzi: Pezzo[] = [];
  const re = /[\p{L}\p{N}.]+/gu;
  let ultimo = 0;
  for (const m of testo.matchAll(re)) {
    const parola = m[0].replace(/\.+$/, "");
    if (!ids.has(parola)) continue;
    if (m.index! > ultimo) pezzi.push({ testo: testo.slice(ultimo, m.index) });
    pezzi.push({ id: parola });
    ultimo = m.index! + parola.length;
  }
  if (ultimo < testo.length) pezzi.push({ testo: testo.slice(ultimo) });
  return pezzi;
}

/** La data di un campo `data` come stringa leggibile, se c'è una data ISO. */
export function dataLeggibile(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (!m) return v.trim() || null;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  const testo = d.toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return v.replace(m[0], testo).trim();
}
