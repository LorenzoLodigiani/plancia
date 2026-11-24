import type { Summary, SummaryEntry } from "@plancia/core";
import { describe, expect, it } from "vitest";
import type { Indexing } from "@/lib/data";
import { byCategory, categories, idle, NO_CATEGORY, projectRow, toWatch, totals, type Project } from "@/lib/overview";

const TODAY = new Date("2026-11-17T10:00:00Z");
const count = (done: number, todo: number, blocked = 0, inProgress = 0) => ({ done, todo, blocked, inProgress, total: done + todo + blocked + inProgress });
const entry = (key: string, due: string | null = null): SummaryEntry => ({ key, type: "task", id: null, title: key, status: "to do", owner: null, due });

function project(id: string, name: string, category: string | null, summary: Summary | null, commits: string[] = []): Project {
  const latest = {
    received_at: TODAY.toISOString(), commit_sha: null, duration_ms: null, documents: 0, items: 0, relations: 0,
    diagnostics: [], views: [], labels: {}, category, roles: {}, summary,
  } satisfies Indexing;
  return { ws: { id, name, repo: `o/${id}`, branch: "main" }, latest, commits: commits.map((date, i) => ({ sha: `${id}${i}`, author: "A", date, message: "m", files: [] })) };
}

const workshop = project("a", "Workshop", "business", {
  statuses: [
    { type: "task", role: "task", count: count(2, 1, 1) },
    { type: "chore", role: "task", count: count(1, 1) },
    { type: "phase", role: null, count: count(3, 1) },
  ],
  openDecisions: 2,
  blockers: [entry("task:T3", "2026-11-10")],
  deadlines: [entry("task:T3", "2026-11-10"), entry("task:T1", "2026-11-15"), entry("task:T2", "2026-11-20"), entry("task:T9", "2027-02-01")],
}, ["2026-11-16T09:00:00Z", "2026-11-01T09:00:00Z"]);
const garden = project("b", "Garden", "personal", { statuses: [], openDecisions: 0, blockers: [], deadlines: [entry("task:O1", "2026-11-18")] });
const old = project("c", "Archive", null, null);

describe("projectRow", () => {
  it("adds up the types with the task role and keeps the others apart", () => {
    const r = projectRow(workshop, TODAY);
    expect(r.tasks).toEqual(count(3, 2, 1));
    expect(r.others).toEqual([{ type: "phase", count: count(3, 1) }]);
  });

  it("counts overdue and due within 14 days, blockers, decisions and the week's commits", () => {
    expect(projectRow(workshop, TODAY)).toMatchObject({ overdue: 2, upcoming: 1, blockers: 1, decisions: 2, commitsThisWeek: 1, category: "business" });
  });

  it("recognises an index without summary and an idle project", () => {
    const r = projectRow(old, TODAY);
    expect(r).toMatchObject({ noSummary: true, indexed: true, tasks: count(0, 0) });
    expect(idle(r, TODAY)).toBe(true);
    expect(idle(projectRow(workshop, TODAY), TODAY)).toBe(false);
  });
});

describe("categories", () => {
  it("alphabetical, no category last; within, by name", () => {
    const rows = [old, garden, workshop].map((p) => projectRow(p, TODAY));
    expect(categories(rows)).toEqual(["business", "personal", NO_CATEGORY]);
    expect(byCategory(rows).map(([c, r]) => [c, r.map((x) => x.ws.name)])).toEqual([
      ["business", ["Workshop"]],
      ["personal", ["Garden"]],
      [NO_CATEGORY, ["Archive"]],
    ]);
  });
});

describe("toWatch", () => {
  it("blockers first, then deadlines within 14 days nearest first, without duplicates", () => {
    const v = toWatch([garden, workshop], TODAY);
    expect(v.map((x) => [x.ws.id, x.entry.key, x.blocked, x.days])).toEqual([
      ["a", "task:T3", true, -7],
      ["a", "task:T1", false, -2],
      ["b", "task:O1", false, 1],
      ["a", "task:T2", false, 3],
    ]);
  });
});

describe("totals", () => {
  it("adds up every project", () => {
    const t = totals([workshop, garden, old].map((p) => projectRow(p, TODAY)), TODAY);
    expect(t).toMatchObject({ blockers: 1, overdue: 2, upcoming: 2, decisions: 2, idle: 2 });
    expect(t.tasks.total).toBe(6);
  });
});
