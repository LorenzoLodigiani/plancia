import type { Relation } from "@plancia/core";
import { describe, expect, it } from "vitest";
import { countCitations, daysTo, excerpt, names, nodesByKey, parseDueDate, people, plain, radius, startOfYesterday } from "@/lib/view";

describe("parseDueDate", () => {
  it("reads ISO dates, day/month/year and months", () => {
    expect(parseDueDate("2026-11-26 (proposed)")?.toISOString().slice(0, 10)).toBe("2026-11-26");
    expect(parseDueDate("by 3/12/2026")?.toISOString().slice(0, 10)).toBe("2026-12-03");
    expect(parseDueDate("January 2027, to bring forward")?.toISOString().slice(0, 10)).toBe("2027-01-31");
    expect(parseDueDate("before the first HR call")).toBeNull();
    expect(parseDueDate(undefined)).toBeNull();
  });

  it("counts the days from today", () => {
    expect(daysTo(new Date(Date.UTC(2026, 10, 20)), new Date(Date.UTC(2026, 10, 13, 18)))).toBe(7);
    expect(daysTo(new Date(Date.UTC(2026, 10, 12)), new Date(Date.UTC(2026, 10, 13)))).toBe(-1);
  });
});

describe("owner", () => {
  it("recognises a person by first name", () => {
    expect(names("Ana + Ben", "Ana Ruiz")).toBe(true);
    expect(names("CEO + Claude", "Ana Ruiz")).toBe(false);
    expect(names("Anabel", "Ana")).toBe(false);
  });
  it("splits the people", () => {
    expect(people("Ana + Ben")).toEqual(["Ana", "Ben"]);
    expect(people("Ana and Ben")).toEqual(["Ana", "Ben"]);
    expect(people("CEO, COO / Claude")).toEqual(["CEO", "COO", "Claude"]);
  });
});

describe("radius", () => {
  const relations: Relation[] = [
    { from: "doc:a.md", to: "decision:D1", kind: "cites", path: "a.md", line: 1, resolved: true },
    { from: "doc:a.md", to: "decision:D1", kind: "cites", path: "a.md", line: 5, resolved: true },
    { from: "task:T1", to: "decision:D1", kind: "cites", path: "t.md", line: 2, resolved: true },
    { from: "doc:t.md", to: "task:T1", kind: "contains", path: "t.md", line: 2, resolved: true },
  ];
  const nodes = nodesByKey(
    [{ key: "doc:a.md", path: "a.md", area: null, type: null, title: "A", headings: [], tokens: 1, bytes: 1 }],
    [{ key: "task:T1", type: "task", id: "T1", title: "One", status: "to do", fields: {}, path: "t.md", line: 2, endLine: 2, area: null, section: null }],
  );

  it("groups what cites by type and counts the occurrences", () => {
    const g = radius("decision:D1", relations, nodes);
    expect(g.map((x) => [x.type, x.entries.map((v) => [v.node.key, v.relations.length])])).toEqual([
      ["document", [["doc:a.md", 2]]],
      ["task", [["task:T1", 1]]],
    ]);
  });

  it("counts distinct sources, without contains", () => {
    expect(countCitations(relations).get("decision:D1")).toBe(2);
    expect(countCitations(relations).has("task:T1")).toBe(false);
  });
});

it("excerpt around the searched word", () => {
  expect(excerpt("one two three four five", "three", 4)).toBe("…two three fou…");
  expect(excerpt("nothing", "x")).toBeNull();
});

it("removes Markdown syntax from titles", () => {
  expect(plain("**Care fund (B1)** (2/11): see `measures.md` and [here](a.md)")).toBe("Care fund (B1) (2/11): see measures.md and here");
  expect(plain("Cost 2*3 and *italic* _ok_")).toBe("Cost 2*3 and italic _ok_");
});

it("midnight of yesterday in a time zone, with and without daylight saving", () => {
  // 13 November 2026 at 19:00 in Rome (UTC+1) → 12 November 00:00 Rome = 11 Nov 23:00 UTC
  expect(startOfYesterday(new Date("2026-11-13T18:00:00Z"), "Europe/Rome").toISOString()).toBe("2026-11-11T23:00:00.000Z");
  // 2 July 2026 at 01:30 in Rome (UTC+2) → 1 July 00:00 Rome = 30 June 22:00 UTC
  expect(startOfYesterday(new Date("2026-07-01T23:30:00Z"), "Europe/Rome").toISOString()).toBe("2026-06-30T22:00:00.000Z");
  expect(startOfYesterday(new Date("2026-11-13T18:00:00Z"), "UTC").toISOString()).toBe("2026-11-12T00:00:00.000Z");
});
