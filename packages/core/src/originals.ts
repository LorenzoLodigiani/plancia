import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * The originals of sources on the local disk (1.15): their checksum and their text, by page. No library
 * reads PDFs here (D38): `pdftotext` (poppler) is used when it is installed; otherwise, and for formats it
 * does not read, the agent passes the text in (`--text`). Text formats are read as they are.
 */

/** Formats read as text, one page. */
const TEXT_EXTENSIONS = new Set([".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".xml", ".yaml", ".yml"]);
const HTML_EXTENSIONS = new Set([".html", ".htm"]);

export type OriginalText =
  | { ok: true; pages: string[]; via: "pdftotext" | "text" | "html" }
  | { ok: false; reason: "no-pdftotext" | "unreadable" | "unsupported"; detail?: string };

/** The full SHA-256 of a file, in hex. */
export function fileSha256(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

/** Whether `pdftotext` can be run. */
export function hasPdftotext(): boolean {
  try {
    execFileSync("pdftotext", ["-v"], { stdio: "ignore", timeout: 5000 });
    return true;
  } catch (e) {
    // Old versions print the version and exit 99; only a missing program is "no".
    return (e as NodeJS.ErrnoException).code !== "ENOENT";
  }
}

/** The text of an original, by page: a PDF through `pdftotext`, text and HTML as they are. */
export function originalText(file: string, range?: { first?: number; last?: number }): OriginalText {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".pdf") {
    const args = ["-enc", "UTF-8", ...(range?.first ? ["-f", String(range.first)] : []), ...(range?.last ? ["-l", String(range.last)] : []), file, "-"];
    let out: string;
    try {
      out = execFileSync("pdftotext", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 });
    } catch (e) {
      const err = e as NodeJS.ErrnoException & { stderr?: string };
      if (err.code === "ENOENT") return { ok: false, reason: "no-pdftotext" };
      return { ok: false, reason: "unreadable", detail: String(err.stderr ?? err.message).trim().split("\n")[0] };
    }
    // pdftotext ends every page with a form feed.
    return { ok: true, pages: splitPages(out), via: "pdftotext" };
  }
  if (TEXT_EXTENSIONS.has(ext) || HTML_EXTENSIONS.has(ext)) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch (e) {
      return { ok: false, reason: "unreadable", detail: (e as Error).message };
    }
    return HTML_EXTENSIONS.has(ext) ? { ok: true, pages: [htmlText(text)], via: "html" } : { ok: true, pages: splitPages(text), via: "text" };
  }
  return { ok: false, reason: "unsupported", detail: ext || "no extension" };
}

/** Text passed in by the agent: pages separated by form feeds, as `pdftotext` writes them. */
export function splitPages(text: string): string[] {
  const pages = text.split("\f");
  if (pages.length > 1 && pages[pages.length - 1]!.trim() === "") pages.pop();
  return pages;
}

/** The text of an HTML page: no scripts, styles or tags, the common entities decoded. */
export function htmlText(html: string): string {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", ndash: "–", mdash: "—" };
  return html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return entities[e.toLowerCase()] ?? m;
    });
}
