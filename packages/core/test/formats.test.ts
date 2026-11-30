import { describe, expect, it } from "vitest";
import { buildIndex, memorySource, parseSchema } from "../src/index.ts";

const index = (schema: string, files: Record<string, string>) => buildIndex(memorySource(files), parseSchema(schema));

describe("table", () => {
  const schema = `
project: P
types:
  decision: { source: d.md, format: table, id: 'D\\d+', sections: { "Decisions taken": taken } }
  blocker: { source: d.md, format: table, id: 'B\\d+', sections: { "Needs you": open } }
citable_ids: '\\b([DB]\\d+)\\b'
`;
  const d = [
    "## Decisions taken",
    "",
    "| Date | Decision | Where |",
    "|---|---|---|",
    "| 2026-11-10 | D1: minimum yearly contract | see D7 |",
    "| 2026-11-11 | No free pilots, tied to D1 | — |",
    "",
    "## ⛔ Needs you (blockers)",
    "",
    "| # | What |",
    "|---|---|",
    "| B3 | Find an accountant |",
  ].join("\n");

  it("finds the ID at the start of any cell, not in the middle of the text", async () => {
    const ix = await index(schema, { "d.md": d });
    const decisions = ix.items.filter((o) => o.type === "decision");
    expect(decisions.map((o) => o.id)).toEqual(["D1", null]);
    expect(decisions[0]!.title).toBe("D1: minimum yearly contract");
  });

  it("recognises a section that starts with an emoji", async () => {
    const ix = await index(schema, { "d.md": d });
    expect(ix.items.find((o) => o.key === "blocker:B3")).toMatchObject({ status: "open", title: "Find an accountant" });
  });

  it("the row without ID cites the decision it names", async () => {
    const ix = await index(schema, { "d.md": d });
    const cites = ix.relations.filter((l) => l.kind === "cites" && l.to === "decision:D1");
    expect(cites.map((l) => l.from)).toEqual(["decision:d.md#6"]);
  });
});

describe("lines out of format and tables not found", () => {
  const schema = `
project: P
types:
  task: { source: todo.md, format: lines, pattern: '^- \\[(?<status>.)\\] \\*\\*(?<id>T\\d+) · (?<title>[^*]+)\\*\\*' }
  done: { source: todo.md, format: lines, pattern: '^- \\[(?<status>x)\\] (?<title>.+) — done on (?<date>.+)$' }
  decision: { source: d.md, format: table, id: 'D\\d+', sections: { "Decisions taken": taken } }
`;
  const todo = ["# To-do", "- [ ] **T1 · Good**", "- [ ] T2 · Missing the bold", "- [x] Old thing — done on 2026-01-01", "- [~] **T3 Missing the dot**"].join("\n");

  it("reports the lines that look like an item but match no pattern of the file", async () => {
    const ix = await index(schema, { "todo.md": todo, "d.md": "## Decisions taken\n\n| ID | Decision |\n|---|---|\n| D1 | Yes |\n" });
    const d = ix.diagnostics.filter((x) => x.code === "line-out-of-format");
    // Line 4 matches the second type of the same file: it is in format.
    expect(d).toMatchObject([{ path: "todo.md", line: 3, params: { type: "task", count: 2, lines: "3, 5" } }]);
    expect(ix.diagnostics.some((x) => x.code === "table-not-found")).toBe(false);
  });

  it("reports a table type whose files have no table under its headings, and not an empty one", async () => {
    const renamed = await index(schema, { "todo.md": "", "d.md": "## Decided\n\n| ID | Decision |\n|---|---|\n| D1 | Yes |\n" });
    expect(renamed.diagnostics.filter((x) => x.code === "table-not-found")).toMatchObject([{ path: "d.md", params: { type: "decision", headings: '"Decisions taken"' } }]);
    const empty = await index(schema, { "todo.md": "", "d.md": "## Decisions taken\n\n| ID | Decision |\n|---|---|\n" });
    expect(empty.diagnostics.some((x) => x.code === "table-not-found")).toBe(false);
  });
});
