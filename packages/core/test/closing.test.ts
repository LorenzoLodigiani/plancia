import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { addClosing, buildIndex, closingPath, memorySource, newlyDone, parseClosings, parseSchema, planClosings, pruner, readClosings } from "../src/index.ts";
import { localSource } from "../src/local-source.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

const schema = parseSchema(`
project: P
types:
  step:
    source: "plan/phase-*.md"
    format: lines
    pattern: '^- (?<status>⬜|🟡|✅) (?<id>\\d+\\.\\d+) (?<title>.+)'
    statuses: { "⬜": to do, "🟡": in progress, "✅": done }
    archive: plan/done.md
  task:
    source: todo.md
    format: lines
    pattern: '^- (?<title>.+?) \\[(?<status>[a-z ]+)\\] (?<id>T\\d+)$'
  decision: { source: decisions.md, format: table, id: 'D\\d+' }
`);

const repo = (more: Record<string, string> = {}) =>
  memorySource({
    "plan/phase-1.md": "# Phase 1 · Oven\n\n## Steps\n\n- ✅ 1.1 Buy flour\n- ⬜ 1.2 Light the oven\n- 🟡 1.3 Bake\n- ⬜ 1.4 Sell\n",
    "todo.md": "# To do\n\n- Call the miller [open] T1\n",
    "decisions.md": "# Decisions\n\n| ID | Date | Decision | Status |\n|---|---|---|---|\n| D1 | 2026-12-01 | Wood oven | open |\n",
    ...more,
  });

describe("closing files", () => {
  it("are one per branch, one line per item, and the same ID again replaces its note", () => {
    expect(closingPath("agent/Fix oven")).toBe(".plancia/closing/agent-fix-oven.md");
    let text = addClosing(null, "agent/oven", "1.2", "The oven is lit");
    text = addClosing(text, "agent/oven", "1.3", null);
    text = addClosing(text, "agent/oven", "1.2", "The oven is lit at 250°");
    expect(text).toBe("# Closed in agent/oven\n\nApplied on the main checkout after the merge: `plancia closing --write`.\n\n- 1.2 · The oven is lit at 250°\n- 1.3\n");
    expect(parseClosings("x.md", text).map((c) => [c.id, c.note, c.line])).toEqual([
      ["1.2", "The oven is lit at 250°", 5],
      ["1.3", null, 6],
    ]);
  });

  it("tell which items an edit closed", () => {
    expect(newlyDone(schema, "plan/phase-1.md", "- ⬜ 1.2 Light\n- ⬜ 1.4 Sell\n", "- ✅ 1.2 Light\n- ⬜ 1.4 Sell\n- ✅ 1.5 New\n")).toEqual(["1.2"]);
  });
});

describe("the index", () => {
  it("counts a closed item as done before its file says so, and reports what waits", async () => {
    const ix = await buildIndex(repo({ ".plancia/closing/agent-oven.md": "# Closed\n\n- 1.2 · Lit\n- 9.9\n" }), schema);
    expect(ix.items.find((o) => o.id === "1.2")).toMatchObject({ status: "done", kind: "done", closing: { path: ".plancia/closing/agent-oven.md", line: 3, note: "Lit" } });
    expect(ix.diagnostics.filter((d) => d.code.startsWith("closing-")).map((d) => [d.code, d.level, d.line ?? null])).toEqual([
      ["closing-unknown", "warning", 4],
      ["closing-pending", "info", null],
    ]);
  });

  it("reads the demo's closing", async () => {
    const demo = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
    const ix = await buildIndex(localSource(DEMO, pruner(demo)), demo);
    expect(ix.items.find((o) => o.key === "product-step:2.1")).toMatchObject({ kind: "done", closing: { path: ".plancia/closing/agent-van.md" } });
  });
});

describe("planClosings", () => {
  it("sets the done status in the line, archives, and removes the applied closing file", async () => {
    const src = repo({ ".plancia/closing/a.md": "- 1.2 · Lit\n", ".plancia/closing/b.md": "# Closed in b\n\n- 1.3\n- T1\n" });
    const plan = await planClosings(src, schema, await readClosings(src));
    expect(plan.applied.map((a) => [a.id, a.file])).toEqual([
      ["1.2", "plan/phase-1.md"],
      ["1.3", "plan/phase-1.md"],
      ["T1", "todo.md"],
    ]);
    expect(plan.left).toEqual([]);
    const after = Object.fromEntries(plan.edits.map((e) => [e.path, e.after]));
    expect(after["plan/phase-1.md"]).toBe("# Phase 1 · Oven\n\n## Steps\n\n- ⬜ 1.4 Sell\n");
    expect(after["plan/done.md"]).toContain("- ✅ 1.1 Buy flour\n- ✅ 1.2 Light the oven\n- ✅ 1.3 Bake");
    // No `statuses` map: the word itself.
    expect(after["todo.md"]).toBe("# To do\n\n- Call the miller [done] T1\n");
    expect(plan.removed).toEqual([".plancia/closing/a.md", ".plancia/closing/b.md"]);
  });

  it("leaves in the file what it cannot apply: unknown IDs, and statuses that are not in a line", async () => {
    const src = repo({ ".plancia/closing/a.md": "- 1.2\n- 7.7\n- D1 · Taken\n" });
    const plan = await planClosings(src, schema, await readClosings(src));
    expect(plan.left.map((l) => [l.id, l.problem])).toEqual([
      ["7.7", "unknown"],
      ["D1", "by-hand"],
    ]);
    expect(plan.removed).toEqual([]);
    expect(plan.edits.find((e) => e.path === ".plancia/closing/a.md")?.after).toBe("- 7.7\n- D1 · Taken\n");
  });

  it("an item done already is applied without an edit", async () => {
    const src = repo({ ".plancia/closing/a.md": "- 1.1\n" });
    const plan = await planClosings(src, schema, await readClosings(src));
    expect(plan.applied.map((a) => a.id)).toEqual(["1.1"]);
    expect(plan.removed).toEqual([".plancia/closing/a.md"]);
  });
});
