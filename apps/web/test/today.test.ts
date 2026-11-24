import type { Commit, Item } from "@plancia/core";
import { describe, expect, it } from "vitest";
import type { DocumentSummary } from "@/lib/data";
import { activityByDay, countStatuses, deadlineColumns, loadByOwner, NO_OWNER, OUTSIDE_INDEX } from "@/lib/today";

const itm = (key: string, status: string | null, fields: Record<string, unknown> = {}): Item =>
  ({ key, type: "task", id: null, title: key, status, fields, path: "t.md", line: 1, endLine: 1, area: null, section: null });
const doc = (path: string, area: string | null): DocumentSummary => ({ key: `doc:${path}`, path, area, type: null, title: path, headings: [], tokens: 1, bytes: 1 });
const com = (date: string, files: string[]): Commit => ({ sha: date + files.join(), author: "A", date, message: "m", files });

describe("countStatuses", () => {
  it("reduces the schema's statuses to four categories", () => {
    const c = countStatuses([itm("a", "done"), itm("b", "in progress"), itm("c", "blocked"), itm("d", "to do"), itm("e", "open"), itm("f", null)]);
    expect(c).toEqual({ done: 1, inProgress: 1, blocked: 1, todo: 3, total: 6 });
  });
});

describe("activityByDay", () => {
  const documents = [doc("work/a.md", "work"), doc("work/b.md", "work"), doc("product/c.md", "product")];
  const now = new Date("2026-11-13T10:00:00Z");

  it("puts every commit in its local day and in its main area", () => {
    const { days, areas } = activityByDay(
      [
        com("2026-11-13T08:00:00Z", ["work/a.md", "work/b.md", "product/c.md"]),
        com("2026-11-12T23:30:00Z", ["product/c.md"]), // already the 13th in Rome
        com("2026-11-11T09:00:00Z", ["README.md"]),
        com("2026-10-01T09:00:00Z", ["work/a.md"]), // outside the window
      ],
      documents,
      3,
      now,
      "Europe/Rome",
    );
    expect(days.map((g) => g.day)).toEqual(["2026-11-11", "2026-11-12", "2026-11-13"]);
    expect(days[2]).toMatchObject({ total: 2, byArea: { work: 1, product: 1 } });
    expect(days[1]!.total).toBe(0);
    expect(days[0]!.byArea).toEqual({ [OUTSIDE_INDEX]: 1 });
    expect(areas).toEqual(["product", "work", OUTSIDE_INDEX]); // tie: alphabetical
  });

  it("after midnight in the time zone the day is already the new one", () => {
    const { days } = activityByDay([], documents, 2, new Date("2026-11-13T23:30:00Z"), "Europe/Rome");
    expect(days.map((g) => g.day)).toEqual(["2026-11-13", "2026-11-14"]);
  });
});

describe("loadByOwner", () => {
  it("counts a task for every person named, no owner last", () => {
    const load = loadByOwner([
      itm("a", "in progress", { owner: "Anna + Bruno" }),
      itm("b", "to do", { owner: "Bruno" }),
      itm("c", "blocked"),
    ]);
    expect(load.map((c) => [c.person, c.count.total])).toEqual([["Bruno", 2], ["Anna", 1], [NO_OWNER, 1]]);
    expect(load[0]!.count).toMatchObject({ inProgress: 1, todo: 1 });
  });
});

describe("deadlineColumns", () => {
  it("separates the overdue ones and puts the others in their day, in progress first", () => {
    const entries = [
      { item: itm("a", "to do"), days: 2 },
      { item: itm("b", "in progress"), days: 2 },
      { item: itm("c", "to do"), days: -3 },
      { item: itm("d", "to do"), days: 20 },
      { item: itm("e", "to do"), days: null },
    ];
    const { overdue, byDay } = deadlineColumns(entries, 14);
    expect(overdue.map((v) => v.item.key)).toEqual(["c"]);
    expect(byDay).toHaveLength(15);
    expect(byDay[2]!.map((v) => v.item.key)).toEqual(["b", "a"]);
    expect(byDay.flat()).toHaveLength(2);
  });
});
