import { readFile } from "node:fs/promises";
import { sintesi as calcolaSintesi, type Commit, type Diagnosi, type Documento, type Etichetta, type Indice, type Legame, type Oggetto, type Ruolo, type Sintesi, type VistaIndice } from "@plancia/core";
import { cache } from "react";
import { anteprimaAttiva, clientUtente } from "./supabase";
import { testoSemplice } from "./vista";

/**
 * Da dove le pagine leggono l'indice. Due implementazioni con la stessa forma:
 * Supabase (produzione, con la RLS dell'utente) e un file JSON prodotto da `npm run prova -- --json`
 * (anteprima locale, senza rete e senza login). Le pagine non sanno quale stanno usando.
 */

export interface Workspace {
  id: string;
  nome: string;
  repo: string;
  branch: string;
}

export interface Indicizzazione {
  ricevuta_il: string;
  commit_sha: string | null;
  durata_ms: number | null;
  documenti: number;
  oggetti: number;
  legami: number;
  diagnostica: Diagnosi[];
  /** Le viste dichiarate nello schema del progetto (kanban, roadmap…). */
  viste: VistaIndice[];
  /** Le etichette dei tipi dichiarate nello schema ("Task business"). */
  etichette: Etichette;
  /** La categoria del progetto dallo schema ("business"); null se non c'è. */
  categoria: string | null;
  /** Il ruolo dei tipi (task, decisione, bloccante); vuoto negli indici vecchi, e allora vale il nome. */
  ruoli: Record<string, Ruolo>;
  /** Per la panoramica; null negli indici mandati prima che esistesse. */
  sintesi: Sintesi | null;
}

/** Le etichette dei tipi per nome del tipo; i tipi senza etichetta non ci sono. */
export type Etichette = Record<string, Etichetta>;

/** Un documento senza il contenuto: per elenchi, grafo e titoli. */
export type DocumentoBreve = Omit<Documento, "contenuto">;

export interface Fonte {
  workspaces(): Promise<Workspace[]>;
  workspace(id: string): Promise<Workspace | null>;
  ultimaIndicizzazione(id: string): Promise<Indicizzazione | null>;
  documenti(id: string): Promise<DocumentoBreve[]>;
  documento(id: string, percorso: string): Promise<Documento | null>;
  oggetti(id: string): Promise<Oggetto[]>;
  legami(id: string): Promise<Legame[]>;
  /** I documenti che contengono il testo (senza distinguere maiuscole), con il contenuto per l'estratto. */
  cercaDocumenti(id: string, testo: string): Promise<Documento[]>;
  /** I commit dal momento dato, dal più recente (al massimo 100). */
  commit(id: string, dal: Date): Promise<Commit[]>;
}

export const fonte = cache(async (): Promise<Fonte> => (anteprimaAttiva() ? fonteAnteprima() : fonteSupabase()));

/** L'ultima indicizzazione, una volta per richiesta: la chiedono il layout, le pagine e i componenti. */
export const ultimaDi = cache(async (ws: string) => (await fonte()).ultimaIndicizzazione(ws));

/** Le etichette dei tipi del workspace, una volta per richiesta: i componenti server le chiedono da soli. */
export const etichetteDi = cache(async (ws: string): Promise<Etichette> => (await ultimaDi(ws))?.etichette ?? {});

/** I ruoli dei tipi del workspace; con `ruoloDi()` un indice vecchio, senza ruoli, ricade sul nome del tipo. */
export const ruoliDi = cache(async (ws: string): Promise<Record<string, Ruolo>> => (await ultimaDi(ws))?.ruoli ?? {});

// ---------------------------------------------------------------- Supabase

type Client = Awaited<ReturnType<typeof clientUtente>>;
const COLONNE_DOC = "chiave, percorso, area, tipo, titolo, intestazioni, token, byte";

/** PostgREST restituisce al massimo 1000 righe per richiesta: si legge a pagine. */
async function tutte<T>(pagina: (da: number, a: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const righe: T[] = [];
  for (let da = 0; ; da += 1000) {
    const { data, error } = await pagina(da, da + 999);
    if (error) throw new Error(error.message);
    righe.push(...(data ?? []));
    if (!data || data.length < 1000) return righe;
  }
}

interface RigaOggetto extends Omit<Oggetto, "rigaFine"> {
  riga_fine: number;
}
const daRigaOggetto = ({ riga_fine, ...o }: RigaOggetto): Oggetto => perSchermo({ ...o, rigaFine: riga_fine });

/** I titoli degli oggetti vengono da righe Markdown: a schermo vanno senza asterischi e backtick. */
const perSchermo = <T extends { titolo: string }>(o: T): T => ({ ...o, titolo: testoSemplice(o.titolo) });

/** Anche le voci della sintesi hanno titoli Markdown. */
function perSchermoIndicizzazione(i: Indicizzazione): Indicizzazione {
  const s = i.sintesi;
  return { ...i, sintesi: s ? { ...s, blocchi: s.blocchi.map(perSchermo), scadenze: s.scadenze.map(perSchermo) } : null };
}

async function fonteSupabase(): Promise<Fonte> {
  const db: Client = await clientUtente();
  return {
    async workspaces() {
      const { data, error } = await db.from("workspace").select("id, nome, repo, branch").order("nome");
      if (error) throw new Error(error.message);
      return data;
    },
    async workspace(id) {
      const { data } = await db.from("workspace").select("id, nome, repo, branch").eq("id", id).maybeSingle();
      return data;
    },
    async ultimaIndicizzazione(id) {
      const { data } = await db
        .from("indicizzazione")
        .select("ricevuta_il, commit_sha, durata_ms, documenti, oggetti, legami, diagnostica, viste, etichette, categoria, ruoli, sintesi")
        .eq("workspace_id", id)
        .order("ricevuta_il", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data ? perSchermoIndicizzazione(data as Indicizzazione) : null;
    },
    documenti: (id) =>
      tutte<DocumentoBreve>((da, a) => db.from("documento").select(COLONNE_DOC).eq("workspace_id", id).order("percorso").range(da, a)),
    async documento(id, percorso) {
      const { data } = await db.from("documento").select(`${COLONNE_DOC}, contenuto`).eq("workspace_id", id).eq("percorso", percorso).maybeSingle();
      return data as Documento | null;
    },
    async oggetti(id) {
      const righe = await tutte<RigaOggetto>((da, a) =>
        db.from("oggetto").select("chiave, tipo, id, titolo, stato, campi, percorso, riga, riga_fine, area, sezione, altrove").eq("workspace_id", id).order("percorso").order("riga").range(da, a),
      );
      return righe.map(daRigaOggetto);
    },
    legami: (id) =>
      tutte<Legame>((da, a) => db.from("legame").select("da, a, tipo, percorso, riga, risolto").eq("workspace_id", id).range(da, a)),
    async cercaDocumenti(id, testo) {
      const sicuro = testo.replace(/[%_\\]/g, (c) => `\\${c}`);
      const { data, error } = await db
        .from("documento")
        .select(`${COLONNE_DOC}, contenuto`)
        .eq("workspace_id", id)
        .or(`contenuto.ilike.%${sicuro}%,titolo.ilike.%${sicuro}%`)
        .limit(50);
      if (error) throw new Error(error.message);
      return data as Documento[];
    },
    async commit(id, dal) {
      const { data, error } = await db
        .from("commit")
        .select("sha, autore, data, messaggio, file")
        .eq("workspace_id", id)
        .gte("data", dal.toISOString())
        .order("data", { ascending: false })
        .limit(1000);
      if (error) throw new Error(error.message);
      return data as Commit[];
    },
  };
}

// ---------------------------------------------------------------- anteprima locale

export const ID_ANTEPRIMA = "anteprima";

/**
 * Uno o più indici, separati da virgola (`PLANCIA_ANTEPRIMA=/tmp/a.json,/tmp/b.json`): il primo è
 * `/w/anteprima`, gli altri `/w/anteprima-2`, `/w/anteprima-3`… Così si prova anche la panoramica.
 */
async function fonteAnteprima(): Promise<Fonte> {
  const file = process.env.PLANCIA_ANTEPRIMA!.split(",").map((f) => f.trim()).filter(Boolean);
  const indici = new Map<string, { ws: Workspace; indice: Indice }>();
  for (const [i, f] of file.entries()) {
    const indice = JSON.parse(await readFile(f, "utf8")) as Indice;
    const id = i === 0 ? ID_ANTEPRIMA : `${ID_ANTEPRIMA}-${i + 1}`;
    indici.set(id, { ws: { id, nome: `${indice.progetto} (anteprima)`, repo: "anteprima/locale", branch: "main" }, indice });
  }
  const di = (id: string) => indici.get(id)?.indice;
  return {
    workspaces: async () => [...indici.values()].map((x) => x.ws).sort((a, b) => a.nome.localeCompare(b.nome, "it")),
    workspace: async (id) => indici.get(id)?.ws ?? null,
    ultimaIndicizzazione: async (id) => {
      const indice = di(id);
      if (!indice) return null;
      return perSchermoIndicizzazione({
        ricevuta_il: new Date().toISOString(),
        commit_sha: null,
        durata_ms: null,
        documenti: indice.documenti.length,
        oggetti: indice.oggetti.length,
        legami: indice.legami.length,
        diagnostica: indice.diagnostica,
        viste: indice.viste ?? [],
        etichette: indice.etichette ?? {},
        categoria: indice.categoria ?? null,
        ruoli: indice.ruoli ?? {},
        // Un JSON prodotto prima della sintesi: la si calcola qui, con la stessa funzione.
        sintesi: indice.sintesi ?? calcolaSintesi(indice.oggetti, indice.ruoli ?? {}),
      });
    },
    documenti: async (id) => (di(id)?.documenti ?? []).map(({ contenuto: _c, ...d }) => d),
    documento: async (id, percorso) => di(id)?.documenti.find((d) => d.percorso === percorso) ?? null,
    oggetti: async (id) => (di(id)?.oggetti ?? []).map(perSchermo),
    legami: async (id) => di(id)?.legami ?? [],
    cercaDocumenti: async (id, testo) => {
      const t = testo.toLowerCase();
      return (di(id)?.documenti ?? []).filter((d) => d.contenuto.toLowerCase().includes(t) || d.titolo.toLowerCase().includes(t)).slice(0, 50);
    },
    commit: async (id, dal) =>
      (di(id)?.commit ?? []).filter((c) => new Date(c.data) >= dal).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 1000),
  };
}
