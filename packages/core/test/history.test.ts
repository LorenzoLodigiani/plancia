import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildIndex, history, memorySource, parseSchema, pruner, type Index, type Item, type Relation } from "../src/index.ts";
import { localSource } from "../src/local-source.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

let ix: Index;
beforeAll(async () => {
  const schema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  ix = await buildIndex(localSource(DEMO, pruner(schema)), schema);
});

const versions = (key: string) => history(key, ix.items, ix.relations).map((v) => [v.item.key, v.date, v.current, v.brought]);

describe("supersession written on the older item", () => {
  it("superseded_by gives the same relation as supersedes, from the newer to the older", () => {
    expect(ix.relations.filter((l) => l.kind === "supersedes" && l.to === "source:S1")).toMatchObject([{ from: "source:S2", resolved: true }]);
    expect(ix.relations.filter((l) => l.kind === "field" && l.from === "source:S1")).toHaveLength(0);
  });

  it("works in tables too, and an unknown newer item stays a field to an unresolved ID", async () => {
    const schema = `
project: P
types:
  decision: { source: d.md, format: table, id: 'D\\d+' }
citable_ids: '\\b(D\\d+)\\b'
`;
    const d = ["| ID | Decision | Superseded by |", "|---|---|---|", "| D1 | Old | D2 |", "| D2 | New | |", "| D3 | Orphan | D9 |"].join("\n");
    const small = await buildIndex(memorySource({ "d.md": d }), parseSchema(schema));
    expect(small.relations.filter((l) => l.kind === "supersedes")).toMatchObject([{ from: "decision:D2", to: "decision:D1" }]);
    // The cell is not counted again as a citation.
    expect(small.relations.filter((l) => l.kind === "cites" && l.from === "decision:D1")).toHaveLength(0);
    expect(small.relations.filter((l) => l.from === "decision:D3" && l.to === "id:D9")).toMatchObject([{ kind: "field", resolved: false }]);
  });
});

describe("history", () => {
  it("is empty for an item nothing supersedes", () => {
    expect(history("decision:D1", ix.items, ix.relations)).toEqual([]);
  });

  it("lists a reopened decision oldest first, with what the new version brought", () => {
    expect(versions("decision:D5")).toEqual([
      ["decision:D5@work/decisions.md#9", "2026-10-15", false, []],
      ["decision:D5", null, true, ["source:S2"]],
    ]);
  });

  it("is the same from any version of the chain", () => {
    expect(versions("decision:D5@work/decisions.md#9")).toEqual(versions("decision:D5"));
    expect(versions("source:S1").map((v) => v[0])).toEqual(["source:S1", "source:S2"]);
  });

  it("follows the Supersedes column across files", () => {
    expect(versions("decision:D4").map((v) => [v[0], v[2]])).toEqual([
      ["decision:D4", false],
      ["decision:D2", true],
    ]);
  });

  it("orders a longer chain by supersession, not by date, and survives a cycle", () => {
    const at = (key: string, date: string): Item => ({ key, id: key, type: "decision", title: key, status: null, fields: { date }, path: "d.md", line: 1, endLine: 1, section: null, area: null }) as unknown as Item;
    const items = [at("A", "2026-03-01"), at("B", "2026-01-01"), at("C", "2026-02-01")];
    const sup = (from: string, to: string): Relation => ({ from, to, kind: "supersedes", path: "d.md", line: 1, resolved: true });
    // B supersedes A and C supersedes B, whatever their dates say.
    expect(history("A", items, [sup("B", "A"), sup("C", "B")]).map((v) => v.item.key)).toEqual(["A", "B", "C"]);
    expect(history("A", items, [sup("B", "A"), sup("A", "B")]).map((v) => v.item.key)).toHaveLength(2);
  });
});
