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
    expect(one!.groups.map((g) => g.section)).toEqual(["Steps"]);
    const entry12 = one!.groups[0]!.entries.find((v) => v.item.id === "1.2")!;
    expect(entry12.children.map((f) => [f.item.title, f.level])).toEqual([["Shared calendar", 1], ["Contact form", 1]]);
    expect(one!.groups[0]!.entries).toHaveLength(4); // sub-items are not entries of their own
    expect(two!.groups.map((g) => [g.section, g.entries.length])).toEqual([["Van", 2], ["Routes", 2]]);
    expect(two!.category).toBe("todo");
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
