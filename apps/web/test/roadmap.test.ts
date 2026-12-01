import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildIndex, parseSchema, pruner, type Index } from "@plancia/core";
import { localSource } from "@plancia/core/local";
import { beforeAll, describe, expect, it } from "vitest";
import { countStatuses } from "@/lib/today";
import { initialPhase, phaseCategory, phaseName, roadmapPhases } from "@/lib/roadmap";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");
let index: Index;
beforeAll(async () => {
  const schema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  index = await buildIndex(localSource(DEMO, pruner(schema)), schema);
});

const phases = () => {
  const view = index.views.find((v) => v.type === "roadmap")!;
  return roadmapPhases(view, index.items, index.documents, index.relations);
};

describe("roadmap", () => {
  it("separates tag and name of the phase, without the trailing status", () => {
    expect(phaseName("Phase 2 · Territory + forms — 🟡")).toEqual({ tag: "Phase 2", name: "Territory + forms" });
    expect(phaseName("Launch")).toEqual({ tag: null, name: "Launch" });
  });

  it("makes one phase per file, with the file's groups and sub-items under their entry", () => {
    const [one, two] = phases();
    expect(one!.path).toBe("product/phase-1.md");
    // 1.0 is in the archive (product/done.md), under the title of phase 1: it stays in its phase.
    expect(one!.groups.map((g) => g.section)).toEqual(["Steps", "Done (archived)"]);
    expect(one!.groups[1]!.entries.map((e) => e.item.id)).toEqual(["1.0"]);
    const entry12 = one!.groups[0]!.entries.find((v) => v.item.id === "1.2")!;
    expect(entry12.children.map((f) => [f.item.title, f.level])).toEqual([["Shared calendar", 1], ["Contact form", 1]]);
    expect(one!.groups[0]!.entries).toHaveLength(4); // sub-items are not entries of their own
    expect(two!.groups.map((g) => [g.section, g.entries.length])).toEqual([["Van", 2], ["Routes", 2]]);
    // 2.1 is closed in a parallel worktree (.plancia/closing/agent-van.md): the phase has started.
    expect(two!.category).toBe("inProgress");
  });

  it("counts the links of every entry", () => {
    const entry = phases()[1]!.groups[1]!.entries[0]!; // "Neighbourhood calendar, after T1"
    expect(entry.links).toBeGreaterThanOrEqual(1);
  });

  it("opens the first phase in progress", () => {
    expect(initialPhase(phases())!.path).toBe("product/phase-1.md");
    const c = countStatuses([]);
    expect(phaseCategory({ ...c, done: 2, total: 2 })).toBe("done");
    expect(phaseCategory({ ...c, blocked: 1, todo: 1, total: 2 })).toBe("blocked");
  });
});

describe("steps moved to an archive", () => {
  it("stay in their phase, in a group at the end, and a phase with nothing left is still there", async () => {
    const { memorySource } = await import("@plancia/core");
    const schema = parseSchema(
      "project: P\ntypes:\n  step: { source: [roadmap/phase-*.md, roadmap/archive/done.md], format: lines, pattern: '^\\s*- (?<status>⬜|✅) (?:(?<id>\\d+\\.\\d+) )?(?<title>.+)', statuses: { '⬜': to do, '✅': done } }\nviews:\n  - { name: Roadmap, type: roadmap, of: step }\n",
    );
    const ix = await buildIndex(
      memorySource({
        "roadmap/phase-0.md": "# Phase 0 · Prototype\n\nAll done.\n",
        "roadmap/phase-1.md": "# Phase 1 · Engine\n\n## Steps\n\n- ⬜ 1.3 Third step\n",
        "roadmap/archive/done.md": "# Done steps\n\n## Phase 0 · Prototype\n\n- ✅ 0.1 Only step\n\n## Phase 1 · Engine\n\n- ✅ 1.1 First step\n- ✅ 1.2 Second step\n",
      }),
      schema,
    );
    const list = roadmapPhases(ix.views[0]!, ix.items, ix.documents, ix.relations);
    expect(list.map((p) => [p.path, p.name, p.count.done, p.count.total])).toEqual([
      ["roadmap/phase-0.md", "Prototype", 1, 1],
      ["roadmap/phase-1.md", "Engine", 2, 3],
    ]);
    expect(list[1]!.groups.map((g) => [g.section, g.entries.map((v) => v.item.id)])).toEqual([
      ["Steps", ["1.3"]],
      ["Done (archived)", ["1.1", "1.2"]],
    ]);
    expect(list[0]!.category).toBe("done");
  });
});
