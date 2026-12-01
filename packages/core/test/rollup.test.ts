import { describe, expect, it } from "vitest";
import { buildIndex, memorySource, parseSchema, planRollups, renderRollups, rollupBlocks, rollupRows } from "../src/index.ts";

const schema = parseSchema(`
project: P
types:
  step:
    source: "plan/phase-*.md"
    format: lines
    pattern: '^\\s*- (?<status>⬜|🟡|✅|⛔) (?:(?<id>\\d+\\.\\d+) )?(?<title>.+)'
    statuses: { "⬜": to do, "🟡": in progress, "✅": done, "⛔": blocked }
    archive: plan/done.md
  task:
    source: todo.md
    format: lines
    pattern: '^- \\[(?<status>.)\\] (?<id>T\\d+) (?<title>.+)$'
    statuses: { " ": to do, "x": done }
`);

const files = (index: string) => ({
  "plan/phase-1.md": "# Phase 1 · Oven\n\n## Steps\n\n- 🟡 1.2 Light the oven\n  - ✅ Buy wood\n- ⬜ 1.3 Bake | slice\n",
  "plan/phase-2.md": "# Phase 2 · Van\n\n## Steps\n\n- ⛔ 2.1 Buy a van\n",
  "plan/phase-10.md": "# Phase 10 · Shop\n\n## Steps\n",
  "plan/done.md": "# Steps · archive\n\n## Phase 1 · Oven\n\n- ✅ 1.1 Buy flour\n\n## Phase 10 · Shop\n\n- ✅ 10.1 Open\n",
  "todo.md": "# To do\n\n- [x] T1 Call the miller\n- [ ] T2 Pay the rent\n",
  "plan/README.md": index,
});

const block = "# Plan\n\nWhere each phase stands:\n\n<!-- plancia:rollup step columns=\"Phase,Status,Done,Next\" -->\nold rows\n<!-- /plancia:rollup -->\n\nThe rest stays.\n";

describe("rollups", () => {
  it("say where each file of a type stands, its archived items counted with the file they came from", async () => {
    const index = await buildIndex(memorySource(files(block)), schema);
    expect(rollupRows(index, schema, "step")).toEqual([
      { path: "plan/phase-1.md", title: "Phase 1 · Oven", kind: "inProgress", status: "🟡", done: 1, total: 3, next: { id: "1.2", title: "Light the oven" } },
      { path: "plan/phase-2.md", title: "Phase 2 · Van", kind: "blocked", status: "⛔", done: 0, total: 1, next: { id: "2.1", title: "Buy a van" } },
      { path: "plan/phase-10.md", title: "Phase 10 · Shop", kind: "done", status: "✅", done: 1, total: 1, next: null },
    ]);
    expect(rollupRows(index, schema, "task")?.[0]).toMatchObject({ status: "in progress", done: 1, total: 2, kind: "inProgress" });
    expect(rollupRows(index, schema, "nothing")).toBeNull();
  });

  it("rewrite only what is between the two comments, with links from the file that holds them", async () => {
    const index = await buildIndex(memorySource(files(block)), schema);
    const after = renderRollups(block, "plan/README.md", index, schema);
    expect(after).toBe(
      "# Plan\n\nWhere each phase stands:\n\n<!-- plancia:rollup step columns=\"Phase,Status,Done,Next\" -->\n" +
        "| Phase | Status | Done | Next |\n|---|---|---|---|\n" +
        "| [Phase 1 · Oven](phase-1.md) | 🟡 | 1/3 | 1.2 Light the oven |\n" +
        "| [Phase 2 · Van](phase-2.md) | ⛔ | 0/1 | 2.1 Buy a van |\n" +
        "| [Phase 10 · Shop](phase-10.md) | ✅ | 1/1 | — |\n" +
        "<!-- /plancia:rollup -->\n\nThe rest stays.\n",
    );
    expect(renderRollups(after, "plan/README.md", index, schema)).toBe(after);
    expect(renderRollups("no block\n", "x.md", index, schema)).toBe("no block\n");
  });

  it("are reported when stale or of an unknown type, and planned as edits that keep CRLF", async () => {
    const index = await buildIndex(memorySource(files(block)), schema);
    expect(index.diagnostics.filter((d) => d.code.startsWith("rollup"))).toMatchObject([{ code: "rollup-stale", level: "info", path: "plan/README.md", line: 5 }]);
    const unknown = await buildIndex(memorySource(files("<!-- plancia:rollup nope -->\n<!-- /plancia:rollup -->\n")), schema);
    expect(unknown.diagnostics.filter((d) => d.code.startsWith("rollup"))).toMatchObject([{ code: "rollup-unknown-type", level: "warning" }]);

    const crlf = files(block.replace(/\n/g, "\r\n"));
    const edits = await planRollups(memorySource(crlf), schema, await buildIndex(memorySource(crlf), schema));
    expect(edits).toHaveLength(1);
    expect(edits[0]!.after).toContain("| [Phase 2 · Van](phase-2.md) | ⛔ | 0/1 | 2.1 Buy a van |\r\n");
    const fixed = { ...crlf, "plan/README.md": edits[0]!.after };
    const clean = await buildIndex(memorySource(fixed), schema);
    expect(clean.diagnostics.filter((d) => d.code.startsWith("rollup"))).toEqual([]);
  });

  it("are not the examples inside a fenced code block", () => {
    expect(rollupBlocks("```markdown\n<!-- plancia:rollup step -->\n<!-- /plancia:rollup -->\n```\n")).toEqual([]);
    expect(rollupBlocks("~~~\n```\n~~~\n<!-- plancia:rollup step -->\n<!-- /plancia:rollup -->\n")).toHaveLength(1);
  });

  it("need both comments, and take four column names or the defaults", () => {
    expect(rollupBlocks("<!-- plancia:rollup step -->\n| x |\n")).toEqual([]);
    expect(rollupBlocks("<!-- plancia:rollup step columns=\"A,B\" -->\n<!-- /plancia:rollup -->")).toEqual([{ type: "step", columns: ["What", "Status", "Done", "Next"], start: 1, end: 2 }]);
  });
});
