import type { Item, Relation } from "@plancia/core";
import { describe, expect, it } from "vitest";
import type { DocumentSummary } from "@/lib/data";
import { buildGraph, counts, filterGraph, mostConnected, NO_AREA, type Filters } from "@/lib/graph";

const doc = (path: string, area: string | null): DocumentSummary => ({ key: `doc:${path}`, path, area, type: null, title: path, headings: [], tokens: 1, bytes: 1 });
const itm = (key: string, type: string, id: string, path: string, area: string | null): Item => ({
  key, type, id, title: id, status: null, fields: {}, path, line: 1, endLine: 1, area, section: null,
});
const rel = (from: string, to: string, kind: Relation["kind"], line = 1): Relation => ({ from, to, kind, path: "x.md", line, resolved: !to.startsWith("id:") });

const documents = [doc("a.md", "work"), doc("b.md", null)];
const items = [itm("task:T1", "task", "T1", "a.md", "work"), itm("decision:D1", "decision", "D1", "a.md", "work")];
const relations = [
  rel("doc:b.md", "decision:D1", "cites", 1),
  rel("doc:b.md", "decision:D1", "cites", 4),
  rel("task:T1", "decision:D1", "cites"),
  rel("doc:a.md", "task:T1", "contains"),
  rel("doc:a.md", "decision:D1", "contains"),
  rel("doc:b.md", "doc:a.md", "link"),
  rel("doc:b.md", "id:B9", "cites"),
  rel("task:T1", "task:T1", "cites"),
];

const all = (): Filters => ({
  types: new Set(["document", "task", "decision", "id"]),
  areas: null,
  relations: new Set(["cites", "link", "field", "supersedes"]),
  hideIsolated: false,
});

describe("buildGraph", () => {
  const g = buildGraph(documents, items, relations);

  it("gathers the occurrences of the same relation and skips loops", () => {
    const d1 = g.edges.find((e) => e.from === "doc:b.md" && e.to === "decision:D1")!;
    expect(d1.weight).toBe(2);
    expect(g.edges.some((e) => e.from === e.to)).toBe(false);
    expect(g.edges).toHaveLength(6);
  });

  it("adds a node for every unresolved ID", () => {
    expect(g.nodes.find((n) => n.key === "id:B9")).toMatchObject({ type: "id", title: "B9", area: null });
  });

  it("computes the degree without counting contains", () => {
    const degree = Object.fromEntries(g.nodes.map((n) => [n.key, n.degree]));
    expect(degree).toMatchObject({ "decision:D1": 2, "task:T1": 1, "doc:a.md": 1, "doc:b.md": 3, "id:B9": 1 });
  });
});

describe("filterGraph", () => {
  const g = buildGraph(documents, items, relations);

  it("keeps only edges between visible nodes and recomputes the degree", () => {
    const f = all();
    f.types.delete("document");
    const v = filterGraph(g, f);
    expect(v.nodes.map((n) => n.key).sort()).toEqual(["decision:D1", "id:B9", "task:T1"]);
    expect(v.edges).toEqual([expect.objectContaining({ from: "task:T1", to: "decision:D1" })]);
    expect(v.nodes.find((n) => n.key === "id:B9")!.degree).toBe(0);
  });

  it("hides isolated nodes when asked", () => {
    const f = { ...all(), hideIsolated: true };
    f.types.delete("document");
    expect(filterGraph(g, f).nodes.map((n) => n.key).sort()).toEqual(["decision:D1", "task:T1"]);
  });

  it("filters by area, keeping unresolved IDs, and nodes without area when chosen", () => {
    const onlyWork = filterGraph(g, { ...all(), areas: new Set(["work"]) });
    expect(onlyWork.nodes.map((n) => n.key).sort()).toEqual(["decision:D1", "doc:a.md", "id:B9", "task:T1"]);
    const none = filterGraph(g, { ...all(), areas: new Set([NO_AREA]) });
    expect(none.nodes.map((n) => n.key).sort()).toEqual(["doc:b.md", "id:B9"]);
  });

  it("shows contains only when turned on", () => {
    const f = all();
    expect(filterGraph(g, f).edges.some((e) => e.kind === "contains")).toBe(false);
    f.relations.add("contains");
    expect(filterGraph(g, f).edges.filter((e) => e.kind === "contains")).toHaveLength(2);
  });
});

it("counts and most connected nodes", () => {
  const g = buildGraph(documents, items, relations);
  expect(counts(g.nodes, (n) => n.type)).toEqual([
    ["document", 2],
    ["decision", 1],
    ["id", 1],
    ["task", 1],
  ]);
  expect([...mostConnected(g.nodes, 2)]).toEqual(["doc:b.md", "decision:D1"]);
});
