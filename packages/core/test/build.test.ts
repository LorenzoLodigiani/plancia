import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildIndex, memorySource, parseSchema, pruner, resolveLink, type Index } from "../src/index.ts";
import { localSource } from "../src/local-source.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

let ix: Index;
beforeAll(async () => {
  const schema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  ix = await buildIndex(localSource(DEMO, pruner(schema)), schema);
});

const item = (key: string) => ix.items.find((o) => o.key === key);
const relations = (kind: string, from?: string) => ix.relations.filter((l) => l.kind === kind && (!from || l.from === from));
const diagnostics = (code: string) => ix.diagnostics.filter((d) => d.code === code);

describe("documents", () => {
  it("indexes the declared Markdown files and skips the excluded ones", () => {
    const paths = ix.documents.map((d) => d.path);
    expect(paths).toContain("work/todo.md");
    expect(paths).not.toContain("archive/plan-2025.md");
  });

  it("gives area and document type", () => {
    const log = ix.documents.find((d) => d.path === "log/2026-11-10.md")!;
    expect(log.type).toBe("log");
    expect(ix.documents.find((d) => d.path === "work/todo.md")!.area).toBe("work");
  });
});

describe("lines format", () => {
  it("reads status, title and fields from the pattern", () => {
    expect(item("task:T1")).toMatchObject({
      status: "in progress",
      title: "Buy the van",
      fields: { owner: "Marta", due: "2026-12-01" },
      line: 7,
      endLine: 9, // the sub-items belong to the task
    });
    expect(item("task:T2")!.status).toBe("to do"); // "[ ]": the space is a status
  });

  it("gives a positional key to lines without ID and reports it", () => {
    expect(item("product-step:product/phase-1.md#9")!.title).toBe("Price page, after D1");
    expect(diagnostics("item-without-id")[0]!.message).toBe("product-step: 7 items out of 11 without ID");
  });

  it("gives every line its section: the nearest heading or bold paragraph", () => {
    expect(item("product-step:1.1")!.section).toBe("Steps");
    expect(item("product-step:2.1")!.section).toBe("Van");
    expect(item("product-step:product/phase-2.md#14")).toMatchObject({ title: "Neighbourhood calendar, after T1", section: "Routes" });
    expect(item("decision:D2")!.section).toBe("Decisions taken");
  });

  it("carries the labels of the types and the views of the schema", () => {
    expect(ix.labels["product-step"]).toEqual({ singular: "Product step", plural: "Product step" });
    expect(ix.labels["decision"]).toBeUndefined();
    expect(ix.views.find((v) => v.type === "roadmap")).toMatchObject({ name: "Product roadmap", of: ["product-step"] });
  });

  it("nests indented lines under the line that contains them", () => {
    const children = relations("contains", "product-step:1.2").map((l) => l.to);
    expect(children).toEqual(["product-step:product/phase-1.md#7", "product-step:product/phase-1.md#8"]);
  });
});

describe("table format", () => {
  it("reads only the declared sections, with the section's status", () => {
    const decisions = ix.items.filter((o) => o.type === "decision" && o.path === "work/decisions.md");
    expect(decisions.map((d) => [d.id, d.status])).toEqual([
      ["D1", "taken"],
      ["D2", "taken"],
      ["D5", "taken"],
      ["D3", "open"],
      ["D5", "open"],
    ]);
    expect(item("decision:D2")!.title).toBe("Van for home pick-up, by December");
  });

  it("turns the Supersedes column into a relation, without also counting it as a citation", () => {
    expect(relations("supersedes", "decision:D2")).toMatchObject([{ to: "decision:D4", resolved: true }]);
    expect(relations("cites", "decision:D2").filter((l) => l.to === "decision:D4")).toHaveLength(0);
  });
});

describe("ID repeated in the same file", () => {
  it("the reopened row is the current one and supersedes the taken one", () => {
    expect(item("decision:D5")).toMatchObject({ status: "open", line: 16 });
    expect(item("decision:D5@work/decisions.md#9")).toMatchObject({ id: "D5", status: "taken" });
    expect(relations("supersedes", "decision:D5").map((l) => l.to)).toEqual(["decision:D5@work/decisions.md#9"]);
  });

  it("citations of the ID go to the current row, without ambiguity", () => {
    expect(relations("cites", "doc:log/2026-11-10.md").find((l) => l.to.startsWith("decision:D5"))).toMatchObject({
      to: "decision:D5",
      resolved: true,
    });
    expect(diagnostics("superseded-id").map((d) => d.message)).toEqual(["D5: line 16 is current, superseded lines 9"]);
    expect(diagnostics("ambiguous-id").map((d) => d.message.split(" ")[0])).toEqual(["D1"]);
  });
});

describe("file-per-record format", () => {
  it("reads the fields from the YAML front matter and uses the file as key", () => {
    expect(item("person:people/tyre-co.md")).toMatchObject({
      title: "Tyre Co",
      fields: { roles: ["supplier"], stage: "first contact" },
    });
  });

  it("creates field relations to the items it points to", () => {
    expect(relations("field", "person:people/marta-rossi.md").map((l) => l.to)).toEqual(["task:T1", "task:T3"]);
  });
});

describe("citations", () => {
  it("attributes the citation to the item that contains the line", () => {
    expect(relations("cites", "task:T3").map((l) => l.to).sort()).toEqual(["decision:D3", "task:T1"]);
    expect(relations("cites", "doc:work/todo.md").map((l) => l.to)).toEqual(["task:T4"]);
  });

  it("does not cite inside code blocks, nor the item itself", () => {
    expect(ix.relations.some((l) => l.to.endsWith("T9"))).toBe(false);
    expect(ix.relations.some((l) => l.kind === "cites" && l.from === l.to)).toBe(false);
  });

  it("does not resolve an ID that belongs to more than one item, and reports it", () => {
    expect(relations("cites").find((l) => l.to === "id:D1")).toMatchObject({ resolved: false });
    expect(diagnostics("ambiguous-id")).toHaveLength(1);
    expect(diagnostics("duplicate-id")).toHaveLength(1);
  });
});

describe("links", () => {
  it("links files and reports only the links that are really broken", () => {
    // The last two come from the rollup at the end of the panel.
    expect(relations("link", "doc:README.md").map((l) => l.to)).toEqual(["doc:work/todo.md", "doc:work/decisions.md", "doc:product/phase-1.md", "doc:product/phase-2.md"]);
    expect(diagnostics("broken-link").map((d) => d.message)).toEqual(["work/price-list.md does not exist"]);
  });

  it("links wikilinks by name, and a note not written yet is not broken", () => {
    expect(relations("link", "person:people/marta-rossi.md").map((l) => l.to)).toEqual(["doc:work/todo.md", "doc:people/tyre-co.md"]);
  });

  it("resolves relative and absolute paths, ignores external links and anchors", () => {
    expect(resolveLink("a/b.md", "../c.md#sec")).toBe("c.md");
    expect(resolveLink("a/b.md", "/docs/x%20y.md")).toBe("docs/x y.md");
    expect(resolveLink("a/b.md", "https://example.com")).toBeNull();
    expect(resolveLink("a/b.md", "#anchor")).toBeNull();
    expect(resolveLink("b.md", "../outside.md")).toBeNull();
  });
});

describe("registries", () => {
  it("gives the ID from the title, but not to two rows with the same title in the same file", () => {
    expect(item("contact:paolo-neri")).toMatchObject({ id: "paolo-neri", title: "Paolo Neri", fields: { category: "customer" } });
    const toFind = ix.items.filter((o) => o.type === "contact" && o.title === "To find");
    expect(toFind.map((o) => [o.id, o.key])).toEqual([
      [null, "contact:contacts/people.md#8"],
      [null, "contact:contacts/people.md#9"],
    ]);
  });

  it("reads only the declared tables and the status from the given column", () => {
    expect(ix.items.filter((o) => o.type === "customer").map((o) => [o.key, o.status])).toEqual([
      ["customer:central-cafe", "quote"],
      ["customer:verdi-middle-school", "contact"],
    ]);
  });

  it("merges the rows of the same item across files: the first source wins, each row keeps its fields", () => {
    const g = item("contact:giulia-bianchi-fast-pedals")!;
    expect(g).toMatchObject({ path: "contacts/people.md", status: "contact", fields: { category: "partner", next_step: "Introduced by Paolo Neri" } });
    expect(g.fields["type"]).toBeUndefined();
    expect(g.elsewhere).toEqual([expect.objectContaining({ path: "contacts/sponsors.md", line: 5, fields: expect.objectContaining({ type: "sponsor" }) })]);
    expect(ix.items.filter((o) => o.title.startsWith("Giulia"))).toHaveLength(1);
    expect(diagnostics("registry-merged")).toHaveLength(1);
    expect(relations("contains").some((l) => l.from === "doc:contacts/sponsors.md" && l.to === g.key)).toBe(true);
    // Citations in the row of the other file start from the merged item.
    expect(relations("cites", g.key).map((l) => l.to)).toContain("task:T3");
  });

  it("recognises names in the text, also without the parenthesis, and links registries together", () => {
    const from = (to: string) => relations("cites").filter((l) => l.to === to).map((l) => l.from);
    expect(from("contact:paolo-neri")).toEqual(expect.arrayContaining(["customer:central-cafe", "contact:giulia-bianchi-fast-pedals", "doc:log/2026-11-10.md"]));
    expect(from("customer:central-cafe")).toEqual(expect.arrayContaining(["contact:paolo-neri", "doc:log/2026-11-10.md"]));
    // The "Notes from visits" table is not a registry, but the name cited there leads to the customer.
    expect(relations("cites").some((l) => l.to === "customer:central-cafe" && l.line === 23)).toBe(true);
    expect(relations("cites").every((l) => l.from !== l.to)).toBe(true);
  });

  it("carries registry views with fields and filters", () => {
    expect(ix.views.filter((v) => v.type === "registry")).toEqual([
      expect.objectContaining({ name: "Contacts", of: ["contact"], filters: ["category", "stage"] }),
      expect.objectContaining({ name: "Customers", of: ["customer"], fields: ["sector", "contact_person", "via", "next_step"] }),
      expect.objectContaining({ name: "Sources", of: ["source"], fields: ["type", "author", "date", "authority"] }),
    ]);
  });
});

describe("status kinds", () => {
  it("gives every item with a status its kind, from the built-in words", () => {
    expect(item("task:T1")!.kind).toBe("inProgress");
    expect(ix.items.filter((o) => o.type === "task" && o.status === "done").every((o) => o.kind === "done")).toBe(true);
  });

  it("uses the project's own words from status_words", () => {
    expect(item("customer:central-cafe")).toMatchObject({ status: "quote", kind: "inProgress" });
    // "contact" is in no list: it stays "to do".
    expect(item("customer:verdi-middle-school")!.kind).toBe("todo");
  });

  it("leaves items without a status without a kind", () => {
    expect(ix.items.filter((o) => o.status === null).every((o) => o.kind === undefined)).toBe(true);
  });
});

describe("empty sources", () => {
  it("a folder with no files yet is a note, a named file that is missing is a problem", async () => {
    const schema = parseSchema(`
project: P
types:
  task: { source: work/todo.md, format: lines, pattern: '^- (?<title>.+)$' }
  source: { source: "sources/S*.md", format: file-per-record }
  step: { source: plan/phase-*.md, archive: plan/done.md, format: lines, pattern: '^- (?<title>.+)$' }
`);
    const ix = await buildIndex(memorySource({ "README.md": "# P\n" }), schema);
    expect(ix.diagnostics.filter((d) => d.code === "empty-source").map((d) => [d.params?.type, d.level])).toEqual([
      ["task", "warning"],
      ["source", "info"],
      ["step", "info"],
    ]);
  });
});

describe("unresolved citations", () => {
  it("reports an ID cited in the text that matches no item, once per ID", () => {
    const list = diagnostics("unresolved-citation");
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ level: "info", path: "log/2026-11-10.md" });
    expect(list[0]!.message).toContain("T15");
  });

  it("is a problem where the text still relies on the ID; history, struck-through IDs and inline code are notes", async () => {
    const schema = parseSchema(`
project: P
log: log/YYYY-MM-DD.md
types:
  step: { source: plan.md, archive: done.md, format: lines, pattern: '^- (?<status>⬜|✅) (?<id>\\d+\\.\\d+) (?<title>.+)$' }
citable_ids: '\\b(B\\d+)\\b'
`);
    const level = async (files: Record<string, string>) =>
      (await buildIndex(memorySource({ "plan.md": "# Plan\n\n- ⬜ 1.1 Oven\n", ...files }, ), schema)).diagnostics
        .filter((d) => d.code === "unresolved-citation")
        .map((d) => [d.params?.id, d.level, d.path]);
    expect(await level({ "notes.md": "# Notes\n\nWaiting on B3 for the oven.\n" })).toEqual([["B3", "warning", "notes.md"]]);
    expect(await level({
      "log/2026-11-27.md": "# Log\n\nB3 solved.\n",
      "done.md": "# Done\n\n## Plan\n\n- ✅ 1.2 Lease (B3)\n",
      "notes.md": "# Notes\n\n~~B3~~ is gone; `plancia show B3` was the old way.\n",
    })).toEqual([["B3", "info", "done.md"]]);
    const problem = (await buildIndex(memorySource({ "plan.md": "# Plan\n", "notes.md": "B3 and the log.\n", "log/2026-11-27.md": "B3\n" }), schema)).diagnostics.find((d) => d.code === "unresolved-citation")!;
    expect(problem).toMatchObject({ level: "warning", path: "notes.md", line: 1 });
    expect(problem.message).toContain("strike it through (~~B3~~)");
  });

  it("does not repeat the ambiguous IDs, which have their own diagnostic", () => {
    expect(diagnostics("unresolved-citation").some((d) => d.message.startsWith("D1 "))).toBe(false);
  });
});

describe("IDs outside the types", () => {
  const schema = parseSchema(`
project: Test
types:
  decision: { source: decisions.md, format: table, id: 'D\\d+' }
log: log/YYYY-MM-DD.md
citable_ids: '\\b(D\\d+)\\b'
`);
  const DECISIONS = "# Decisions\n\n| ID | Decision |\n|---|---|\n| D1 | Rent the van |\n| D2 | Open on Saturday |\n";
  const found = async (files: Record<string, string>) =>
    (await buildIndex(memorySource({ "decisions.md": DECISIONS, ...files }), schema)).diagnostics.filter((d) => d.code === "ids-outside-types");

  it("reports a table no type reads that keeps its own IDs, and the ones that clash with an item", async () => {
    const [d, ...rest] = await found({ "problems.md": "# Known problems\n\n| ID | Problem |\n|---|---|\n| D2 | The oven is slow |\n| D3 | The door sticks |\n" });
    expect(rest).toEqual([]);
    expect(d).toMatchObject({ level: "warning", path: "problems.md", line: 3, params: { count: 2, unknown: "D3", clashes: "D2 → decision", nclashes: 1 } });
    expect(d!.message).toContain("give its IDs a prefix of their own");
  });

  it("is only a note when no ID clashes", async () => {
    const [d] = await found({ "problems.md": "# Known problems\n\n| ID | Problem |\n|---|---|\n| D7 | The oven is slow |\n" });
    expect(d).toMatchObject({ level: "info", params: { unknown: "D7", nclashes: 0 } });
  });

  it("leaves alone a summary of known items, history, examples and the types' own files", async () => {
    expect(await found({
      "README.md": "# Summary\n\n| ID | Decision |\n|---|---|\n| D1 | Rent the van |\n| D2 | Open on Saturday |\n",
      "log/2026-11-27.md": "# Log\n\n| ID | What |\n|---|---|\n| D9 | dropped |\n",
      "guide.md": "# Guide\n\n| ID | What |\n|---|---|\n| `D9` | an example |\n| ~~D8~~ | gone |\n",
    })).toEqual([]);
  });
});

describe("format", () => {
  it("stamps the index with the format version", () => {
    expect(ix.format).toBe(1);
  });
});

describe("the same ID taken twice", () => {
  const schema = parseSchema(`
project: P
types:
  decision: { source: decisions.md, format: table, id: 'D\\d+' }
`);
  const found = async (rows: string) =>
    (await buildIndex(memorySource({ "decisions.md": `# Decisions\n\n| ID | Date | Decision |\n|---|---|---|\n${rows}` }), schema)).diagnostics.filter((d) => d.code === "same-id-same-date");

  it("is a problem when two rows share ID and date but not the title: two branches took the next free ID", async () => {
    const list = await found("| D1 | 2026-12-01 | Open on Sundays |\n| D2 | 2026-12-02 | Hire a mechanic |\n| D2 | 2026-12-02 | Sell used bikes |\n");
    expect(list.map((d) => [d.level, d.line, d.message])).toEqual([
      ["warning", 7, "D2 has another row dated 2026-12-02 (line 6) with another title: two items took the same ID. Give this one the next free ID; a change made the same day goes in the row itself"],
    ]);
  });

  it("is not a problem when the date differs (a new version) or the row is the same", async () => {
    expect(await found("| D2 | 2026-12-01 | Hire a mechanic |\n| D2 | 2026-12-02 | Hire two mechanics |\n")).toEqual([]);
    expect(await found("| D2 | 2026-12-02 | Hire a mechanic |\n| D2 | 2026-12-02 | Hire a mechanic |\n")).toEqual([]);
  });
});

describe("one file never stops the index (1.26)", () => {
  const SCHEMA = `project: T
types:
  task:
    source: todo.md
    format: lines
    pattern: '^- (?<status>\\w+) (?<id>T\\d+) (?<title>.+)$'
    statuses: { open: to do, done: done }
  person:
    source: "people/*.md"
    format: file-per-record
`;

  it("reads a status named like a property of every object as a word", async () => {
    const ix = await buildIndex(memorySource({ "todo.md": "- constructor T1 Odd status\n- toString T2 Another\n- done T3 Fine\n" }), parseSchema(SCHEMA));
    expect(ix.items.map((i) => [i.id, i.status])).toEqual([["T1", "constructor"], ["T2", "toString"], ["T3", "done"]]);
  });

  it("takes an ID and a status as written, and none when the front matter holds a map", async () => {
    const ix = await buildIndex(
      memorySource({
        "people/a.md": "---\nid: 1.10\nname: Ana\n---\n",
        "people/b.md": "﻿---\nid: P2\nname: Bea\nstatus: active\n---\n",
        "people/c.md": "---\nid: { x: 1 }\nstatus: [a, b]\nname: Cy\n---\n",
      }),
      parseSchema(SCHEMA),
    );
    expect(ix.items.map((i) => [i.title, i.id, i.status])).toEqual([["Ana", "1.10", null], ["Bea", "P2", "active"], ["Cy", null, null]]);
  });

  it("indexes a file it cannot parse as a document, with a problem, and goes on", async () => {
    const deep = `${">".repeat(20000)} deep\n`;
    const ix = await buildIndex(memorySource({ "todo.md": "- done T3 Fine\n", "notes.md": deep }), parseSchema(SCHEMA));
    expect(ix.items.map((i) => i.id)).toEqual(["T3"]);
    expect(ix.documents.map((d) => d.path).sort()).toEqual(["notes.md", "todo.md"]);
    expect(ix.diagnostics.filter((d) => d.code === "file-not-read")).toMatchObject([{ path: "notes.md", level: "warning" }]);
  });

  it("goes on when the file it cannot parse has a Status section to measure, and drops NUL bytes (1.28)", async () => {
    const schema = parseSchema(SCHEMA.replace("  person:", () => "  step:\n    source: \"phase-*.md\"\n    format: lines\n    pattern: '^- (?<status>\\w+) (?<id>\\d+\\.\\d+) (?<title>.+)$'\n    status_section: Status\n    status_max_kb: 1\n  person:"));
    const ix = await buildIndex(memorySource({ "phase-1.md": `# P\n\n- done 1.1 X\n${">".repeat(20000)}\n`, "todo.md": "- done T3 Fine\u0000\n" }), schema);
    expect(ix.diagnostics.filter((d) => d.code === "file-not-read").map((d) => d.path)).toEqual(["phase-1.md"]);
    expect(ix.documents.find((d) => d.path === "todo.md")!.content).toBe("- done T3 Fine\n");
  });
});

describe("rollups on the demo", () => {
  it("the panel's rollup says what the product steps say", () => {
    expect(diagnostics("rollup-stale")).toEqual([]);
    expect(diagnostics("rollup-unknown-type")).toEqual([]);
  });
});
