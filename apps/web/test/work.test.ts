import type { Item, Relation } from "@plancia/core";
import { describe, expect, it } from "vitest";
import { columns, fieldValue, filter, initials, matches, plainTitle, readableDate, splitIds, supersessions, when, withoutIdPrefix, workItems, dueTone } from "@/lib/work";

const o = (key: string, type: string, status: string | null, fields: Record<string, unknown> = {}, area: string | null = null): Item => ({
  key, type, id: null, title: key, status, fields, path: "x.md", line: 1, endLine: 1, area, section: null,
});

describe("work", () => {
  const list = [
    o("task:T1", "task", "in progress", { owner: "Ana + Ben" }, "business"),
    o("task:T2", "task", "to do", { owner: "CEO + Claude" }, "business"),
    o("task:T3", "task", "done", { owner: "Ana" }),
    o("phase:1", "phase", "blocked", {}, "product"),
    o("decision:D1", "decision", "open"),
    o("doc", "note", null),
  ];

  it("keeps only items with a status, minus the given types", () => {
    expect(workItems(list, (t) => t === "decision").map((x) => x.key)).toEqual(["task:T1", "task:T2", "task:T3", "phase:1"]);
  });

  it("filters by type, owner and area", () => {
    const l = workItems(list, (t) => t === "decision");
    expect(filter(l, { type: "task", owner: "ana", area: null }).map((x) => x.key)).toEqual(["task:T1", "task:T3"]);
    expect(filter(l, { type: null, owner: null, area: "product" }).map((x) => x.key)).toEqual(["phase:1"]);
  });

  it("orders columns by status and marks the closed ones", () => {
    const c = columns(workItems(list, (t) => t === "decision"));
    expect(c.map((x) => [x.status, x.closed, x.items.length])).toEqual([
      ["to do", false, 1],
      ["in progress", false, 1],
      ["blocked", false, 1],
      ["done", true, 1],
    ]);
  });

  it("orders Italian statuses the same way (older schemas)", () => {
    const c = columns([o("a", "task", "fatta"), o("b", "task", "da fare"), o("c", "task", "in corso")], "stato");
    expect(c.map((x) => [x.status, x.closed])).toEqual([["da fare", false], ["in corso", false], ["fatta", true]]);
  });
});

it("plain title, initials, due dates", () => {
  expect(plainTitle("Repo `brain/` and **strong** [here](a.md)")).toBe("Repo brain/ and strong here");
  expect(initials("Ana")).toBe("An");
  expect(initials("Clinical lead")).toBe("CL");
  expect(initials("CEO")).toBe("Ce");
  expect(initials("Claude (draft)")).toBe("Cl");
  expect([dueTone(-1), dueTone(3), dueTone(30)]).toEqual(["overdue", "soon", "normal"]);
  expect([when(0), when(1), when(5), when(-3)]).toEqual(["today", "tomorrow", "in 5 days", "3 days ago"]);
});

it("supersessions from relations", () => {
  const l: Relation[] = [{ from: "decision:D12", to: "decision:D12@d.md#37", kind: "supersedes", path: "d.md", line: 55, resolved: true }];
  const s = supersessions(l);
  expect(s.supersededBy.get("decision:D12@d.md#37")).toBe("decision:D12");
  expect(s.supersedes.get("decision:D12")).toEqual(["decision:D12@d.md#37"]);
});

it("splits known IDs in the text", () => {
  expect(splitIds("see D12 and T5.", new Set(["D12", "T5"]))).toEqual([{ text: "see " }, { id: "D12" }, { text: " and " }, { id: "T5" }, { text: "." }]);
  expect(splitIds("D120 no", new Set(["D12"]))).toEqual([{ text: "D120 no" }]);
});

it("readable date", () => {
  expect(readableDate("2026-11-10")).toBe("10 Nov 2026");
  expect(readableDate("before 2026-11-05")).toBe("before 5 Nov 2026");
  expect(readableDate(undefined)).toBeNull();
});

it("removes a prefix equal to the ID", () => {
  expect(withoutIdPrefix("D1: the minimum contract", "D1")).toBe("The minimum contract");
  expect(withoutIdPrefix("D10 — Thyme", "D10")).toBe("Thyme");
  expect(withoutIdPrefix("D1 holds", "D1")).toBe("D1 holds");
  expect(withoutIdPrefix("Price", null)).toBe("Price");
});

describe("schema views", () => {
  const p = (key: string, fields: Record<string, unknown>, status: string | null = null): Item => ({
    key, type: "person", id: null, title: key, status, fields, path: `${key}.md`, line: 1, endLine: 1, area: null, section: null,
  });
  const persons = [
    p("a", { roles: ["Investor", "advisor"], stage: "list" }),
    p("b", { roles: ["supplier"], stage: "first meeting" }),
    p("c", { roles: "angel investor", stage: "list" }),
    p("d", { roles: ["investor"] }),
  ];

  it("filters with ~ (contains, also in lists) and with =", () => {
    expect(persons.filter((x) => matches(x, "roles~investor")).map((x) => x.key)).toEqual(["a", "c", "d"]);
    expect(persons.filter((x) => matches(x, "stage=List")).map((x) => x.key)).toEqual(["a", "c"]);
    expect(matches(persons[0]!, undefined)).toBe(true);
    expect(matches(persons[0]!, "badly written")).toBe(false);
  });

  it("makes columns on any field, in repo order, with the ones without value at the end", () => {
    expect(columns(persons, "stage").map((c) => [c.status, c.items.map((x) => x.key)])).toEqual([
      ["list", ["a", "c"]],
      ["first meeting", ["b"]],
      ["—", ["d"]],
    ]);
    expect(fieldValue(persons[0]!, "roles")).toBe("Investor");
  });
});
