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
  | "oggetto-senza-id";

export interface Diagnosi {
  livello: "errore" | "avviso" | "info";
  codice: CodiceDiagnosi;
  messaggio: string;
  percorso?: string;
  riga?: number;
}

export interface Indice {
  progetto: string;
  documenti: Documento[];
  oggetti: Oggetto[];
  legami: Legame[];
  diagnostica: Diagnosi[];
}
