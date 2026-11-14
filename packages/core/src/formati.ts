import { sezioneDi, type MarkdownLetto } from "./markdown.ts";
import type { Oggetto } from "./modello.ts";
import { compila, type TipoConfig } from "./schema.ts";

/** Un oggetto letto da un file, prima che l'indice gli dia la chiave definitiva. */
export type OggettoLetto = Omit<Oggetto, "chiave" | "area"> & {
  /** Rientro della riga (solo `righe`): serve a capire quale oggetto ne contiene un altro. */
  rientro: number;
};

export function leggiOggetti(tipo: string, cfg: TipoConfig, percorso: string, letto: MarkdownLetto): OggettoLetto[] {
  switch (cfg.formato) {
    case "righe":
      return leggiRighe(tipo, cfg, percorso, letto);
    case "tabella":
      return leggiTabelle(tipo, cfg, percorso, letto);
    case "file-per-record":
      return [leggiRecord(tipo, cfg, percorso, letto)];
    case "documento":
      return [];
  }
}

// ---------------------------------------------------------------- righe

function leggiRighe(tipo: string, cfg: TipoConfig, percorso: string, letto: MarkdownLetto): OggettoLetto[] {
  const re = compila(cfg.modello!);
  const reId = cfg.id ? compila(cfg.id) : null;
  const righe = letto.righeTesto;
  const trovati: OggettoLetto[] = [];

  righe.forEach((linea, i) => {
    const m = re.exec(linea);
    if (!m) return;
    const campi: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(m.groups ?? {})) {
      if (v === undefined) continue;
      // Lo stato si tiene grezzo: in `- [ ]` lo spazio è il valore "da fare".
      if (k === "stato") campi[k] = v;
      else if (v.trim() !== "") campi[k] = v.trim();
    }
    const id = typeof campi["id"] === "string" ? campi["id"] : (reId?.exec(linea)?.[0] ?? null);
    trovati.push({
      tipo,
      id,
      titolo: typeof campi["titolo"] === "string" ? campi["titolo"] : linea.trim(),
      stato: statoDa(campi["stato"], cfg),
      campi,
      percorso,
      riga: i + 1,
      rigaFine: i + 1,
      sezione: sezioneDi(letto, i + 1),
      rientro: rientroDi(linea),
    });
  });

  // Un oggetto si estende sulle righe sotto di lui (le sotto-voci) fino alla prima riga non vuota
  // con rientro uguale o minore, oppure a un'intestazione.
  for (const o of trovati) {
    let fine = o.riga;
    for (let j = o.riga; j < righe.length; j++) {
      const l = righe[j] ?? "";
      if (l.trim() === "") continue;
      if (rientroDi(l) <= o.rientro || /^#{1,6}\s/.test(l)) break;
      fine = j + 1;
    }
    o.rigaFine = fine;
  }
  return trovati;
}

function rientroDi(linea: string): number {
  const m = /^[ \t]*/.exec(linea)?.[0] ?? "";
  return m.replace(/\t/g, "    ").length;
}

// ---------------------------------------------------------------- tabella

function leggiTabelle(tipo: string, cfg: TipoConfig, percorso: string, letto: MarkdownLetto): OggettoLetto[] {
  const reId = cfg.id ? compila(cfg.id) : null;
  const sezioni = cfg.sezioni ? Object.entries(cfg.sezioni).map(([k, v]) => [normalizza(k), v] as const) : null;
  const colonnaTitolo = cfg.titolo ? chiaveCampo(cfg.titolo) : null;
  const colonnaStato = chiaveCampo(cfg.stato_da ?? "stato");
  const solo = cfg.tabelle?.map(normalizza);
  const trovati: OggettoLetto[] = [];

  for (const t of letto.tabelle) {
    if (solo && !solo.some((k) => senzaSimboli(normalizza(t.sezione ?? "")).startsWith(k))) continue;
    const colonne = t.colonne.map(chiaveCampo);
    // Una tabella senza la colonna del titolo non è di questo tipo (per esempio un riepilogo nello stesso file).
    if (colonnaTitolo && !colonne.includes(colonnaTitolo)) continue;
    let statoSezione: string | null = null;
    if (sezioni) {
      // Le intestazioni possono cominciare con un'emoji ("⛔ Serve da te"): la salto.
      const s = senzaSimboli(normalizza(t.sezione ?? ""));
      const hit = sezioni.find(([k]) => s.startsWith(k));
      if (!hit) continue;
      statoSezione = hit[1];
    }
    for (const r of t.righe) {
      const campi: Record<string, unknown> = {};
      colonne.forEach((c, i) => {
        const v = r.celle[i]?.trim();
        if (c && v) campi[c] = v;
      });
      const prima = r.celle[0]?.trim() ?? "";
      const id = reId ? idDellaRiga(r.celle, reId) : null;
      let titolo = colonnaTitolo ? campi[colonnaTitolo] : undefined;
      if (typeof titolo !== "string") {
        titolo = r.celle.map((c) => c.trim()).find((c) => c && c !== id && !sembraData(c)) ?? prima;
      }
      trovati.push({
        tipo,
        id,
        titolo: titolo as string,
        stato: statoDa(campi[colonnaStato], cfg) ?? statoSezione,
        campi,
        percorso,
        riga: r.riga,
        rigaFine: r.riga,
        sezione: t.sezione,
        rientro: 0,
      });
    }
  }
  return trovati;
}

/**
 * L'ID di una riga: nella prima cella, oppure all'inizio di un'altra cella
 * ("| 2026-11-10 | D1: il contratto minimo… |"). Un ID citato a metà testo non conta.
 */
function idDellaRiga(celle: string[], reId: RegExp): string | null {
  const prima = reId.exec(celle[0]?.trim() ?? "");
  if (prima) return prima[0];
  const dopo = reId.flags.includes("u") ? "(?![\\p{L}\\p{N}])" : "(?![A-Za-z0-9])";
  const inizio = new RegExp(`^(?:${reId.source})${dopo}`, reId.flags);
  for (const c of celle.slice(1)) {
    const m = inizio.exec(c.trim());
    if (m) return m[0];
  }
  return null;
}

function sembraData(c: string): boolean {
  return c.length <= 24 && /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(\/\d{2,4})?/.test(c);
}

// ---------------------------------------------------------------- file-per-record

function leggiRecord(tipo: string, cfg: TipoConfig, percorso: string, letto: MarkdownLetto): OggettoLetto {
  const campi = { ...(letto.intestazioneYaml ?? {}) };
  const nomeFile = percorso.split("/").pop()!.replace(/\.md$/i, "");
  const titolo = [campi["nome"], campi["titolo"], campi["title"], letto.titolo].find((v) => typeof v === "string" && v.trim());
  return {
    tipo,
    id: campi["id"] !== undefined && campi["id"] !== null ? String(campi["id"]) : null,
    titolo: (titolo as string | undefined) ?? nomeFile,
    stato: statoDa(campi[cfg.stato_da ?? "stato"], cfg),
    campi,
    percorso,
    riga: 1,
    rigaFine: Math.max(1, letto.righeTesto.length),
    sezione: null,
    rientro: 0,
  };
}

// ---------------------------------------------------------------- comuni

function statoDa(grezzo: unknown, cfg: TipoConfig): string | null {
  if (grezzo === undefined || grezzo === null) return null;
  const s = String(grezzo);
  return cfg.stati?.[s] ?? cfg.stati?.[s.trim()] ?? s.trim();
}

/** "Perché" → "perche", "Data di inizio" → "data_di_inizio". */
export function chiaveCampo(s: string): string {
  return normalizza(s).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

/** Le intestazioni possono cominciare con un'emoji ("⛔ Serve da te"): la salto. */
const senzaSimboli = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "");

/** Il testo di una cella senza sintassi Markdown: `[Nome](url)` → "Nome", niente asterischi né backtick. */
export function testoNudo(s: string): string {
  return s
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Ana Ferri" → "ana-ferri": l'ID di un registro quando la riga non ne ha uno. */
export function idDalTitolo(titolo: string): string {
  return normalizza(testoNudo(titolo))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function normalizza(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
