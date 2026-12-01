import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildIndex, parseDueDate, parseSchema, pruner, roleOf, summarize, type Index, type Item } from "../src/index.ts";
import { localSource } from "../src/local-source.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

let ix: Index;
beforeAll(async () => {
  const schema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
  ix = await buildIndex(localSource(DEMO, pruner(schema)), schema);
});

describe("category and roles in the index", () => {
  it("carries the schema's category", () => {
    expect(ix.category).toBe("business");
  });

  it("gives every type the declared role or the one of its name", () => {
    expect(ix.roles).toEqual({ task: "task", incident: "blocker", decision: "decision", issue: "task" });
  });

  it("without roles in the index (older indexes) the role comes from the name", () => {
    expect(roleOf("task")).toBe("task");
    expect(roleOf("decisione")).toBe("decision");
    expect(roleOf("incident")).toBeNull();
    expect(roleOf("incident", { incident: "blocker" })).toBe("blocker");
  });
});

describe("summary of the demo", () => {
  it("counts statuses by type, tasks first and without registries", () => {
    const s = ix.summary!;
    expect(s.statuses[0]).toMatchObject({ type: "task", role: "task", count: { total: 4, done: 1, inProgress: 1, blocked: 1, todo: 1 } });
    const types = s.statuses.map((x) => x.type);
    expect(types).toContain("product-step");
    expect(types).not.toContain("contact");
    expect(types).not.toContain("customer");
  });

  it("blockers are blocked tasks and open blockers, also under another name", () => {
    expect(ix.summary!.blockers.map((b) => b.key)).toEqual(expect.arrayContaining(["task:T3", "incident:I1"]));
    expect(ix.summary!.blockers.map((b) => b.key)).not.toContain("incident:I2");
  });

  it("deadlines are open tasks with a date, nearest first", () => {
    expect(ix.summary!.deadlines.map((v) => [v.key, v.due])).toEqual([
      ["task:T1", "2026-12-01"],
      ["issue:WEB-15", "2026-12-05"],
      ["issue:WEB-12", "2026-12-10"],
      ["task:T3", "2027-03-01"],
    ]);
    expect(ix.summary!.deadlines[0]!.owner).toBe("Marta");
  });

  it("counts the open decisions", () => {
    expect(ix.summary!.openDecisions).toBe(ix.items.filter((o) => o.type === "decision" && o.status === "open").length);
  });
});

describe("summarize", () => {
  const o = (key: string, type: string, status: string | null, fields: Record<string, unknown> = {}): Item => ({
    key, type, id: null, title: key, status, fields, path: "x.md", line: 1, endLine: 1, area: null, section: null,
  });

  it("without a list of types counts every type with a status", () => {
    const s = summarize([o("a", "phase", "done"), o("b", "note", null)], {});
    expect(s.statuses.map((x) => x.type)).toEqual(["phase"]);
  });

  it("a due date without a date is left out", () => {
    const s = summarize([o("a", "task", "to do", { due: "before the summer" }), o("b", "task", "to do", { due: "26/11/2026" })], { task: "task" });
    expect(s.deadlines.map((v) => v.due)).toEqual(["2026-11-26"]);
  });
});

describe("parseDueDate", () => {
  it("reads ISO, day/month/year and a month written out (end of the month), in English and Italian", () => {
    expect(parseDueDate("2026-11-26 (proposed)")?.toISOString().slice(0, 10)).toBe("2026-11-26");
    expect(parseDueDate("January 2027")?.toISOString().slice(0, 10)).toBe("2027-01-31");
    expect(parseDueDate("gennaio 2027")?.toISOString().slice(0, 10)).toBe("2027-01-31");
    expect(parseDueDate(3)).toBeNull();
  });
});
