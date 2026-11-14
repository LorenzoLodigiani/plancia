import { readFile } from "node:fs/promises";
import type { Commit, Diagnosi, Documento, Etichetta, Indice, Legame, Oggetto, VistaIndice } from "@plancia/core";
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
const perSchermo = (o: Oggetto): Oggetto => ({ ...o, titolo: testoSemplice(o.titolo) });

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
        .select("ricevuta_il, commit_sha, durata_ms, documenti, oggetti, legami, diagnostica, viste, etichette")
        .eq("workspace_id", id)
        .order("ricevuta_il", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data as Indicizzazione | null;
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

async function fonteAnteprima(): Promise<Fonte> {
  const indice = JSON.parse(await readFile(process.env.PLANCIA_ANTEPRIMA!, "utf8")) as Indice;
  const ws: Workspace = { id: ID_ANTEPRIMA, nome: `${indice.progetto} (anteprima)`, repo: "anteprima/locale", branch: "main" };
  const qui = (id: string) => id === ID_ANTEPRIMA;
  return {
    workspaces: async () => [ws],
    workspace: async (id) => (qui(id) ? ws : null),
    ultimaIndicizzazione: async (id) =>
      qui(id)
        ? {
            ricevuta_il: new Date().toISOString(),
            commit_sha: null,
            durata_ms: null,
            documenti: indice.documenti.length,
            oggetti: indice.oggetti.length,
            legami: indice.legami.length,
            diagnostica: indice.diagnostica,
            viste: indice.viste ?? [],
            etichette: indice.etichette ?? {},
          }
        : null,
    documenti: async (id) => (qui(id) ? indice.documenti.map(({ contenuto: _c, ...d }) => d) : []),
    documento: async (id, percorso) => (qui(id) ? (indice.documenti.find((d) => d.percorso === percorso) ?? null) : null),
    oggetti: async (id) => (qui(id) ? indice.oggetti.map(perSchermo) : []),
    legami: async (id) => (qui(id) ? indice.legami : []),
    cercaDocumenti: async (id, testo) => {
      if (!qui(id)) return [];
      const t = testo.toLowerCase();
      return indice.documenti.filter((d) => d.contenuto.toLowerCase().includes(t) || d.titolo.toLowerCase().includes(t)).slice(0, 50);
    },
    commit: async (id, dal) =>
      qui(id) ? (indice.commit ?? []).filter((c) => new Date(c.data) >= dal).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 1000) : [],
  };
}
