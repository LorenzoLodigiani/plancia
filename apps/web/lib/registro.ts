import { chiaveCampo, type Legame, type Oggetto, type VistaIndice } from "@plancia/core";
import { soddisfa, testoPiano } from "./lavoro";

/**
 * Le viste `registro` dello schema (persone, aziende…): una pagina ciascuna, con ricerca,
 * filtri sui campi e i collegamenti con gli altri registri.
 */

export interface RegistroVista {
  vista: VistaIndice;
  /** L'ultimo pezzo dell'indirizzo: "Persone" → "persone". */
  slug: string;
}

export const slugRegistro = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "registro";

export function registriDi(viste: VistaIndice[]): RegistroVista[] {
  const visti = new Set<string>();
  return viste
    .filter((v) => v.tipo === "registro")
    .map((vista) => {
      let slug = slugRegistro(vista.nome);
      for (let n = 2; visti.has(slug); n++) slug = `${slugRegistro(vista.nome)}-${n}`;
      visti.add(slug);
      return { vista, slug };
    });
}

export const oggettiDelRegistro = (vista: VistaIndice, oggetti: Oggetto[]) => oggetti.filter((o) => vista.di.includes(o.tipo) && soddisfa(o, vista.dove));

/** Il valore di un campo: dalla riga principale, altrimenti dalla prima riga degli altri file che lo ha. */
export function campoDi(o: Oggetto, campo: string): unknown {
  for (const c of [o.campi, ...(o.altrove ?? []).map((a) => a.campi)]) if (!vuoto(c[campo])) return c[campo];
  return undefined;
}

const vuoto = (v: unknown) => v === undefined || v === null || (typeof v === "string" && ["", "—", "-"].includes(v.trim()));

/** Un campo che ripete il titolo (la colonna "Nome") non è una colonna da mostrare. */
function ripeteTitolo(oggetti: Oggetto[], campo: string): boolean {
  const con = oggetti.filter((o) => !vuoto(campoDi(o, campo)));
  return con.length > 0 && con.every((o) => testoPiano(String(campoDi(o, campo))) === testoPiano(o.titolo));
}

/** I campi presenti negli oggetti, nell'ordine in cui compaiono, senza titolo e ID. */
function campiPresenti(oggetti: Oggetto[]): string[] {
  const ordine: string[] = [];
  for (const o of oggetti) for (const c of [o.campi, ...(o.altrove ?? []).map((a) => a.campi)]) for (const k of Object.keys(c)) if (!ordine.includes(k)) ordine.push(k);
  return ordine.filter((k) => !["id", "titolo", "title", "stato"].includes(k) && !ripeteTitolo(oggetti, k));
}

/** Le colonne della tabella: quelle della vista, altrimenti i primi campi compilati in almeno metà delle righe. */
export function colonneDelRegistro(vista: VistaIndice, oggetti: Oggetto[], massimo = 4): string[] {
  if (vista.campi?.length) return vista.campi.map(chiaveCampo);
  return campiPresenti(oggetti)
    .filter((k) => oggetti.filter((o) => !vuoto(campoDi(o, k))).length * 2 >= oggetti.length)
    .slice(0, massimo);
}

/** I valori di un campo per i filtri: le liste e le celle "a, b" danno più valori. */
export function valoriFiltro(o: Oggetto, campo: string): string[] {
  return etichetteFiltro(o, campo).map((x) => x.toLowerCase());
}

/** Come `valoriFiltro`, ma come sono scritti: per mostrarli. Tutte le righe dell'oggetto contano. */
function etichetteFiltro(o: Oggetto, campo: string): string[] {
  const fonti = campo === "stato" ? [o.stato] : [o.campi, ...(o.altrove ?? []).map((a) => a.campi)].map((c) => c[campo]);
  const valori = fonti
    .flatMap((v) => (Array.isArray(v) ? v : [v]))
    .filter((x) => !vuoto(x))
    .flatMap((x) => testoPiano(String(x)).split(/\s*[,;·]\s*/))
    .map((x) => x.trim())
    .filter((x) => x && x !== "—");
  const visti = new Set<string>();
  return valori.filter((x) => !visti.has(x.toLowerCase()) && visti.add(x.toLowerCase()));
}

export interface Filtro {
  campo: string;
  /** `valore` in minuscolo (va nell'indirizzo), `nome` com'è scritto la prima volta. */
  valori: { valore: string; nome: string; conta: number }[];
}

/**
 * I filtri: quelli della vista, altrimenti lo stato e i campi con pochi valori brevi
 * (categoria, stadio, via), non le note.
 */
export function filtriDelRegistro(vista: VistaIndice, oggetti: Oggetto[]): Filtro[] {
  const candidati = vista.filtri?.length
    ? vista.filtri.map((f) => (f === "stato" ? f : chiaveCampo(f)))
    : ["stato", ...campiPresenti(oggetti)];
  const filtri: Filtro[] = [];
  for (const campo of candidati) {
    const conta = new Map<string, number>();
    const nomi = new Map<string, string>();
    for (const o of oggetti)
      for (const e of etichetteFiltro(o, campo)) {
        const v = e.toLowerCase();
        conta.set(v, (conta.get(v) ?? 0) + 1);
        if (!nomi.has(v)) nomi.set(v, e);
      }
    const valori = [...conta].map(([valore, n]) => ({ valore, nome: nomi.get(valore)!, conta: n })).sort((a, b) => b.conta - a.conta || a.valore.localeCompare(b.valore, "it"));
    if (!vista.filtri?.length) {
      const coperti = oggetti.filter((o) => valoriFiltro(o, campo).length > 0).length;
      const brevi = valori.every((v) => v.valore.length <= 32);
      if (valori.length < 2 || valori.length > 10 || !brevi || coperti * 2 < oggetti.length) continue;
      // Un campo dove ogni valore compare una volta sola è un testo libero, non una categoria.
      if (valori.every((v) => v.conta === 1)) continue;
    }
    if (valori.length) filtri.push({ campo, valori });
  }
  return filtri;
}

const piega = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Il testo su cui cerca la ricerca del registro: titolo, campi e campi delle altre righe dello stesso oggetto. */
function testoDi(o: Oggetto): string {
  const campi = [o.campi, ...(o.altrove ?? []).map((a) => a.campi)].flatMap((c) => Object.values(c));
  return piega([o.titolo, o.stato ?? "", ...campi.flat().map((v) => (vuoto(v) ? "" : String(v)))].join(" "));
}

export function filtraRegistro(oggetti: Oggetto[], q: string | null, scelti: Record<string, string>): Oggetto[] {
  const parole = q ? piega(q).split(/\s+/).filter(Boolean) : [];
  return oggetti.filter((o) => {
    for (const [campo, valore] of Object.entries(scelti)) if (!valoriFiltro(o, campo).includes(valore.toLowerCase())) return false;
    if (parole.length === 0) return true;
    const t = testoDi(o);
    return parole.every((p) => t.includes(p));
  });
}

export interface Collegamenti {
  /** Gli oggetti dei registri collegati (persone ↔ aziende), nell'ordine dei più citati. */
  registri: string[];
  /** Gli altri documenti e oggetti collegati, contati per tipo ("documento" per i documenti), dal tipo più presente. */
  altri: { tipo: string; conta: number }[];
}

const tipoDiChiave = (k: string) => (k.startsWith("doc:") ? "documento" : k.split(":")[0]!);

/** Per ogni oggetto del registro, con chi è collegato: gli altri registri a parte, il resto contato. */
export function collegamentiDelRegistro(chiavi: string[], legami: Legame[], chiaviRegistri: Set<string>): Map<string, Collegamenti> {
  const vicini = new Map<string, Map<string, number>>(chiavi.map((k) => [k, new Map()]));
  const conta = (k: string, altro: string) => {
    const m = vicini.get(k);
    if (m && altro !== k) m.set(altro, (m.get(altro) ?? 0) + 1);
  };
  for (const l of legami) {
    if (l.tipo === "contiene" || !l.risolto) continue;
    conta(l.da, l.a);
    conta(l.a, l.da);
  }
  return new Map(
    [...vicini].map(([k, m]) => {
      const ordinati = [...m].sort((a, b) => b[1] - a[1]).map(([c]) => c);
      const perTipo = new Map<string, number>();
      for (const c of ordinati) if (!chiaviRegistri.has(c) && !c.startsWith("id:")) perTipo.set(tipoDiChiave(c), (perTipo.get(tipoDiChiave(c)) ?? 0) + 1);
      const altri = [...perTipo].map(([tipo, conta]) => ({ tipo, conta })).sort((a, b) => b.conta - a.conta || a.tipo.localeCompare(b.tipo));
      return [k, { registri: ordinati.filter((c) => chiaviRegistri.has(c)), altri }];
    }),
  );
}
