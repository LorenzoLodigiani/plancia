import { describe, expect, it } from "vitest";
import { buildIndex, findWikilinks, memorySource, parseMarkdown, parseSchema, wikilinksToMarkdown, wikiResolver } from "../src/index.ts";

describe("findWikilinks", () => {
  it("reads target, heading, alias and embeds", () => {
    const [a, b, c, d] = findWikilinks(["See [[Plan]] and [[work/Plan#Next steps|the next steps]].", "![[map.png]] [[#Status]]"]);
    expect(a).toMatchObject({ target: "Plan", heading: null, alias: null, embed: false, line: 1, index: 4, length: 8 });
    expect(b).toMatchObject({ target: "work/Plan", heading: "Next steps", alias: "the next steps" });
    expect(c).toMatchObject({ target: "map.png", embed: true, line: 2 });
    expect(d).toMatchObject({ target: "", heading: "Status" });
  });

  it("skips inline code and escapes, reads the escaped pipe of a table, drops block references", () => {
    expect(findWikilinks(["`[[Not a link]]` \\[[Neither]]"])).toEqual([]);
    expect(findWikilinks(["| [[Plan\\|the plan]] | x |"])[0]).toMatchObject({ target: "Plan", alias: "the plan" });
    expect(findWikilinks(["[[Plan#^abc123]]"])[0]).toMatchObject({ target: "Plan", heading: null });
    expect(findWikilinks(["[[]]"])).toEqual([]);
  });

  it("is read from the text and the front matter, never from code blocks", () => {
    const parsed = parseMarkdown('---\nrelated: "[[Plan]]"\n---\n\n# Note\n\n```\n[[In code]]\n```\n\nSee [[Other]].\n');
    expect(parsed.wikilinks.map((w) => [w.target, w.line])).toEqual([
      ["Plan", 2],
      ["Other", 11],
    ]);
  });
});

describe("wikiResolver", () => {
  const resolve = wikiResolver(["Plan.md", "work/Plan.md", "work/notes/Ideas.md", "notes/Ideas.md", "assets/map.png", "v1.2 launch.md", "work/Plan.pdf"]);

  it("finds a note by name, ignoring case and the extension", () => {
    expect(resolve("x.md", "ideas")).toBe("notes/Ideas.md");
    expect(resolve("x.md", "V1.2 Launch")).toBe("v1.2 launch.md");
    expect(resolve("x.md", "map.png")).toBe("assets/map.png");
    expect(resolve("x.md", "Plan.pdf")).toBe("work/Plan.pdf");
    expect(resolve("x.md", "Missing")).toBeNull();
  });

  it("prefers the linking file's folder, then the shortest path; a path narrows it", () => {
    expect(resolve("work/notes/today.md", "Ideas")).toBe("work/notes/Ideas.md");
    expect(resolve("other/today.md", "Plan")).toBe("Plan.md");
    expect(resolve("work/today.md", "Plan")).toBe("work/Plan.md");
    expect(resolve("x.md", "work/Plan")).toBe("work/Plan.md");
    expect(resolve("x.md", "/work/notes/Ideas")).toBe("work/notes/Ideas.md");
  });

  it("follows ./ and ../ from the file, never outside the repo", () => {
    expect(resolve("work/notes/today.md", "../Plan")).toBe("work/Plan.md");
    expect(resolve("work/today.md", "./notes/Ideas")).toBe("work/notes/Ideas.md");
    expect(resolve("today.md", "../Plan")).toBeNull();
  });
});

describe("wikilinksToMarkdown", () => {
  it("writes Markdown links from the root, with the heading as anchor and the alias as text", () => {
    const text = "See [[Plan#Next steps|the next steps]], [[Missing]] and ![[map.png]].\n\n`[[kept]]`";
    const out = wikilinksToMarkdown(text, parseMarkdown(text).wikilinks, "work/today.md", wikiResolver(["work/Plan.md", "map.png"]), (h) => h.toLowerCase().replace(/ /g, "-"));
    expect(out).toBe("See [the next steps](</work/Plan.md#next-steps>), [Missing](<Missing>) and ![map.png](</map.png>).\n\n`[[kept]]`");
  });
});

describe("wikilinks in the index", () => {
  it("link documents by name; one that leads nowhere is not a problem", async () => {
    const schema = parseSchema("project: P\n");
    const ix = await buildIndex(
      memorySource({
        "daily/2026-12-01.md": "# Today\n\nWorked on [[Launch plan]] and [[Someday]].\n",
        "projects/Launch plan.md": "# Launch plan\n\nBack to [[2026-12-01|today]].\n",
      }),
      schema,
    );
    const links = ix.relations.filter((l) => l.kind === "link").map((l) => [l.from, l.to, l.line]);
    expect(links).toEqual([
      ["doc:daily/2026-12-01.md", "doc:projects/Launch plan.md", 3],
      ["doc:projects/Launch plan.md", "doc:daily/2026-12-01.md", 3],
    ]);
    expect(ix.diagnostics.filter((d) => d.code === "broken-link")).toEqual([]);
  });
});
