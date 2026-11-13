import type { Nodes, Root, Table } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { parse as parseYaml } from "yaml";

export interface Intestazione {
  livello: number;
  testo: string;
  riga: number;
}

/**
 * Un gruppo del documento: un'intestazione oppure un paragrafo di primo livello che comincia in grassetto
 * ("**Mappa ATS Milano** (…)"), che in molti file fa da titoletto sopra un elenco.
 */
export interface Gruppo {
  testo: string;
  riga: number;
  /** 1-6 per le intestazioni, 7 per i paragrafi in grassetto. */
  livello: number;
}

export interface Collegamento {
  url: string;
  testo: string;
  riga: number;
}

export interface Tabella {
  riga: number;
  /** Il testo dell'intestazione più vicina sopra la tabella, se c'è. */
  sezione: string | null;
  colonne: string[];
  righe: { celle: string[]; riga: number }[];
}

export interface MarkdownLetto {
  intestazioneYaml: Record<string, unknown> | null;
  /** Errore di lettura dell'intestazione YAML, se c'è. */
  erroreYaml: string | null;
  titolo: string | null;
  intestazioni: Intestazione[];
  /** Intestazioni e paragrafi in grassetto, in ordine di riga: la sezione di ogni oggetto. */
  gruppi: Gruppo[];
  collegamenti: Collegamento[];
  tabelle: Tabella[];
  /** Le righe del file, con i blocchi di codice e l'intestazione YAML svuotati: base per citazioni e righe. */
  righeTesto: string[];
}

const RE_YAML = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

export function leggiMarkdown(testo: string): MarkdownLetto {
  let intestazioneYaml: Record<string, unknown> | null = null;
  let erroreYaml: string | null = null;
  let corpo = testo;

  const m = RE_YAML.exec(testo);
  if (m) {
    try {
      const v = parseYaml(m[1] ?? "");
      if (v && typeof v === "object" && !Array.isArray(v)) intestazioneYaml = v as Record<string, unknown>;
    } catch (e) {
      erroreYaml = (e as Error).message;
    }
    // Sostituisco l'intestazione con righe vuote: i numeri di riga restano quelli del file.
    corpo = "\n".repeat((m[0].match(/\n/g) ?? []).length) + testo.slice(m[0].length);
  }

  const albero: Root = fromMarkdown(corpo, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });

  const intestazioni: Intestazione[] = [];
  const collegamenti: Collegamento[] = [];
  const tabelle: Tabella[] = [];
  const righeCodice: [number, number][] = [];

  // I nodi di primo livello vengono in ordine: l'ultima intestazione vista è la sezione corrente.
  let sezione: string | null = null;
  const visita = (n: Nodes) => {
    const riga = n.position?.start.line ?? 0;
    switch (n.type) {
      case "heading":
        sezione = testoDi(n);
        intestazioni.push({ livello: n.depth, testo: sezione, riga });
        break;
      case "link":
        collegamenti.push({ url: n.url, testo: testoDi(n), riga });
        break;
      case "definition":
        collegamenti.push({ url: n.url, testo: n.label ?? n.identifier, riga });
        break;
      case "code":
        righeCodice.push([riga, n.position?.end.line ?? riga]);
        return;
      case "table":
        tabelle.push(leggiTabella(n, sezione));
        break;
    }
    if ("children" in n) for (const c of n.children) visita(c as Nodes);
  };
  visita(albero);

  const gruppi: Gruppo[] = [...intestazioni];
  for (const n of albero.children) {
    if (n.type !== "paragraph" || n.children[0]?.type !== "strong") continue;
    const testo = testoDi(n.children[0]).replace(/[:.]$/, "").trim();
    if (testo) gruppi.push({ testo, riga: n.position?.start.line ?? 0, livello: 7 });
  }
  gruppi.sort((a, b) => a.riga - b.riga);

  const righeTesto = corpo.split(/\r?\n/);
  for (const [da, a] of righeCodice) for (let i = da; i <= a; i++) righeTesto[i - 1] = "";

  const h1 = intestazioni.find((h) => h.livello === 1);
  const titoloYaml = intestazioneYaml?.["titolo"] ?? intestazioneYaml?.["title"];
  return {
    intestazioneYaml,
    erroreYaml,
    titolo: typeof titoloYaml === "string" ? titoloYaml : (h1?.testo ?? null),
    intestazioni,
    gruppi,
    collegamenti,
    tabelle,
    righeTesto,
  };
}

function leggiTabella(t: Table, sezione: string | null): Tabella {
  const [testa, ...corpo] = t.children;
  return {
    riga: t.position?.start.line ?? 0,
    sezione,
    colonne: testa ? testa.children.map(testoDi) : [],
    righe: corpo.map((r) => ({ celle: r.children.map(testoDi), riga: r.position?.start.line ?? 0 })),
  };
}

/** Il gruppo più vicino sopra una riga, titolo del documento escluso. */
export function sezioneDi(letto: Pick<MarkdownLetto, "gruppi">, riga: number): string | null {
  let trovato: string | null = null;
  for (const g of letto.gruppi) {
    if (g.riga >= riga) break;
    if (g.livello > 1) trovato = g.testo;
  }
  return trovato;
}

/** Il testo visibile di un nodo, senza la sintassi Markdown. */
export function testoDi(n: Nodes): string {
  if (n.type === "text" || n.type === "inlineCode") return n.value;
  if (n.type === "break") return " ";
  if ("children" in n) return (n.children as Nodes[]).map(testoDi).join("").trim();
  return "";
}
