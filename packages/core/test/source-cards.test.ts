import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  buildIndex,
  cardOriginals,
  cardPath,
  cardSkeleton,
  checkQuotes,
  duplicatesOf,
  indexTable,
  memorySource,
  nextSourceId,
  parseSchema,
  pruner,
  quotesIn,
  readByType,
  sourceType,
  type Index,
  type Schema,
} from "../src/index.ts";
import { localSource } from "../src/local-source.ts";
import { fileSha256, hasPdftotext, htmlText, originalText, splitPages } from "../src/originals.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

let schema: Schema;
let ix: Index;
beforeAll(async () => {
  schema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  ix = await buildIndex(localSource(DEMO, pruner(schema)), schema);
});

describe("the sources type", () => {
  it("is the type called source, with folder and prefix from its glob, and the next ID after the highest", () => {
    const st = sourceType(schema, ix)!;
    expect(st).toMatchObject({ name: "source", folder: "sources", prefix: "S" });
    expect(nextSourceId(ix, st)).toBe("S3");
  });

  it("is found by the checksums of its cards when it has another name, and the prefix from the IDs", async () => {
    const s = parseSchema("project: P\ntypes:\n  fonte_esterna: { source: 'fonti/*.md', format: file-per-record }\n  person: { source: 'people/*.md', format: file-per-record }\n");
    const files = {
      "fonti/a.md": "---\nid: FT1\ntitle: A\nsha256: aaaaaaaaaaaa\n---\n",
      "fonti/b.md": "---\nid: FT7\ntitle: B\n---\n",
      "people/x.md": "---\nid: P1\ntitle: X\n---\n",
    };
    const index = await buildIndex(memorySource(files), s);
    const st = sourceType(s, index)!;
    expect(st).toMatchObject({ name: "fonte_esterna", folder: "fonti", prefix: "FT" });
    expect(nextSourceId(index, st)).toBe("FT8");
    expect(sourceType(s, index, "person")?.name).toBe("person");
    expect(sourceType(s, index, "nope")).toBeNull();
  });

  it("finds a duplicate by the first 12 characters of the checksum", () => {
    const st = sourceType(schema, ix)!;
    expect(duplicatesOf(ix, st, "CBDB5AEDD18CF9626D4F165DF5E3A9F93E2597B5875D8CC8F2B97DBCAABB0403").map((c) => c.id)).toEqual(["S2"]);
    expect(duplicatesOf(ix, st, "0".repeat(64))).toEqual([]);
  });

  it("reads the originals relative to the card, never out of the repo", () => {
    const s2 = ix.items.find((i) => i.id === "S2")!;
    expect(cardOriginals(s2)).toEqual({ files: ["work/market/regional-cycling-survey-2026.txt"], outside: false, escaping: [] });
    const card = (file: unknown) => ({ ...s2, fields: { file } });
    expect(cardOriginals(card("outside the repo"))).toMatchObject({ files: [], outside: true });
    expect(cardOriginals(card(["../../../.ssh/id_rsa", "/data/x.csv"]))).toEqual({ files: ["data/x.csv"], outside: false, escaping: ["../../.ssh/id_rsa"] });
  });
});

describe("quotes", () => {
  it("are the texts between quotation marks of the body, not of the front matter or of code", () => {
    const card = [
      "---",
      'title: "Not a quote"',
      "---",
      "# S1",
      '- “Curly quotes”, «guillemets» and "straight ones" (p. 2).',
      "- `\"in code\"` is skipped, and so is:",
      "```",
      '"a fenced block"',
      "```",
      "- “A quote that goes",
      "on the next line” (p. 3).",
      '- Two "short" and "longer ones" on one line; "a" alone is too short.',
    ].join("\n");
    expect(quotesIn(card)).toEqual([
      { text: "Curly quotes", line: 5 },
      { text: "guillemets", line: 5 },
      { text: "straight ones", line: 5 },
      { text: "A quote that goes on the next line", line: 10 },
      { text: "short", line: 12 },
      { text: "longer ones", line: 12 },
    ]);
  });

  it("are found word for word whatever the typography, with the page, a cut word and omissions", () => {
    const pages = ["Cover", "The ﬁrst ﬁnding: riders don’t\ncommute — mostly.", "Most bikes come in after the weekend’s long-\ner rides in the hills."];
    const q = (text: string) => ({ text, line: 1 });
    const r = checkQuotes([q("riders don't commute - mostly"), q("after the weekend's longer rides"), q("The first finding: […] mostly"), q("the first finding"), q("riders do commute"), q("Cover The")], pages);
    expect(r.map((x) => [x.result, x.page])).toEqual([
      ["found", 2],
      ["found", 3],
      ["found", 2],
      ["case", 2],
      ["missing", undefined],
      ["found", 1],
    ]);
    expect(r[4]!.upTo).toBe("riders do");
    expect(checkQuotes([q("one page")], ["just one page"])[0]).toEqual({ text: "one page", line: 1, result: "found" });
  });

  it("of the demo card are all in its original", () => {
    const s2 = ix.items.find((i) => i.id === "S2")!;
    const text = readFileSync(path.join(DEMO, cardOriginals(s2).files[0]!), "utf8");
    const card = readFileSync(path.join(DEMO, s2.path), "utf8");
    expect(checkQuotes(quotesIn(card), splitPages(text)).map((c) => [c.result, c.page])).toEqual([
      ["found", 2],
      ["found", 4],
    ]);
  });
});

describe("a new card", () => {
  it("has a file the type reads, the known fields filled and the others of the newest card empty", () => {
    const st = sourceType(schema, ix)!;
    const file = cardPath(st, "S3", "Città in bici: il rapporto 2026, edizione speciale per i comuni");
    expect(file).toBe("sources/S3-citta-in-bici-il-rapporto-2026.md");
    expect(readByType(st, file)).toBe(true);
    expect(readByType(st, "sources/README.md")).toBe(false);
    const s2 = ix.items.find((i) => i.id === "S2")!;
    const text = cardSkeleton(
      { id: "S3", title: "Città in bici", files: ["work/market/citta.pdf"], sha256: ["0123456789abcdef"], pages: 40, added: "2026-12-01" },
      file,
      { fields: s2.fields, text: readFileSync(path.join(DEMO, s2.path), "utf8") },
    );
    expect(text).toMatch(/^added: "2026-12-01"$/m);
    const front = parse(text.split("---")[1]!);
    expect(front).toMatchObject({ id: "S3", title: "Città in bici", type: null, author: null, file: "../work/market/citta.pdf", sha256: "0123456789ab", pages: 40, status: "to read" });
    expect(text).toContain("# S3 · Città in bici\n\n## In short\n\n\n## Facts\n");
    const outside = cardSkeleton({ id: "S3", title: "Offer", files: [], sha256: ["a", "b"], added: "2026-12-01", outsideText: "outside the repo" }, file, null);
    expect(parse(outside.split("---")[1]!)).toMatchObject({ file: "outside the repo", sha256: ["a", "b"], url: null });
  });
});

describe("the index of the folder", () => {
  it("rewrites the rows of the ID table from the cards, the title in the first column with no field", () => {
    const readme = "# Sources\n\n| ID | Source | Type | Date | Authority | Status |\n|---|---|---|---|---|---|\n| old | row |\n\nAfter.\n";
    const items = ix.items.filter((i) => i.type === "source");
    expect(indexTable(readme, "sources/README.md", items)).toBe(
      [
        "# Sources",
        "",
        "| ID | Source | Type | Date | Authority | Status |",
        "|---|---|---|---|---|---|",
        "| [S1](S1-bike-shop-market-2025.md) | Bike shop market report 2025 | report | 2025-11 | B | superseded |",
        "| [S2](S2-regional-cycling-survey-2026.md) | Regional cycling survey 2026 | report | 2026-09 | A | read |",
        "",
        "After.",
        "",
      ].join("\n"),
    );
    expect(indexTable("# No table\n", "sources/README.md", items)).toBeNull();
  });
});

describe("originals on disk", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "plancia-originals-"));

  it("gives the checksum, the text of text and HTML files, and says what it cannot read", () => {
    const txt = path.join(dir, "a.txt");
    writeFileSync(txt, "one\fthree\f");
    writeFileSync(path.join(dir, "abc.txt"), "abc");
    expect(fileSha256(path.join(dir, "abc.txt"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(originalText(txt)).toEqual({ ok: true, pages: ["one", "three"], via: "text" });
    const html = path.join(dir, "a.html");
    writeFileSync(html, "<html><script>x()</script><p>The weekend&rsquo;s &amp; <b>rides</b></p></html>");
    const read = originalText(html);
    expect(read.ok && read.pages[0]!.replace(/\s+/g, " ").trim()).toBe("The weekend’s & rides");
    expect(htmlText("&#x2019;&#8217;")).toBe("’’");
    expect(originalText(path.join(dir, "a.docx"))).toMatchObject({ ok: false, reason: "unsupported" });
    expect(originalText(path.join(dir, "missing.txt"))).toMatchObject({ ok: false, reason: "unreadable" });
  });

  it.skipIf(!hasPdftotext())("reads a PDF by page with pdftotext", () => {
    const pdf = path.join(dir, "two.pdf");
    writeFileSync(pdf, minimalPdf(["First page", "Second page"]));
    const read = originalText(pdf);
    expect(read.ok && read.pages.map((p) => p.trim())).toEqual(["First page", "Second page"]);
    const second = originalText(pdf, { first: 2, last: 2 });
    expect(second.ok && second.pages.map((p) => p.trim())).toEqual(["Second page"]);
  });
});

/** A PDF of one line of text per page, built by hand with a correct cross-reference table. */
function minimalPdf(pages: string[]): string {
  const objects: string[] = [];
  const n = pages.length;
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(`<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${n} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  pages.forEach((text, i) => {
    const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}
