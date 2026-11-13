/**
 * Da dove vengono i file. Il resto del pacchetto non sa se legge dal disco, da un checkout
 * nell'Action o dall'API di GitHub: è ciò che permette una sola implementazione.
 */
export interface Sorgente {
  /** Percorsi relativi alla radice del repo, con `/` come separatore. */
  elenca(): Promise<string[]>;
  leggi(percorso: string): Promise<string>;
}

/** Sorgente in memoria: per i test e per la web app quando ha già i file. */
export function sorgenteInMemoria(file: Record<string, string>): Sorgente {
  return {
    elenca: async () => Object.keys(file).sort(),
    leggi: async (p) => {
      const t = file[p];
      if (t === undefined) throw new Error(`file non trovato: ${p}`);
      return t;
    },
  };
}
