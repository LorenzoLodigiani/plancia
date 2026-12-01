import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildIndex, memorySource, parseSchema, planIds, prefixOf, pruner, splitId, withIdIn } from "../src/index.ts";
import { localSource } from "../src/local-source.ts";
import { readFile } from "node:fs/promises";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

const schema = parseSchema(`
project: P
types:
  step:
    source: "plan/phase-*.md"
    format: lines
    pattern: '^\\s*- (?<status>⬜|🟡|✅) (?:(?<id>\\d+\\.\\d+) )?(?<title>.+)'
    statuses: { "⬜": to do, "🟡": in progress, "✅": done }
    archive: plan/done.md
  task:
    source: todo.md
    format: lines
    pattern: '^- \\[(?<status>.)\\] (?:\\*\\*(?<id>T\\d+)\\*\\* · )?(?<title>.+)$'
    statuses: { " ": to do, "x": done }
  chore:
    source: chores.md
    format: lines
    id: 'C\\d+'
    pattern: '^- \\[(?<status>.)\\] (?<title>.+)$'
  decision: { source: decisions.md, format: table, id: 'D\\d+' }
`);

const repo = (more: Record<string, string> = {}) =>
  memorySource({
    "plan/phase-1.md": "# Phase 1 · Oven\n\n## Steps\n\n- ⬜ 1.2 Light the oven\n- ⬜ Bake the bread\n  - ⬜ Knead\n- 🟡 Sell it\n",
    "plan/phase-2.md": "# Phase 2 · Van\n\n## Steps\n\n- ⬜ Buy a van\n",
    "plan/done.md": "# Steps · archive\n\n## Phase 1 · Oven\n\n- ✅ 1.3 Buy flour\n",
    "todo.md": "# To do\n\n- [ ] **T7** · Call the miller\n- [ ] Pay the rent\n",
    "chores.md": "# Chores\n\n- [ ] Sweep\n",
    "decisions.md": "# Decisions\n\n| ID | Decision |\n|---|---|\n| D1 | Wood oven |\n|  | Gas oven |\n",
    ...more,
  });

describe("planIds", () => {
  it("gives each item the next free ID of its file, written as the others in the file write it", async () => {
    const plan = await planIds(repo(), schema);
    expect(plan.proposals.map((p) => `${p.id} ${p.path}:${p.line} ${p.title}`)).toEqual([
      "1.4 plan/phase-1.md:6 Bake the bread",
      "1.5 plan/phase-1.md:8 Sell it",
      "T8 todo.md:4 Pay the rent",
      "C1 chores.md:3 Sweep",
    ]);
    const after = new Map(plan.edits.map((e) => [e.path, e.after]));
    expect(after.get("plan/phase-1.md")).toBe("# Phase 1 · Oven\n\n## Steps\n\n- ⬜ 1.2 Light the oven\n- ⬜ 1.4 Bake the bread\n  - ⬜ Knead\n- 🟡 1.5 Sell it\n");
    expect(after.get("todo.md")).toBe("# To do\n\n- [ ] **T7** · Call the miller\n- [ ] **T8** · Pay the rent\n");
    expect(after.get("chores.md")).toBe("# Chores\n\n- [ ] C1 Sweep\n");
  });

  it("leaves a sub-item with its item, does not guess a prefix that is a number of another file, and says what is not lines", async () => {
    const plan = await planIds(repo(), schema);
    expect(plan.nested).toBe(1);
    expect(plan.left).toEqual([{ type: "step", path: "plan/phase-2.md", line: 5, title: "Buy a van", problem: "no-scheme" }]);
    expect(plan.others).toEqual([{ type: "decision", count: 1 }]);
    const withPrefix = await planIds(repo(), schema, { types: ["step"], prefix: "2." });
    expect(withPrefix.proposals.find((p) => p.path === "plan/phase-2.md")?.id).toBe("2.1");
  });

  it("never takes an ID that is cited somewhere, nor one of the archive, and keeps the zeros and the line endings", async () => {
    const plan = await planIds(repo(), schema, { types: ["task"], taken: ["T9"] });
    expect(plan.proposals.map((p) => p.id)).toEqual(["T10"]);
    const crlf = await planIds(repo({ "todo.md": "# To do\r\n\r\n- [ ] **T007** · Call\r\n- [ ] Pay\r\n" }), schema, { types: ["task"] });
    expect(crlf.edits[0]!.after).toBe("# To do\r\n\r\n- [ ] **T007** · Call\r\n- [ ] **T008** · Pay\r\n");
  });

  it("writes nothing when every item has an ID", async () => {
    const plan = await planIds(memorySource({ "todo.md": "# To do\n\n- [ ] **T1** · Call\n" }), schema);
    expect(plan).toEqual({ proposals: [], left: [], nested: 0, others: [], edits: [] });
  });

  it("on the demo: the product steps get the next number of their phase, and the index reads them back", async () => {
    const demoSchema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
    const source = localSource(DEMO, pruner(demoSchema));
    const plan = await planIds(source, demoSchema);
    const ids = plan.proposals.filter((p) => p.type === "product-step").map((p) => `${p.id} ${p.title}`);
    expect(ids).toEqual(["1.3 Price page, after D1", "1.4 Online payments: waiting on D3", "2.2 Parking permit for the markets", "2.3 Neighbourhood calendar, after T1", "2.4 First test outing"]);
    const files = Object.fromEntries(await Promise.all((await source.list()).map(async (p) => [p, await source.read(p)] as const)));
    for (const e of plan.edits) files[e.path] = e.after;
    const index = await buildIndex(memorySource(files), demoSchema);
    expect(index.items.filter((o) => o.type === "product-step" && ["1.3", "1.4", "2.2", "2.3", "2.4"].includes(o.id ?? "")).length).toBe(5);
  });
});

describe("the parts", () => {
  it("split an ID into prefix and number, and read the prefix of an ID's expression", () => {
    expect(splitId("T12")).toEqual({ stem: "T", n: 12, width: 2 });
    expect(splitId("1.4")).toEqual({ stem: "1.", n: 4, width: 1 });
    expect(splitId("ADR-007")).toEqual({ stem: "ADR-", n: 7, width: 3 });
    expect(splitId("intro")).toBeNull();
    expect(prefixOf("T\\d+")).toBe("T");
    expect(prefixOf("ADR-\\d{3}")).toBe("ADR-");
    expect(prefixOf("\\d+\\.\\d+")).toBeNull();
  });

  it("put the ID after the title when that is where the pattern reads it, wrapped as the other lines wrap it", () => {
    const cfg = { source: ["x.md"], format: "lines" as const, pattern: "^- (?<title>.+?)(?: \\[(?<id>T\\d+)\\])?$" };
    expect(withIdIn(cfg, "- Call the miller", "T2", "- Pay the rent [T1]")).toBe("- Call the miller [T2]");
    expect(withIdIn(cfg, "- Call the miller", "T2", null)).toBeNull();
  });
});
