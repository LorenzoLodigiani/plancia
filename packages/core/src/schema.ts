import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { RUOLI } from "./convenzioni.ts";

/**
 * `.plancia/schema.yaml`: tutto ciò che è specifico di un progetto sta qui, niente nel codice.
 */

const globs = z.union([z.string(), z.array(z.string())]).transform((v) => (Array.isArray(v) ? v : [v]));

export const FORMATI = ["file-per-record", "righe", "tabella", "documento"] as const;
export type Formato = (typeof FORMATI)[number];

const TipoSchema = z
  .object({
    /** Glob dei file che contengono gli oggetti di questo tipo. */
    fonte: globs,
    formato: z.enum(FORMATI),
    /** Come chiamarlo a schermo ("Task business"); di default il nome del tipo. */
    etichetta: z.string().min(1).optional(),
    /** Il plurale dell'etichetta, se diverso. */
    plurale: z.string().min(1).optional(),
    /** `righe`: espressione regolare con gruppi nominati (id, stato, titolo e qualunque altro campo). */
    modello: z.string().optional(),
    /** Mappa dal valore grezzo dello stato (per esempio "~") al nome dello stato ("in corso"). */
    stati: z.record(z.string(), z.string()).optional(),
    /** Espressione regolare dell'ID; in `tabella` si cerca nella prima cella della riga. */
    id: z.string().optional(),
    /** `file-per-record`: i campi attesi nell'intestazione YAML (gli altri si leggono comunque). */
    campi: z.array(z.string()).optional(),
    /** `tabella`: solo le tabelle sotto queste intestazioni; il valore è lo stato degli oggetti di quella sezione. */
    sezioni: z.record(z.string(), z.string()).optional(),
    /** `tabella`: la colonna da usare come titolo. Di default la prima colonna che non è ID né data. */
    titolo: z.string().optional(),
    /** `tabella`: solo le tabelle sotto queste intestazioni (inizio del testo, senza maiuscole né accenti). */
    tabelle: globs.optional(),
    /** `tabella` e `file-per-record`: la colonna o il campo da cui leggere lo stato, se non si chiama "stato". */
    stato_da: z.string().optional(),
    /**
     * Un registro (persone, aziende…): l'ID, se manca, viene dal titolo ("Ana Ferri" → `ana-ferri`);
     * le righe con lo stesso titolo in file diversi sono lo stesso oggetto; il titolo si cita per nome nel testo.
     */
    registro: z.boolean().optional(),
    /**
     * Cosa conta questo tipo per le schermate e la panoramica: `task`, `decisione` o `bloccante`.
     * Di default il nome del tipo, se è uno di questi ("task-casa" con `ruolo: task` conta come le task).
     */
    ruolo: z.enum(RUOLI).optional(),
  })
  .strict();

const VistaSchema = z.object({
  nome: z.string().min(1),
  /**
   * `kanban`: colonne per campo. `roadmap`: un file per fase, le attività raggruppate per sezione.
   * `registro`: una pagina a sé (persone, aziende…), con ricerca, filtri e tabella. `tabella` arriva dopo.
   */
  tipo: z.enum(["kanban", "tabella", "roadmap", "registro"]).default("kanban"),
  /** I tipi di oggetto che la vista mostra. */
  di: globs,
  /** Filtro: `campo~testo` (contiene, anche dentro una lista) o `campo=valore` (uguale). */
  dove: z.string().optional(),
  /** Il campo che fa le colonne; di default lo stato. */
  colonne: z.string().default("stato"),
  /** `registro`: i campi da mostrare come colonne, nell'ordine. Di default i primi del registro. */
  campi: z.array(z.string()).optional(),
  /** `registro`: i campi per cui filtrare. Di default quelli con pochi valori diversi. */
  filtri: z.array(z.string()).optional(),
});
export type Vista = z.infer<typeof VistaSchema>;

export const SchemaPlancia = z
  .object({
    progetto: z.string().min(1),
    /** Per raggruppare i progetti nella panoramica ("business", "personale"…): testo libero. */
    categoria: z.string().min(1).optional(),
    indicizza: globs.default(["**/*.md"]),
    escludi: globs.default([]),
    aree: z.record(z.string(), globs).default({}),
    tipi: z.record(z.string(), TipoSchema).default({}),
    /** Espressione regolare degli ID citabili nel testo; il gruppo 1, se c'è, è l'ID. */
    id_citabili: z.string().optional(),
    viste: z.array(VistaSchema).default([]),
  })
  .strict();

export type Schema = z.infer<typeof SchemaPlancia>;
export type TipoConfig = z.infer<typeof TipoSchema>;

export class ErroreSchema extends Error {
  constructor(public readonly problemi: string[]) {
    super(`schema.yaml non valido:\n- ${problemi.join("\n- ")}`);
  }
}

/** Legge e valida lo schema. Controlla anche che le espressioni regolari compilino. */
export function leggiSchema(testo: string): Schema {
  let grezzo: unknown;
  try {
    grezzo = parseYaml(testo);
  } catch (e) {
    throw new ErroreSchema([`YAML non leggibile: ${(e as Error).message}`]);
  }
  const esito = SchemaPlancia.safeParse(grezzo);
  if (!esito.success) {
    throw new ErroreSchema(esito.error.issues.map((i) => `${i.path.join(".") || "(radice)"}: ${i.message}`));
  }
  const schema = esito.data;
  const problemi: string[] = [];
  const prova = (dove: string, re: string | undefined) => {
    if (re === undefined) return;
    try {
      compila(re);
    } catch (e) {
      problemi.push(`${dove}: espressione regolare non valida (${(e as Error).message})`);
    }
  };
  prova("id_citabili", schema.id_citabili);
  for (const [nome, tipo] of Object.entries(schema.tipi)) {
    prova(`tipi.${nome}.modello`, tipo.modello);
    prova(`tipi.${nome}.id`, tipo.id);
    if (tipo.formato === "righe" && !tipo.modello) problemi.push(`tipi.${nome}: il formato righe richiede un modello`);
  }
  if (problemi.length) throw new ErroreSchema(problemi);
  return schema;
}

/** Compila un'espressione regolare dello schema: con il flag `u` se possibile, così `.` prende un'emoji intera. */
export function compila(re: string, flag = ""): RegExp {
  try {
    return new RegExp(re, flag + "u");
  } catch {
    return new RegExp(re, flag);
  }
}
