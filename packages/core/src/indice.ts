import path from "node:path/posix";
import picomatch from "picomatch";
import { idDalTitolo, leggiOggetti, testoNudo, type OggettoLetto } from "./formati.ts";
import { leggiMarkdown, type MarkdownLetto } from "./markdown.ts";
import type { Diagnosi, Documento, Indice, Legame, Oggetto, Posizione } from "./modello.ts";
import { RUOLI, type Ruolo } from "./convenzioni.ts";
import { compila, type Schema, type TipoConfig } from "./schema.ts";
import { sintesi } from "./sintesi.ts";
import type { Sorgente } from "./sorgente.ts";

const MARKDOWN = /\.md$/i;

/** Stima grezza: in italiano un token vale circa 3,5 caratteri. Basta per confrontare i pesi. */
export const stimaToken = (testo: string) => Math.ceil(testo.length / 3.5);

/** Dice se una cartella si può saltare per intero, dati i glob di esclusione. Serve a `sorgenteLocale`. */
export function potatura(schema: Schema): (cartella: string) => boolean {
  const escl = picomatch(schema.escludi, { dot: true });
  return (cartella) => escl(`${cartella}/__plancia__`) && escl(`${cartella}/x/__plancia__.md`);
}

/**
 * Legge il repo e costruisce l'indice da capo. È l'unica implementazione: la usano l'Action,
 * la CLI e la web app.
 */
export async function costruisciIndice(sorgente: Sorgente, schema: Schema): Promise<Indice> {
  const diagnostica: Diagnosi[] = [];
  const tutti = await sorgente.elenca();
  const esistenti = new Set(tutti);
  const cartelle = new Set<string>();
  for (const p of tutti) for (let d = path.dirname(p); d !== "."; d = path.dirname(d)) cartelle.add(d);

  const incluso = picomatch(schema.indicizza, { dot: true });
  const escluso = picomatch(schema.escludi, { dot: true });
  const percorsi = tutti.filter((p) => MARKDOWN.test(p) && incluso(p) && !escluso(p));
  const indicizzati = new Set(percorsi);

  const aree = Object.entries(schema.aree).map(([nome, g]) => [nome, picomatch(g, { dot: true })] as const);
  const areaDi = (p: string) => aree.find(([, m]) => m(p))?.[0] ?? null;

  const tipi = Object.entries(schema.tipi).map(([nome, cfg]) => ({ nome, cfg, fonte: picomatch(cfg.fonte, { dot: true }) }));
  for (const t of tipi) {
    const nelRepo = tutti.filter((p) => t.fonte(p));
    if (nelRepo.length === 0) {
      diagnostica.push({ livello: "avviso", codice: "fonte-vuota", messaggio: `Il tipo "${t.nome}" non trova file in ${t.cfg.fonte.join(", ")}` });
    } else if (!nelRepo.some((p) => indicizzati.has(p))) {
      diagnostica.push({ livello: "avviso", codice: "fonte-non-indicizzata", messaggio: `I file del tipo "${t.nome}" sono esclusi da indicizza/escludi` });
    }
  }

  // 1. Documenti e oggetti
  const documenti: Documento[] = [];
  const letti = new Map<string, MarkdownLetto>();
  const grezzi: OggettoLetto[] = [];
  for (const p of percorsi) {
    const contenuto = await sorgente.leggi(p);
    const letto = leggiMarkdown(contenuto);
    letti.set(p, letto);
    if (letto.erroreYaml) {
      diagnostica.push({ livello: "avviso", codice: "yaml-non-valido", messaggio: letto.erroreYaml, percorso: p, riga: 1 });
    }
    documenti.push({
      chiave: `doc:${p}`,
      percorso: p,
      area: areaDi(p),
      tipo: tipi.find((t) => t.cfg.formato === "documento" && t.fonte(p))?.nome ?? null,
      titolo: letto.titolo ?? path.basename(p, ".md"),
      intestazioni: letto.intestazioni,
      token: stimaToken(contenuto),
      byte: Buffer.byteLength(contenuto),
      contenuto,
    });
    for (const t of tipi) if (t.fonte(p)) grezzi.push(...leggiOggetti(t.nome, t.cfg, p, letto));
  }

  const unite = unisciRegistri(grezzi, schema, tipi, diagnostica);

  // Lo stesso ID ripetuto nello stesso tipo e nello stesso file (una decisione presa e poi riaperta):
  // una riga è quella corrente, le altre sono superate da lei. Tra file diversi invece resta ambiguo.
  const correnteDi = new Map<OggettoLetto, OggettoLetto>();
  const gruppi = new Map<string, OggettoLetto[]>();
  for (const g of grezzi) {
    if (!g.id) continue;
    const k = `${g.tipo}|${g.id}|${g.percorso}`;
    gruppi.set(k, [...(gruppi.get(k) ?? []), g]);
  }
  for (const gruppo of gruppi.values()) {
    if (gruppo.length < 2) continue;
    const corrente = scegliCorrente(gruppo);
    for (const g of gruppo) if (g !== corrente) correnteDi.set(g, corrente);
    diagnostica.push({
      livello: "info",
      codice: "id-superato",
      messaggio: `${corrente.id}: vale la riga ${corrente.riga}, superate le righe ${gruppo.filter((g) => g !== corrente).map((g) => g.riga).join(", ")}`,
      percorso: corrente.percorso,
      riga: corrente.riga,
    });
  }

  const oggetti: Oggetto[] = [];
  const chiaveDi = new Map<OggettoLetto, string>();
  const superate = new Set<string>();
  const chiaviUsate = new Set<string>();
  const rientri = new Map<string, number>();
  for (const g of grezzi) {
    if (unite.secondarie.has(g)) continue;
    const { rientro, ...resto } = g;
    const conPosizione = `${g.tipo}:${g.id}@${g.percorso}#${g.riga}`;
    // Un record senza ID è il suo file: il percorso è già una chiave stabile.
    const formato = schema.tipi[g.tipo]?.formato;
    let chiave = correnteDi.has(g)
      ? conPosizione
      : g.id
        ? `${g.tipo}:${g.id}`
        : formato === "file-per-record"
          ? `${g.tipo}:${g.percorso}`
          : `${g.tipo}:${g.percorso}#${g.riga}`;
    if (chiaviUsate.has(chiave)) {
      diagnostica.push({
        livello: "avviso",
        codice: "id-duplicato",
        messaggio: `${g.id} compare come ${g.tipo} in più file`,
        percorso: g.percorso,
        riga: g.riga,
      });
      chiave = conPosizione;
    }
    if (correnteDi.has(g)) superate.add(chiave);
    chiaviUsate.add(chiave);
    chiaveDi.set(g, chiave);
    rientri.set(chiave, rientro);
    const altrove = unite.altrove.get(g);
    oggetti.push({ chiave, ...resto, area: areaDi(g.percorso), ...(altrove ? { altrove } : {}) });
  }
  for (const t of tipi) {
    const senza = oggetti.filter((o) => o.tipo === t.nome && !o.id).length;
    if (senza > 0 && t.cfg.formato !== "file-per-record") {
      const tot = oggetti.filter((o) => o.tipo === t.nome).length;
      diagnostica.push({ livello: "info", codice: "oggetto-senza-id", messaggio: `${t.nome}: ${senza} oggetti su ${tot} senza ID` });
    }
  }

  // Indici di appoggio: per ID, e per file (per sapere quale oggetto contiene una riga).
  const perId = new Map<string, Oggetto[]>();
  // Le righe superate non concorrono: un ID citato porta alla riga corrente.
  for (const o of oggetti) if (o.id && !superate.has(o.chiave)) perId.set(o.id, [...(perId.get(o.id) ?? []), o]);
  const perFile = new Map<string, Oggetto[]>();
  for (const o of oggetti) perFile.set(o.percorso, [...(perFile.get(o.percorso) ?? []), o]);
  // Le righe che occupa ogni oggetto, file per file: per un registro unito anche le righe negli altri file.
  type Spazio = { chiave: string; id: string | null; riga: number; rigaFine: number };
  const spazi = new Map<string, Spazio[]>();
  const occupa = (p: string, x: Spazio) => spazi.set(p, [...(spazi.get(p) ?? []), x]);
  for (const o of oggetti) {
    occupa(o.percorso, o);
    for (const a of o.altrove ?? []) occupa(a.percorso, { chiave: o.chiave, id: o.id, riga: a.riga, rigaFine: a.rigaFine });
  }

  /** L'oggetto più interno che contiene la riga, altrimenti il documento. */
  const titolareDi = (p: string, riga: number): { chiave: string; id: string | null } => {
    let migliore: Spazio | undefined;
    for (const o of spazi.get(p) ?? []) {
      if (o.riga <= riga && riga <= o.rigaFine && (!migliore || o.riga >= migliore.riga)) migliore = o;
    }
    return migliore ? { chiave: migliore.chiave, id: migliore.id } : { chiave: `doc:${p}`, id: null };
  };

  const ambigui = new Map<string, number>();
  /** Risolve un ID in una chiave di oggetto, oppure in `id:<ID>` se non si può. */
  const risolvi = (id: string): { a: string; risolto: boolean } => {
    const c = perId.get(id) ?? [];
    if (c.length === 1) return { a: c[0]!.chiave, risolto: true };
    if (c.length > 1) ambigui.set(id, (ambigui.get(id) ?? 0) + 1);
    return { a: `id:${id}`, risolto: false };
  };

  // 2. Legami
  const legami: Legame[] = [];
  const visti = new Set<string>();
  const aggiungi = (l: Legame) => {
    const k = `${l.da}|${l.a}|${l.tipo}|${l.percorso}|${l.riga}`;
    if (visti.has(k) || l.da === l.a) return;
    visti.add(k);
    legami.push(l);
  };

  // contiene: documento → oggetto, oppure oggetto → sotto-oggetto (riga rientrata dentro un'altra)
  for (const [p, lista] of perFile) {
    for (const o of lista) {
      const r = rientri.get(o.chiave) ?? 0;
      const genitore = lista
        .filter((x) => x !== o && x.riga < o.riga && o.riga <= x.rigaFine && (rientri.get(x.chiave) ?? 0) < r)
        .sort((a, b) => b.riga - a.riga)[0];
      aggiungi({ da: genitore?.chiave ?? `doc:${p}`, a: o.chiave, tipo: "contiene", percorso: p, riga: o.riga, risolto: true });
    }
  }

  // Un registro unito sta anche negli altri file: anche quei documenti lo contengono.
  for (const o of oggetti) {
    for (const a of o.altrove ?? []) aggiungi({ da: `doc:${a.percorso}`, a: o.chiave, tipo: "contiene", percorso: a.percorso, riga: a.riga, risolto: true });
  }

  // sostituisce, derivato: la riga corrente sostituisce quelle superate con lo stesso ID
  for (const [vecchia, corrente] of correnteDi) {
    aggiungi({ da: chiaveDi.get(corrente)!, a: chiaveDi.get(vecchia)!, tipo: "sostituisce", percorso: corrente.percorso, riga: corrente.riga, risolto: true });
  }

  // link: i collegamenti Markdown tra file del repo
  for (const [p, letto] of letti) {
    for (const c of letto.collegamenti) {
      const destinazione = risolviLink(p, c.url);
      if (!destinazione) continue;
      const da = titolareDi(p, c.riga).chiave;
      const base = { tipo: "link" as const, percorso: p, riga: c.riga, risolto: true };
      if (indicizzati.has(destinazione)) aggiungi({ da, a: `doc:${destinazione}`, ...base });
      else if (indicizzati.has(`${destinazione}/README.md`)) aggiungi({ da, a: `doc:${destinazione}/README.md`, ...base });
      // Un link verso un file escluso dallo schema non è rotto: è solo fuori dall'indice.
      else if (!escluso(destinazione) && !escluso(`${destinazione}/x.md`) && !esistenti.has(destinazione) && !cartelle.has(destinazione)) {
        diagnostica.push({ livello: "avviso", codice: "link-rotto", messaggio: `${c.url} non esiste`, percorso: p, riga: c.riga });
      }
    }
  }

  // cita: gli ID citati nel testo
  if (schema.id_citabili) {
    const re = compila(schema.id_citabili, "g");
    for (const [p, letto] of letti) {
      letto.righeTesto.forEach((linea, i) => {
        for (const m of linea.matchAll(re)) {
          const id = m[1] ?? m[0];
          const titolare = titolareDi(p, i + 1);
          if (titolare.id === id) continue;
          aggiungi({ da: titolare.chiave, ...risolvi(id), tipo: "cita", percorso: p, riga: i + 1 });
        }
      });
    }
  }

  // cita, per nome: i titoli degli oggetti dei registri ("Ana Ferri", "Acme SpA") scritti nel testo
  const nomi = nomiCitabili(oggetti.filter((o) => schema.tipi[o.tipo]?.registro && o.id && !superate.has(o.chiave)));
  if (nomi.re) {
    for (const [p, letto] of letti) {
      letto.righeTesto.forEach((linea, i) => {
        for (const m of linea.matchAll(nomi.re!)) {
          const a = nomi.chiavi.get(m[0].replace(/\s+/g, " ").toLocaleLowerCase("it"));
          if (!a) continue;
          aggiungi({ da: titolareDi(p, i + 1).chiave, a, tipo: "cita", percorso: p, riga: i + 1, risolto: true });
        }
      });
    }
  }

  // campo e sostituisce: i campi strutturati che puntano ad altri oggetti. Nei file-per-record tutti i
  // campi dell'intestazione; nelle tabelle solo `sostituisce` (le altre celle sono testo, già in "cita").
  const reCampo = schema.id_citabili ? compila(schema.id_citabili, "g") : null;
  const sostituzioni = new Set<string>();
  for (const o of oggetti) {
    const formato = schema.tipi[o.tipo]?.formato;
    if (formato !== "file-per-record" && formato !== "tabella") continue;
    for (const [k, v] of Object.entries(o.campi)) {
      if (k === "id" || (formato === "tabella" && k !== "sostituisce")) continue;
      const tipo = k === "sostituisce" ? "sostituisce" : "campo";
      for (const valore of (Array.isArray(v) ? v : [v]).filter((x) => typeof x === "string" || typeof x === "number")) {
        const s = String(valore);
        const ids = reCampo ? [...s.matchAll(reCampo)].map((m) => m[1] ?? m[0]) : tipo === "sostituisce" ? [s] : [];
        for (const id of ids) {
          const l: Legame = { da: o.chiave, ...risolvi(id), tipo, percorso: o.percorso, riga: o.riga };
          if (tipo === "sostituisce") sostituzioni.add(`${l.da}|${l.a}|${l.riga}`);
          aggiungi(l);
        }
      }
    }
  }
  // La cella "sostituisce" è anche testo: quella citazione è già il legame sostituisce, non la conto due volte.
  for (let i = legami.length - 1; i >= 0; i--) {
    const l = legami[i]!;
    if (l.tipo === "cita" && sostituzioni.has(`${l.da}|${l.a}|${l.riga}`)) legami.splice(i, 1);
  }

  for (const [id, n] of ambigui) {
    const dove = perId.get(id)!.map((o) => `${o.tipo} in ${o.percorso}:${o.riga}`).join(", ");
    diagnostica.push({ livello: "avviso", codice: "id-ambiguo", messaggio: `${id} corrisponde a più oggetti (${dove}); citazioni non risolte: ${n}` });
  }

  const etichette = Object.fromEntries(
    Object.entries(schema.tipi)
      .filter(([, t]) => t.etichetta)
      .map(([nome, t]) => [nome, { singolare: t.etichetta!, plurale: t.plurale ?? t.etichetta! }]),
  );
  const ruoli = ruoliDelloSchema(schema);
  const tipiConStato = Object.entries(schema.tipi).filter(([, t]) => !t.registro).map(([nome]) => nome);
  return {
    progetto: schema.progetto,
    categoria: schema.categoria ?? null,
    ruoli,
    etichette,
    documenti,
    oggetti,
    legami,
    diagnostica,
    viste: schema.viste,
    sintesi: sintesi(oggetti, ruoli, tipiConStato),
  };
}

/** Il ruolo di ogni tipo: quello dichiarato, altrimenti il nome se è un ruolo. */
export function ruoliDelloSchema(schema: Schema): Record<string, Ruolo> {
  const ruoli: Record<string, Ruolo> = {};
  for (const [nome, t] of Object.entries(schema.tipi)) {
    const r = t.ruolo ?? ((RUOLI as readonly string[]).includes(nome) ? (nome as Ruolo) : undefined);
    if (r) ruoli[nome] = r;
  }
  return ruoli;
}

/**
 * Registri: dà l'ID dal titolo alle righe che non ne hanno uno (se il titolo è unico nel file) e unisce
 * le righe dello stesso oggetto in file diversi. Vale la prima secondo l'ordine di `fonte`; le altre
 * finiscono in `altrove`, ognuna con i suoi campi. Lo stato, se manca, viene dalle altre.
 */
function unisciRegistri(
  grezzi: OggettoLetto[],
  schema: Schema,
  tipi: { nome: string; cfg: TipoConfig; fonte: (p: string) => boolean }[],
  diagnostica: Diagnosi[],
): { secondarie: Set<OggettoLetto>; altrove: Map<OggettoLetto, Posizione[]> } {
  const secondarie = new Set<OggettoLetto>();
  const altrove = new Map<OggettoLetto, Posizione[]>();
  const registro = (g: OggettoLetto) => schema.tipi[g.tipo]?.registro === true;

  const perFile = new Map<string, OggettoLetto[]>();
  for (const g of grezzi) {
    if (!registro(g) || g.id) continue;
    const id = idDalTitolo(g.titolo);
    if (!id) continue;
    const k = `${g.tipo}|${g.percorso}|${id}`;
    perFile.set(k, [...(perFile.get(k) ?? []), g]);
  }
  // Due righe "Da trovare" nello stesso file non sono la stessa persona: restano senza ID.
  for (const [k, lista] of perFile) if (lista.length === 1) lista[0]!.id = k.split("|")[2]!;

  const ordine = (g: OggettoLetto) => {
    const fonti = tipi.find((t) => t.nome === g.tipo)?.cfg.fonte ?? [];
    const i = fonti.findIndex((f) => picomatch(f, { dot: true })(g.percorso));
    return i < 0 ? fonti.length : i;
  };
  const gruppi = new Map<string, OggettoLetto[]>();
  for (const g of grezzi) if (registro(g) && g.id) gruppi.set(`${g.tipo}|${g.id}`, [...(gruppi.get(`${g.tipo}|${g.id}`) ?? []), g]);
  for (const gruppo of gruppi.values()) {
    const file = new Set(gruppo.map((g) => g.percorso));
    // Solo una riga per file: le ripetizioni nello stesso file sono storia (vedi "id-superato").
    if (file.size < 2 || file.size !== gruppo.length) continue;
    gruppo.sort((a, b) => ordine(a) - ordine(b) || a.percorso.localeCompare(b.percorso));
    const [prima, ...altre] = gruppo as [OggettoLetto, ...OggettoLetto[]];
    for (const g of altre) {
      secondarie.add(g);
      if (!prima.stato && g.stato) prima.stato = g.stato;
    }
    altrove.set(
      prima,
      altre.map((g) => ({ percorso: g.percorso, riga: g.riga, rigaFine: g.rigaFine, sezione: g.sezione, campi: g.campi })),
    );
    diagnostica.push({
      livello: "info",
      codice: "registro-unito",
      messaggio: `${testoNudo(prima.titolo)}: una scheda per ${gruppo.length} righe (${gruppo.map((g) => `${g.percorso}:${g.riga}`).join(", ")})`,
      percorso: prima.percorso,
      riga: prima.riga,
    });
  }
  return { secondarie, altrove };
}

/**
 * I nomi con cui un oggetto di registro si riconosce nel testo: il titolo e, se ha una parentesi,
 * il titolo senza ("Lisa di Sevo (Prana)" → anche "Lisa di Sevo"). Un nome di due oggetti non vale.
 */
function nomiCitabili(oggetti: Oggetto[]): { re: RegExp | null; chiavi: Map<string, string> } {
  const chiavi = new Map<string, string>();
  const doppi = new Set<string>();
  for (const o of oggetti) {
    const titolo = testoNudo(o.titolo);
    const varianti = new Set([titolo, titolo.replace(/\s*\([^)]*\)\s*/g, " ").trim()]);
    for (const v of varianti) {
      if ((v.match(/\p{L}/gu)?.length ?? 0) < 4) continue;
      const k = v.replace(/\s+/g, " ").toLocaleLowerCase("it");
      if (chiavi.has(k) && chiavi.get(k) !== o.chiave) doppi.add(k);
      chiavi.set(k, o.chiave);
    }
  }
  for (const d of doppi) chiavi.delete(d);
  if (chiavi.size === 0) return { re: null, chiavi };
  const alternative = [...chiavi.keys()]
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"));
  return { re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternative.join("|")})(?![\\p{L}\\p{N}])`, "giu"), chiavi };
}

/**
 * Tra righe con lo stesso ID: la più recente se tutte hanno una data nel campo `data`,
 * altrimenti l'ultima nel file (le tabelle cronologiche e le sezioni "aperte" dopo le "prese").
 */
function scegliCorrente(gruppo: OggettoLetto[]): OggettoLetto {
  const date = gruppo.map((g) => /\d{4}-\d{2}-\d{2}/.exec(String(g.campi["data"] ?? ""))?.[0]);
  if (date.every((d) => d !== undefined)) {
    let i = 0;
    date.forEach((d, j) => {
      if (d! >= date[i]!) i = j;
    });
    return gruppo[i]!;
  }
  return gruppo.reduce((a, b) => (b.riga > a.riga ? b : a));
}

/** Il percorso nel repo a cui punta un link, oppure null se è esterno o un'ancora nello stesso file. */
export function risolviLink(da: string, url: string): string | null {
  if (!url || url.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//")) return null;
  let u = url.split("#")[0]!.split("?")[0]!;
  try {
    u = decodeURI(u);
  } catch {
    /* lascio l'URL così com'è */
  }
  if (!u) return null;
  const assoluto = u.startsWith("/") ? path.normalize(u.slice(1)) : path.join(path.dirname(da), u);
  const pulito = assoluto.replace(/\/$/, "");
  // Fuori dal repo, o la radice stessa: non è un legame tra file indicizzati.
  if (pulito === "" || pulito === "." || pulito === ".." || pulito.startsWith("../")) return null;
  return pulito;
}
