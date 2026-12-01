import { describe, expect, it } from "vitest";
import { buildIndex, memorySource, parseMarkdown, parseSchema, SchemaError } from "../src/index.ts";

describe("parseSchema", () => {
  it("applies the defaults", () => {
    const s = parseSchema("project: Test\n");
    expect(s.index).toEqual(["**/*.md"]);
    expect(s.types).toEqual({});
  });

  it("accepts a single glob as a string", () => {
    const s = parseSchema("project: P\ntypes:\n  note: { source: notes/*.md, format: file-per-record }\n");
    expect(s.types["note"]!.source).toEqual(["notes/*.md"]);
  });

  it("rejects unknown formats, wrong keys and invalid regexes, saying where", () => {
    const problems = (yaml: string) => {
      try {
        parseSchema(yaml);
      } catch (e) {
        return (e as SchemaError).problems.join("\n");
      }
      throw new Error("should have failed");
    };
    expect(problems("project: P\ntypes:\n  x: { source: a.md, format: sheet }\n")).toMatch(/types\.x\.format/);
    expect(problems("project: P\nsources: []\n")).toMatch(/sources/);
    expect(problems("project: P\ncitable_ids: '(['\n")).toMatch(/citable_ids/);
    expect(problems("project: P\ntypes:\n  t: { source: a.md, format: lines }\n")).toMatch(/needs a pattern/);
  });
});

describe("schemas written with Italian keys", () => {
  const italian = `
progetto: Vecchio
categoria: personale
indicizza: ["**/*.md"]
tipi:
  task:
    fonte: todo.md
    formato: righe
    modello: '^- \\[(?<stato>.)\\] \\*\\*(?<id>T\\d+) · (?<titolo>[^*]+)\\*\\*.*?owner: (?<owner>[^·]+?)(?: · entro: (?<entro>[^·]+?))?$'
    stati: { " ": da fare, "x": fatta }
  decisione:
    fonte: decisioni.md
    formato: tabella
    id: 'D\\d+'
    sezioni: { "Decisioni aperte": aperta }
  rischio: { fonte: rischi.md, formato: documento, ruolo: bloccante }
id_citabili: '\\b([TD]\\d+)\\b'
viste:
  - { nome: Lavoro, tipo: kanban, di: [task], colonne: stato }
  - { nome: Persone, tipo: registro, di: task }
`;

  it("are translated to the English keys", () => {
    const s = parseSchema(italian);
    expect(s).toMatchObject({ project: "Vecchio", category: "personale", citable_ids: "\\b([TD]\\d+)\\b" });
    expect(s.types.task).toMatchObject({ source: ["todo.md"], format: "lines", statuses: { " ": "da fare", x: "fatta" } });
    expect(s.types.decisione).toMatchObject({ format: "table", sections: { "Decisioni aperte": "aperta" } });
    expect(s.types.rischio).toMatchObject({ format: "document", role: "blocker" });
    expect(s.views).toEqual([
      { name: "Lavoro", type: "kanban", of: ["task"], columns: "stato" },
      { name: "Persone", type: "registry", of: ["task"], columns: "status" },
    ]);
  });

  it("still index as before: Italian field names, statuses and roles are understood", async () => {
    const ix = await buildIndex(
      memorySource({
        "todo.md": "- [ ] **T1 · Comprare il furgone** — owner: Marta · entro: 2026-12-01\n- [x] **T2 · Fatto** — owner: Luca\n",
        "decisioni.md": "## Decisioni aperte\n\n| ID | Domanda |\n|---|---|\n| D1 | Nord o Sud? Vedi T1 |\n",
        "rischi.md": "# Rischi\n",
      }),
      parseSchema(italian),
    );
    expect(ix.items.find((o) => o.key === "task:T1")).toMatchObject({ title: "Comprare il furgone", status: "da fare", fields: { entro: "2026-12-01" } });
    expect(ix.roles).toEqual({ task: "task", decisione: "decision", rischio: "blocker" });
    expect(ix.summary!.deadlines.map((d) => [d.key, d.due])).toEqual([["task:T1", "2026-12-01"]]);
    expect(ix.summary!.openDecisions).toBe(1);
    expect(ix.summary!.statuses[0]).toMatchObject({ type: "task", count: { total: 2, done: 1, todo: 1 } });
  });
});

describe("parseMarkdown", () => {
  it("separates the YAML front matter keeping line numbers", () => {
    const m = parseMarkdown("---\nname: X\n---\n\n# Title\n\nSee [a](a.md).\n");
    expect(m.frontMatter).toEqual({ name: "X" });
    expect(m.title).toBe("Title"); // only `title` in the front matter replaces the H1
    expect(m.links[0]!.line).toBe(7);
  });

  it("finds headings, links and tables with their section", () => {
    const m = parseMarkdown("# One\n\n## Two\n\n| A | B |\n|---|---|\n| 1 | [x](y.md) |\n");
    expect(m.headings.map((h) => [h.level, h.text, h.line])).toEqual([
      [1, "One", 1],
      [2, "Two", 3],
    ]);
    expect(m.tables[0]).toMatchObject({ section: "Two", columns: ["A", "B"], rows: [{ cells: ["1", "x"], line: 7 }] });
    expect(m.links).toEqual([{ url: "y.md", text: "x", line: 7 }]);
  });

  it("reports a broken YAML front matter without stopping", () => {
    const m = parseMarkdown("---\nname: [\n---\n# T\n");
    expect(m.yamlError).not.toBeNull();
    expect(m.title).toBe("T");
  });
});

describe("views", () => {
  it("reads views with their defaults and passes them to the index", () => {
    const s = parseSchema("project: P\nviews:\n  - { name: Pipeline, of: person, where: 'roles~investor', columns: stage }\n  - { name: Work, of: [task] }\n");
    expect(s.views).toEqual([
      { name: "Pipeline", type: "kanban", of: ["person"], where: "roles~investor", columns: "stage" },
      { name: "Work", type: "kanban", of: ["task"], columns: "status" },
    ]);
  });
});

describe("category and role", () => {
  it("accepts a free category and a role per type", () => {
    const s = parseSchema("project: P\ncategory: personal\ntypes:\n  thing:\n    source: a.md\n    format: document\n    role: task\n");
    expect(s.category).toBe("personal");
    expect(s.types.thing!.role).toBe("task");
  });

  it("rejects a role that does not exist", () => {
    expect(() => parseSchema("project: P\ntypes:\n  thing:\n    source: a.md\n    format: document\n    role: phase\n")).toThrow(/role/);
  });
});

describe("status_words", () => {
  it("accepts the four lists and rejects any other key", () => {
    const s = parseSchema("project: P\nstatus_words: { done: [shipped], in_progress: [review] }\n");
    expect(s.status_words).toEqual({ done: ["shipped"], in_progress: ["review"] });
    expect(() => parseSchema("project: P\nstatus_words: { finished: [shipped] }\n")).toThrow(SchemaError);
  });

  it("decides the kind of the items, before the built-in words", async () => {
    const schema = parseSchema(
      "project: P\nstatus_words: { done: [shipped], blocked: [waiting], open: [done] }\ntypes:\n  job: { source: jobs.md, format: lines, pattern: '^- (?<status>\\w+): (?<title>.+)' }\n",
    );
    const ix = await buildIndex(memorySource({ "jobs.md": "- shipped: A\n- waiting: B\n- review: C\n- done: D\n- Blocked: E\n" }), schema);
    // "done" is redefined as open by the project; "Blocked" is a built-in word, whatever the case.
    expect(ix.items.map((o) => o.kind)).toEqual(["done", "blocked", "todo", "open", "blocked"]);
  });
});

describe("archived items", () => {
  const schema = parseSchema(
    "project: P\ntypes:\n  step: { source: [roadmap/phase-*.md, roadmap/archive/done.md], format: lines, pattern: '^\\s*- (?<status>⬜|✅) (?:(?<id>\\d+\\.\\d+) )?(?<title>.+)', statuses: { '⬜': to do, '✅': done } }\n",
  );
  const files = {
    "roadmap/phase-1.md": "# Phase 1 · Engine — 🟡\n\n## Steps\n\n- ⬜ 1.2 Second step\n",
    "roadmap/phase-2.md": "# Phase 2 · Screens\n\n- ⬜ 2.1 First screen\n",
    "roadmap/archive/done.md": "# Done steps\n\n## Phase 1 · Engine — ⬜\n\n- ✅ 1.1 First step\n\n## Something else\n\n- ✅ 9.1 A step of no phase\n",
  };

  it("keep the phase they came from: the section of the archive is the title of the phase file", async () => {
    const ix = await buildIndex(memorySource(files), schema);
    const home = (id: string) => ix.items.find((o) => o.id === id)!.home;
    // The trailing status of the title does not count: it changes while the phase goes on.
    expect(home("1.1")).toBe("roadmap/phase-1.md");
    expect(home("1.2")).toBeUndefined();
    expect(home("9.1")).toBeUndefined();
  });

  it("stay where they are when two files have the same title", async () => {
    const ix = await buildIndex(memorySource({ ...files, "roadmap/phase-9.md": "# Phase 1 · Engine\n\n- ⬜ 9.2 Another\n" }), schema);
    expect(ix.items.find((o) => o.id === "1.1")!.home).toBeUndefined();
  });
});

describe("patterns that can hang the indexer", () => {
  it("refuses a repetition of a repetition unless a fixed character pins each round", async () => {
    const { nestedRepetition } = await import("../src/schema.ts");
    expect(nestedRepetition("^(?<title>(a+)+)$")).toBe("(a+)+");
    expect(nestedRepetition("(.*)*")).toBe("(.*)*");
    expect(nestedRepetition("(\\w+\\s?)+$")).toBe("(\\w+\\s?)+");
    expect(nestedRepetition("(?<id>\\d+(?:\\.\\d+)+)")).toBeNull();
    expect(nestedRepetition("[(a+)]+")).toBeNull();
    expect(nestedRepetition("(?: · due: (?<due>[^·]+?))?")).toBeNull();
    // A fixed character that the repeated parts cannot match pins each round; one they can match does not.
    expect(nestedRepetition("(a\\w*)+")).toBe("(a\\w*)+");
    expect(nestedRepetition("(a+){1,60}")).toBe("(a+){1,60}");
    expect(nestedRepetition("(?:\\s+#\\w+)*")).toBeNull();
    expect(nestedRepetition("(?:\\s*\\[[^\\]]+\\])*")).toBeNull();
    const yaml = `project: P\ntypes:\n  t:\n    source: t.md\n    format: lines\n    pattern: '^- (?<status>x) (?<title>(a+)+)$'\n`;
    expect(() => parseSchema(yaml)).toThrow(/repeats a repetition/);
  });
});
