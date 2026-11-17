import type { Ruolo } from "./convenzioni.ts";
import type { Sintesi } from "./sintesi.ts";

/**
 * Il modello dell'indice: quello che l'indicizzatore produce e la web app legge.
 * Si ricostruisce sempre da capo dal repo, che resta la verità.
 */

export interface Documento {
  /** `doc:<percorso>` */
  chiave: string;
  percorso: string;
  area: string | null;
  /** Il tipo di formato `documento` che lo dichiara (per esempio `log`), se c'è. */
  tipo: string | null;
  titolo: string;
  intestazioni: { livello: number; testo: string; riga: number }[];
  /** Stima dei token che costa leggerlo per intero. */
  token: number;
  byte: number;
  contenuto: string;
}

export interface Oggetto {
  /**
   * `<tipo>:<id>` se l'oggetto ha un ID; `<tipo>:<percorso>` per un file-per-record senza ID;
   * altrimenti `<tipo>:<percorso>#<riga>`, che cambia se il file cambia (Domande aperte, punto 4).
   */
  chiave: string;
  tipo: string;
  id: string | null;
  titolo: string;
  stato: string | null;
  campi: Record<string, unknown>;
  percorso: string;
  /** Prima riga dell'oggetto nel file (1 per i file-per-record). */
  riga: number;
  /** Ultima riga che appartiene all'oggetto (sotto-voci comprese). */
  rigaFine: number;
  area: string | null;
  /** L'intestazione o il paragrafo in grassetto più vicino sopra l'oggetto (null per i file-per-record). */
  sezione: string | null;
  /** Registri: le altre righe, in altri file, che descrivono lo stesso oggetto (la persona anche tra gli investitori). */
  altrove?: Posizione[];
}

/** Un'altra riga dello stesso oggetto, con i suoi campi. */
export interface Posizione {
  percorso: string;
  riga: number;
  rigaFine: number;
  sezione: string | null;
  campi: Record<string, unknown>;
}

export const TIPI_LEGAME = ["link", "cita", "campo", "contiene", "sostituisce"] as const;
export type TipoLegame = (typeof TIPI_LEGAME)[number];

export interface Legame {
  /** Chiave di un documento o di un oggetto. */
  da: string;
  /** Chiave di un documento o di un oggetto; `id:<ID>` se l'ID citato non corrisponde a nessun oggetto noto. */
  a: string;
  tipo: TipoLegame;
  /** Dove si trova la prova del legame. */
  percorso: string;
  riga: number;
  /** Falso se l'ID citato non corrisponde a nessun oggetto, o se più oggetti hanno lo stesso ID. */
  risolto: boolean;
}

export type CodiceDiagnosi =
  | "link-rotto"
  | "id-ambiguo"
  | "id-duplicato"
  | "id-superato"
  | "fonte-vuota"
  | "fonte-non-indicizzata"
  | "yaml-non-valido"
  | "oggetto-senza-id"
  | "registro-unito";

export interface Diagnosi {
  livello: "errore" | "avviso" | "info";
  codice: CodiceDiagnosi;
  messaggio: string;
  percorso?: string;
  riga?: number;
}

/** Un commit recente: serve a "cosa è cambiato" in Oggi. Solo il nome dell'autore, niente email. */
export interface Commit {
  sha: string;
  autore: string;
  /** ISO 8601 */
  data: string;
  messaggio: string;
  /** I file toccati (al massimo 100). */
  file: string[];
}

/** Una vista dichiarata nello schema (per esempio un kanban): l'app la riceve con l'indice. */
export interface VistaIndice {
  nome: string;
  tipo: "kanban" | "tabella" | "roadmap" | "registro";
  di: string[];
  dove?: string;
  colonne: string;
  campi?: string[];
  filtri?: string[];
}

/** Come mostrare il nome di un tipo, se lo schema lo dice. */
export interface Etichetta {
  singolare: string;
  plurale: string;
}

export interface Indice {
  progetto: string;
  /** La categoria del progetto dallo schema ("business"), per la panoramica. */
  categoria?: string | null;
  /** Il ruolo di ogni tipo che ne ha uno (dichiarato o dal nome). */
  ruoli?: Record<string, Ruolo>;
  /** Numeri e voci da guardare per la panoramica di tutti i progetti. */
  sintesi?: Sintesi;
  /** Le etichette dei tipi dichiarate nello schema, per nome del tipo. */
  etichette: Record<string, Etichetta>;
  documenti: Documento[];
  oggetti: Oggetto[];
  legami: Legame[];
  diagnostica: Diagnosi[];
  viste: VistaIndice[];
  /** Gli ultimi commit, quando chi indicizza ha accesso a git (Action, prova locale). */
  commit?: Commit[];
}
