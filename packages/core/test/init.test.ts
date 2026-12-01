import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildIndex, memorySource, parseSchema, proposeSchema } from "../src/index.ts";
import { localSource } from "../src/local-source.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

describe("proposeSchema on the demo", () => {
  it("finds the steps with their archive, the tasks, the decisions and the records; the index agrees", async () => {
    const demo = localSource(DEMO);
    const source = { list: async () => (await demo.list()).filter((p) => !p.startsWith(".plancia/") && !p.startsWith("archive/")), read: demo.read };
    const p = await proposeSchema(source, "Aurora");
    const schema = parseSchema(p.yaml);
    // product/decisions.md reuses D1 for another decision (the demo's duplicate) and has too few rows of its own.
    expect(p.found.map((f) => [f.type, f.format, f.source])).toEqual([
      ["step", "lines", ["product/phase-*.md", "product/done.md"]],
      ["task", "lines", ["work/todo.md"]],
      ["decision", "table", ["work/decisions.md"]],
      ["people", "file-per-record", ["people/*.md"]],
      ["source", "file-per-record", ["sources/S*.md"]],
    ]);
    expect(schema.types.decision).toMatchObject({ sections: { "Decisions taken": "taken", "Decisions open": "open" } });
    expect(schema.types.step).toMatchObject({ archive: "product/done.md", role: "task", statuses: { "✅": "done", "⬜": "to do" } });
    // The archive is proposed, never the move after every edit: that waits for a yes (D43).
    expect(Object.values(schema.types).some((t) => t.auto_archive)).toBe(false);
    const ix = await buildIndex(memorySource(Object.fromEntries(await Promise.all((await source.list()).map(async (f) => [f, await source.read(f)])))), schema);
    for (const f of p.found.filter((x) => x.format !== "document")) expect([f.type, ix.items.filter((i) => i.type === f.type).length]).toEqual([f.type, f.count]);
    // The tasks keep their IDs, owners and due dates.
    expect(ix.items.find((i) => i.key === "task:T1")).toMatchObject({ status: "in progress", fields: { owner: "Marta", due: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } });
    expect(ix.items.find((i) => i.key === "step:2.1")?.title).toBe("Choose the used van, see D2");
  });
});

describe("proposeSchema rules", () => {
  const propose = (files: Record<string, string>, exclude: string[] = []) => proposeSchema(memorySource(files), "P", { exclude });

  it("reads a checklist with IDs and due dates, and leaves out what repeats too little", async () => {
    const p = await propose({
      "todo.md": "# Todo\n\n- [ ] T1 Buy flour · due: 2026-12-03\n- [x] T2 Rent the oven\n- [ ] T3 Hire a baker\n",
      "notes.md": "# Notes\n\n- [ ] one thing\n",
    });
    expect(p.found.map((f) => f.type)).toEqual(["task"]);
    const ix = await buildIndex(memorySource({ "todo.md": "- [ ] T1 Buy flour · due: 2026-12-03\n- [x] T2 Rent the oven\n- [ ] T3 Hire a baker\n" }), parseSchema(p.yaml));
    expect(ix.items.map((i) => [i.id, i.kind, i.fields.due ?? null])).toEqual([["T1", "todo", "2026-12-03"], ["T2", "done", null], ["T3", "todo", null]]);
    expect(parseSchema(p.yaml).citable_ids).toBe("\\b((?:T)-?\\d+)\\b");
  });

  it("gives tables that reuse the same IDs for different things a type each, and keeps templates and excluded folders out", async () => {
    const table = (rows: string[]) => ["| ID | What |", "|---|---|", ...rows].join("\n");
    const p = await propose(
      {
        "roadmap.md": `# Roadmap\n\n## Needs you\n\n${table(["| B1 | Sign | ", "| B2 | Pay |", "| B3 | Call |"])}\n`,
        "audit.md": `# Audit\n\n## Bugs\n\n${table(["| B1 | Crash |", "| B2 | Typo |", "| B4 | Slow |"])}\n`,
        "_TEMPLATE.md": "- [ ] a\n- [ ] b\n- [ ] c\n",
        "runs/1/todo.md": "- [ ] a\n- [ ] b\n- [ ] c\n",
      },
      ["runs/**"],
    );
    expect(p.found.map((f) => f.source[0]).sort()).toEqual(["audit.md", "roadmap.md"]);
    expect(p.found.map((f) => f.type).sort()).toEqual(["blocker", "blocker-2"]);
  });

  it("finds a log as a folder of files named by day", async () => {
    const p = await propose({ "journal/2026-11-30.md": "# Monday\n", "journal/2026-12-01.md": "# Tuesday\n" });
    expect(parseSchema(p.yaml)).toMatchObject({ log: "journal/YYYY-MM-DD.md", types: { log: { source: ["journal/*.md"], format: "document" } } });
  });

  it("makes one type of record folders whose front matter mostly agrees", async () => {
    const card = (id: string, extra = "") => `---\nid: ${id}\ntype: rule\nstatus: valid\nregion: north\n${extra}---\n\n# ${id}\n`;
    const p = await propose({ "kb/laws/a.md": card("a"), "kb/laws/b.md": card("b"), "kb/forms/c.md": card("c", "valid_to: 2027-01-01\n"), "kb/forms/d.md": card("d") });
    expect(p.found).toEqual([{ type: "kb", format: "file-per-record", source: ["kb/**/*.md"], count: 4 }]);
  });
});

describe("init on a file it cannot parse (1.28)", () => {
  it("proposes from the other files instead of stopping", async () => {
    const src = memorySource({ "todo.md": "# To do\n\n- [ ] T1 One\n- [x] T2 Two\n- [ ] T3 Three\n", "notes.md": `${">".repeat(20000)}\n` });
    const p = await proposeSchema(src, "P");
    expect(p.yaml).toContain("todo.md");
  });
});

describe("ADRs as adr-tools writes them (2.37)", () => {
  it("proposes a decision type: the number of the file is the ID, the line under Status the status", async () => {
    const src = memorySource({
      "TODO.md": "# TODO\n\n- [ ] Ship the API, see ADR-0002\n- [x] Pick a database\n- [ ] Write docs\n",
      "docs/adr/0001-record-decisions.md": "# 1. Record decisions\n\n## Status\n\nAccepted\n",
      "docs/adr/0002-async-fetch.md": "# 2. Use async fetch\n\n## Status\n\nProposed\n",
      "docs/adr/0003-postgres.md": "# 3. Postgres\n\n## Status\n\n**Accepted**\n",
    });
    const p = await proposeSchema(src, "P");
    expect(p.found.find((f) => f.type === "adr")).toMatchObject({ format: "file-per-record", count: 3 });
    const ix = await buildIndex(src, parseSchema(p.yaml));
    const adrs = ix.items.filter((i) => i.type === "adr").map((i) => [i.id, i.status, i.kind]);
    expect(adrs).toEqual([["ADR-0001", "Accepted", "done"], ["ADR-0002", "Proposed", "open"], ["ADR-0003", "Accepted", "done"]]);
    expect(ix.relations.some((r) => r.kind === "cites" && r.to === "adr:ADR-0002" && r.path === "TODO.md")).toBe(true);
  });
});
