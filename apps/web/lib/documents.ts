import { parseMarkdown, resolveLink, wikilinksToMarkdown, wikiResolver } from "@plancia/core";
import GithubSlugger from "github-slugger";
import { dict, LOCALE, type Lang } from "./i18n";
import { hrefDocument } from "./paths";

/** Pure helpers of the Documents screen: they are tested. */

/** "4.2k tokens", "820 tokens". */
export function formatTokens(n: number, lang: Lang = "en"): string {
  return dict(lang).documents.tokens(compact(n, lang));
}

/** Just the compact number: "4.2k", "820". */
export function compact(n: number, lang: Lang = "en"): string {
  const locale = lang === "en" ? "en-US" : LOCALE[lang];
  if (n < 1000) return n.toLocaleString(locale);
  const k = n / 1000;
  return `${k.toLocaleString(locale, { maximumFractionDigits: k < 10 ? 1 : 0 })}k`;
}

const YAML_RE = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** Removes the leading YAML front matter from the text to render. */
export function withoutFrontMatter(text: string): string {
  return text.replace(YAML_RE, "");
}

export interface TocEntry {
  level: number;
  text: string;
  slug: string;
}

/**
 * The anchors of the headings, computed like rehype-slug: one slugger per document, every heading in
 * order (also those the table of contents does not show), so duplicates get the same suffix (-1, -2…).
 */
export function tocEntries(headings: { level: number; text: string }[], levels: number[] = [2, 3]): TocEntry[] {
  const slugger = new GithubSlugger();
  const all = headings.map((h) => ({ level: h.level, text: h.text, slug: slugger.slug(h.text) }));
  return all.filter((v) => levels.includes(v.level));
}

export type RewrittenLink =
  | { kind: "internal"; href: string }
  | { kind: "anchor"; href: string }
  | { kind: "external"; href: string }
  | { kind: "not-indexed"; target: string };

/**
 * Where a link of a document leads inside Plancia: to another indexed document (with its anchor, if any),
 * an anchor in the same page, an external site, or a file of the repo Plancia does not index (it stays text).
 */
export function rewriteLink(ws: string, fromPath: string, href: string, indexed: Set<string>): RewrittenLink {
  if (href.startsWith("#")) return { kind: "anchor", href };
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) return { kind: "external", href };
  const target = resolveLink(fromPath, href);
  if (!target) return { kind: "not-indexed", target: href };
  const anchor = href.includes("#") ? `#${href.split("#")[1]}` : "";
  if (indexed.has(target)) return { kind: "internal", href: hrefDocument(ws, target) + anchor };
  if (indexed.has(`${target}/README.md`)) return { kind: "internal", href: hrefDocument(ws, `${target}/README.md`) + anchor };
  return { kind: "not-indexed", target };
}

/**
 * The text to render, with its wikilinks (`[[Note]]`) written as Markdown links to the indexed documents they
 * name, so `rewriteLink` treats them like any other link; a heading becomes its rehype-slug anchor.
 */
export function withWikilinks(text: string, fromPath: string, indexed: Set<string>): string {
  if (!text.includes("[[")) return text;
  return wikilinksToMarkdown(text, parseMarkdown(text).wikilinks, fromPath, wikiResolver(indexed), (h) => new GithubSlugger().slug(h));
}

/** The document path from the (encoded) URL segments. */
export function pathFromSegments(segments: string[]): string {
  return segments.map((s) => decodeURIComponent(s)).join("/");
}

/** A front-matter value as short text. */
export function fieldValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (Array.isArray(v)) return v.map(fieldValue).join(", ");
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
