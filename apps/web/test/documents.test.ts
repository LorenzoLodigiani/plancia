import { describe, expect, it } from "vitest";
import { compact, fieldValue, formatTokens, pathFromSegments, rewriteLink, tocEntries, withoutFrontMatter, withWikilinks } from "@/lib/documents";

describe("tokens", () => {
  it("formats compactly", () => {
    expect(formatTokens(820)).toBe("820 tokens");
    expect(formatTokens(4210)).toBe("4.2k tokens");
    expect(formatTokens(17400)).toBe("17k tokens");
    expect(compact(177442)).toBe("177k");
  });
});

describe("rewriteLink", () => {
  const indexed = new Set(["business/decisions.md", "docs/roadmap.md", "business/team/README.md"]);
  it("leads to indexed documents, with the anchor", () => {
    expect(rewriteLink("w1", "business/todo.md", "decisions.md#open-decisions", indexed)).toEqual({
      kind: "internal",
      href: "/w/w1/documents/business/decisions.md#open-decisions",
    });
    expect(rewriteLink("w1", "business/todo.md", "../docs/roadmap.md", indexed)).toMatchObject({ kind: "internal" });
    expect(rewriteLink("w1", "business/todo.md", "team/", indexed)).toEqual({ kind: "internal", href: "/w/w1/documents/business/team/README.md" });
  });
  it("tells anchors, external links and files that are not indexed apart", () => {
    expect(rewriteLink("w1", "a.md", "#sec", indexed)).toEqual({ kind: "anchor", href: "#sec" });
    expect(rewriteLink("w1", "a.md", "https://example.com", indexed)).toMatchObject({ kind: "external" });
    expect(rewriteLink("w1", "business/todo.md", "../reviewer/README.md", indexed)).toEqual({ kind: "not-indexed", target: "reviewer/README.md" });
  });
});

describe("table of contents", () => {
  it("computes the anchors like rehype-slug, duplicates included", () => {
    const entries = tocEntries([
      { level: 1, text: "Title" },
      { level: 2, text: "Open decisions" },
      { level: 3, text: "Notes" },
      { level: 2, text: "Notes" },
      { level: 4, text: "Detail" },
    ]);
    expect(entries.map((v) => v.slug)).toEqual(["open-decisions", "notes", "notes-1"]);
  });
});

describe("misc", () => {
  it("removes the YAML front matter", () => {
    expect(withoutFrontMatter("---\nname: X\n---\n\n# T\n")).toBe("\n# T\n");
    expect(withoutFrontMatter("# T\n")).toBe("# T\n");
  });
  it("decodes the segments", () => {
    expect(pathFromSegments(["business", "misc%20notes.md"])).toBe("business/misc notes.md");
  });
  it("writes field values", () => {
    expect(fieldValue(["a", "b"])).toBe("a, b");
    expect(fieldValue(null)).toBe("—");
  });
});

describe("wikilinks", () => {
  it("become links to the indexed documents they name, then follow rewriteLink", () => {
    const indexed = new Set(["projects/Launch plan.md", "daily/2026-12-01.md"]);
    const text = withWikilinks("Worked on [[Launch plan#Next steps|the plan]] and [[Someday]].", "daily/2026-12-01.md", indexed);
    expect(text).toBe("Worked on [the plan](</projects/Launch plan.md#next-steps>) and [Someday](<Someday>).");
    expect(rewriteLink("w1", "daily/2026-12-01.md", "/projects/Launch%20plan.md#next-steps", indexed)).toEqual({
      kind: "internal",
      href: "/w/w1/documents/projects/Launch%20plan.md#next-steps",
    });
    expect(rewriteLink("w1", "daily/2026-12-01.md", "Someday", indexed)).toMatchObject({ kind: "not-indexed" });
  });
});
