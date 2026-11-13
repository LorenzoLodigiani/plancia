import { risolviLink } from "@plancia/core";
import GithubSlugger from "github-slugger";
import { hrefDocumento } from "./percorsi";

/** Helper puri della schermata Documenti: si provano nei test. */

/** "4,2k token", "820 token". */
export function formattaToken(n: number): string {
  if (n < 1000) return `${n.toLocaleString("it-IT")} token`;
  const k = n / 1000;
  return `${k.toLocaleString("it-IT", { maximumFractionDigits: k < 10 ? 1 : 0 })}k token`;
}

/** Solo il numero compatto: "4,2k", "820". */
export function compatto(n: number): string {
  if (n < 1000) return n.toLocaleString("it-IT");
  const k = n / 1000;
  return `${k.toLocaleString("it-IT", { maximumFractionDigits: k < 10 ? 1 : 0 })}k`;
}

const RE_YAML = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** Toglie l'intestazione YAML iniziale dal testo da impaginare. */
export function senzaIntestazioneYaml(testo: string): string {
  return testo.replace(RE_YAML, "");
}

export interface VoceIndice {
  livello: number;
  testo: string;
  slug: string;
}

/**
 * Le ancore delle intestazioni, calcolate come rehype-slug: un solo slugger per documento,
 * tutte le intestazioni in ordine (anche quelle che l'indice non mostra), così i duplicati
 * prendono lo stesso suffisso (-1, -2…).
 */
export function vociIndice(intestazioni: { livello: number; testo: string }[], livelli: number[] = [2, 3]): VoceIndice[] {
  const slugger = new GithubSlugger();
  const tutte = intestazioni.map((h) => ({ livello: h.livello, testo: h.testo, slug: slugger.slug(h.testo) }));
  return tutte.filter((v) => livelli.includes(v.livello));
}

export type LinkRiscritto =
  | { tipo: "interno"; href: string }
  | { tipo: "ancora"; href: string }
  | { tipo: "esterno"; href: string }
  | { tipo: "non-indicizzato"; destinazione: string };

/**
 * Dove porta un link di un documento dentro Plancia: verso un altro documento indicizzato
 * (con l'eventuale ancora), un'ancora nella stessa pagina, un sito esterno, oppure un file del repo
 * che Plancia non indicizza (resta testo).
 */
export function riscriviLink(ws: string, daPercorso: string, href: string, indicizzati: Set<string>): LinkRiscritto {
  if (href.startsWith("#")) return { tipo: "ancora", href };
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) return { tipo: "esterno", href };
  const destinazione = risolviLink(daPercorso, href);
  if (!destinazione) return { tipo: "non-indicizzato", destinazione: href };
  const ancora = href.includes("#") ? `#${href.split("#")[1]}` : "";
  if (indicizzati.has(destinazione)) return { tipo: "interno", href: hrefDocumento(ws, destinazione) + ancora };
  if (indicizzati.has(`${destinazione}/README.md`)) return { tipo: "interno", href: hrefDocumento(ws, `${destinazione}/README.md`) + ancora };
  return { tipo: "non-indicizzato", destinazione };
}

/** Il percorso del documento dai segmenti dell'URL (codificati). */
export function percorsoDaSegmenti(segmenti: string[]): string {
  return segmenti.map((s) => decodeURIComponent(s)).join("/");
}

/** Un valore dell'intestazione YAML come testo breve. */
export function valoreCampo(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (Array.isArray(v)) return v.map(valoreCampo).join(", ");
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
