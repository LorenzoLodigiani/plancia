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
