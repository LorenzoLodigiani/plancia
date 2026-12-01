import { describe, expect, it } from "vitest";
import { buildIndex, logDate, logPath, memorySource, moveLinks, parseSchema, planArchive, SchemaError, type Source } from "../src/index.ts";

const SCHEMA = `
project: Test
log: log/YYYY-MM-DD.md
types:
  step:
    source: "roadmap/phase-*.md"
    format: lines
    pattern: '^\\s*- (?<status>⬜|🟡|✅|⛔) (?:(?<id>\\d+(?:\\.\\d+)+) )?(?<title>.+)'
    statuses: { "⬜": to do, "🟡": in progress, "✅": done, "⛔": blocked }
    archive: roadmap/archive/done.md
    status_section: [Status, Stato]
    status_max_kb: 0.1
`;

const PHASE_1 = `# Phase 1 · Website — 🟡

## Steps

- ✅ 1.10 Booking page, see [the plan](../docs/plan.md#prices)
  - ✅ Form
  - ⬜ Calendar
- 🟡 1.2 Payments
  - ✅ Choose the provider
- ✅ Logo without ID

- ⬜ 1.3 Price page

## Status

Online since November.
`;

const ARCHIVE = `# Done steps

Kept here so a phase shows only what is left.

## Phase 1 · Website

- ✅ 1.1 Opening hours
- ✅ 1.9 Contact page
`;

/** A source whose files can be rewritten with the edits of a plan, to apply it and plan again. */
function files(initial: Record<string, string>): { source: Source; apply: (edits: { path: string; after: string }[]) => void; get: (p: string) => string | undefined } {
  const f = { ...initial };
  return { source: memorySource(f), apply: (edits) => edits.forEach((e) => (f[e.path] = e.after)), get: (p) => f[p] };
}

describe("schema keys of the conventions", () => {
  it("reads archive, status section and log, also with the Italian keys", () => {
    const s = parseSchema(SCHEMA);
    expect(s.types.step!.archive).toBe("roadmap/archive/done.md");
    expect(s.types.step!.status_section).toEqual(["Status", "Stato"]);
    expect(s.log).toBe("log/YYYY-MM-DD.md");
    const it = parseSchema(`progetto: P\ndiario: "diario/YYYY-MM-DD.md"\ntipi:\n  fase:\n    fonte: "fasi/*.md"\n    formato: righe\n    modello: '^- (?<stato>.) (?<titolo>.+)'\n    archivio: fasi/archivio.md\n    sezione_stato: Stato\n    stato_max_kb: 1.5\n`);
    expect(it.types.fase).toMatchObject({ archive: "fasi/archivio.md", status_section: ["Stato"], status_max_kb: 1.5 });
    expect(it.log).toBe("diario/YYYY-MM-DD.md");
  });

  it("makes the archive a source of the type, so the archived items stay in the index", () => {
    expect(parseSchema(SCHEMA).types.step!.source).toEqual(["roadmap/phase-*.md", "roadmap/archive/done.md"]);
    // Already covered by a glob: not added twice.
    const s = parseSchema(SCHEMA.replace('"roadmap/phase-*.md"', '["roadmap/phase-*.md", "roadmap/archive/*.md"]'));
    expect(s.types.step!.source).toEqual(["roadmap/phase-*.md", "roadmap/archive/*.md"]);
  });

  it("refuses an archive that is a glob or on a type that is not lines, and a log without the date", () => {
    expect(() => parseSchema(SCHEMA.replace("archive: roadmap/archive/done.md", 'archive: "roadmap/archive/*.md"'))).toThrow(/one file, not a glob/);
    expect(() => parseSchema(`project: P\ntypes:\n  d:\n    source: d.md\n    format: table\n    archive: x.md\n`)).toThrow(/only the lines format/);
    expect(() => parseSchema(SCHEMA.replace("log/YYYY-MM-DD.md", "log/today.md"))).toThrow(SchemaError);
  });

  it("gives the path of the log of a day and the day of a log", () => {
    const s = parseSchema(SCHEMA);
    expect(logPath(s, "2026-11-30")).toBe("log/2026-11-30.md");
    expect(logDate(s, "log/2026-11-30.md")).toBe("2026-11-30");
    expect(logDate(s, "log/notes.md")).toBeNull();
    expect(logDate({ log: "journal/YYYY/MM-DD.md" }, "journal/2026/11-30.md")).toBe("2026-11-30");
    expect(logPath({}, "2026-11-30")).toBeNull();
  });
});

describe("planArchive", () => {
  it("moves the done steps with their sub-items under the title of their phase, in ID order", async () => {
    const repo = files({ "roadmap/phase-1.md": PHASE_1, "roadmap/archive/done.md": ARCHIVE, "docs/plan.md": "# Plan\n" });
    const plan = await planArchive(repo.source, parseSchema(SCHEMA));
    expect(plan.moves.map((m) => [m.id, m.line, m.section])).toEqual([
      ["1.10", 5, "Phase 1 · Website"],
      [null, 10, "Phase 1 · Website"],
    ]);
    repo.apply(plan.edits);
    // A done sub-step of an open step stays with it; the empty line the move doubled goes.
    expect(repo.get("roadmap/phase-1.md")).toBe(`# Phase 1 · Website — 🟡

## Steps

- 🟡 1.2 Payments
  - ✅ Choose the provider

- ⬜ 1.3 Price page

## Status

Online since November.
`);
    expect(repo.get("roadmap/archive/done.md")).toBe(`# Done steps

Kept here so a phase shows only what is left.

## Phase 1 · Website

- ✅ 1.1 Opening hours
- ✅ 1.9 Contact page
- ✅ 1.10 Booking page, see [the plan](../../docs/plan.md#prices)
  - ✅ Form
  - ⬜ Calendar
- ✅ Logo without ID
`);
    expect(plan.emptied).toEqual([]);
    // Applied, there is nothing left to move.
    expect((await planArchive(repo.source, parseSchema(SCHEMA))).moves).toEqual([]);
  });

  it("creates the archive and its sections in the order of the phases, and says which phase has nothing open", async () => {
    const repo = files({
      "roadmap/phase-2.md": "# Phase 2 · Van\n\n- ✅ 2.1 Buy it\n",
      "roadmap/phase-10.md": "# Phase 10 · Later\n\n- ✅ 10.1 Far away\n- ⬜ 10.2 Still open\n",
    });
    const plan = await planArchive(repo.source, parseSchema(SCHEMA), { title: (label) => `${label}: archive` });
    repo.apply(plan.edits);
    expect(repo.get("roadmap/archive/done.md")).toBe("# step: archive\n\n## Phase 2 · Van\n\n- ✅ 2.1 Buy it\n\n## Phase 10 · Later\n\n- ✅ 10.1 Far away\n");
    expect(plan.emptied).toEqual([{ type: "step", path: "roadmap/phase-2.md" }]);
    expect(plan.edits.find((e) => e.path === "roadmap/archive/done.md")!.before).toBeNull();
  });

  it("puts a new section before the sections of later phases, and keeps both texts of a step archived twice", async () => {
    const repo = files({
      "roadmap/phase-1.md": "# Phase 1 · Website\n\n- ✅ 1.1 Opening hours, again\n",
      "roadmap/phase-2.md": "# Phase 2 · Van\n\n- ⬜ 2.2 Paint it\n",
      "roadmap/archive/done.md": "# Done\n\n## Phase 2 · Van\n\n- ✅ 2.1 Buy it\n\n## Notes\n\nFree text.\n",
    });
    repo.apply((await planArchive(repo.source, parseSchema(SCHEMA))).edits);
    expect(repo.get("roadmap/archive/done.md")).toBe("# Done\n\n## Phase 1 · Website\n\n- ✅ 1.1 Opening hours, again\n\n## Phase 2 · Van\n\n- ✅ 2.1 Buy it\n\n## Notes\n\nFree text.\n");
    repo.apply([{ path: "roadmap/phase-1.md", after: "# Phase 1 · Website\n\n- ✅ 1.1 Opening hours, final\n" }]);
    repo.apply((await planArchive(repo.source, parseSchema(SCHEMA))).edits);
    // The newer text goes after the older one, which is not dropped (1.24): the index reads the last as current.
    expect(repo.get("roadmap/archive/done.md")).toContain("## Phase 1 · Website\n\n- ✅ 1.1 Opening hours, again\n- ✅ 1.1 Opening hours, final\n\n## Phase 2");
    // The same text archived again is not written twice.
    repo.apply([{ path: "roadmap/phase-1.md", after: "# Phase 1 · Website\n\n- ✅ 1.1 Opening hours, final\n" }]);
    repo.apply((await planArchive(repo.source, parseSchema(SCHEMA))).edits);
    expect(repo.get("roadmap/archive/done.md")!.match(/final/g)).toHaveLength(1);
  });

  it("never loses content (1.24): two items with one ID, a code block, a section edited by hand", async () => {
    const repo = files({
      "roadmap/phase-1.md": "# Phase 1 · Website\n\n- ✅ 1.5 First thing\n- ✅ 1.5 Second thing\n- ✅ 1.6 With code\n  ```yaml\n  a: 1\n\n  b: 2\n  ```\n- ⬜ 1.7 Open\n",
      "roadmap/archive/done.md":
        "# Done\n\n## Phase 1 · Website\n\nWritten by hand before the list.\n\n- ✅ 1.1 Old\n\n### A note\n\nA paragraph under it.\n\n```\n## not a heading\n```\n\n- ✅ 1.9 Later\n",
    });
    const plan = await planArchive(repo.source, parseSchema(SCHEMA));
    expect(plan.moves.map((m) => m.title)).toEqual(["First thing", "Second thing", "With code"]);
    repo.apply(plan.edits);
    expect(repo.get("roadmap/phase-1.md")).toBe("# Phase 1 · Website\n\n- ⬜ 1.7 Open\n");
    expect(repo.get("roadmap/archive/done.md")).toBe(
      // Each new item right after the one before it by ID; the text written by hand stays as it was.
      "# Done\n\n## Phase 1 · Website\n\nWritten by hand before the list.\n\n- ✅ 1.1 Old\n- ✅ 1.5 First thing\n- ✅ 1.5 Second thing\n- ✅ 1.6 With code\n  ```yaml\n  a: 1\n\n  b: 2\n  ```\n\n### A note\n\nA paragraph under it.\n\n```\n## not a heading\n```\n\n- ✅ 1.9 Later\n",
    );
  });

  it("writes the archive before the files that lose lines, and keeps their line endings", async () => {
    const repo = files({ "roadmap/phase-1.md": "# Phase 1 · Website\r\n\r\n- ✅ 1.1 Done\r\n- ⬜ 1.2 Open\r\n" });
    const plan = await planArchive(repo.source, parseSchema(SCHEMA));
    expect(plan.edits.map((e) => e.path)).toEqual(["roadmap/archive/done.md", "roadmap/phase-1.md"]);
    repo.apply(plan.edits);
    expect(repo.get("roadmap/phase-1.md")).toBe("# Phase 1 · Website\r\n\r\n- ⬜ 1.2 Open\r\n");
    expect(repo.get("roadmap/archive/done.md")).toBe("# step · archive\r\n\r\n## Phase 1 · Website\r\n\r\n- ✅ 1.1 Done\r\n");
  });

  it("reads `./roadmap/archive/done.md` as the archive itself, which is never archived", async () => {
    const schema = parseSchema(SCHEMA.replace("archive: roadmap/archive/done.md", "archive: ./roadmap//archive/done.md").replace('"roadmap/phase-*.md"', '"roadmap/**/*.md"'));
    expect(schema.types.step!.archive).toBe("roadmap/archive/done.md");
    expect((await planArchive(memorySource({ "roadmap/archive/done.md": ARCHIVE }), schema)).moves).toEqual([]);
  });

  it("does nothing for a type without archive", async () => {
    const schema = parseSchema(SCHEMA.replace("    archive: roadmap/archive/done.md\n", ""));
    expect(await planArchive(memorySource({ "roadmap/phase-1.md": PHASE_1 }), schema)).toEqual({ moves: [], emptied: [], edits: [] });
  });

  it("keeps relative links pointing to the same file", () => {
    expect(moveLinks("see [a](../docs/a.md#x) and [b](https://x.org) and [c](#here)", "roadmap", "roadmap/archive")).toBe(
      "see [a](../../docs/a.md#x) and [b](https://x.org) and [c](#here)",
    );
    expect(moveLinks("[up](phase-2.md)", "roadmap", "roadmap/archive")).toBe("[up](../phase-2.md)");
  });
});

describe("diagnostics of the conventions", () => {
  it("reports done steps outside the archive and a Status section too long, and keeps the phase of archived steps", async () => {
    const schema = parseSchema(SCHEMA);
    const long = PHASE_1.replace("Online since November.", "Online since November. ".repeat(10));
    const ix = await buildIndex(memorySource({ "roadmap/phase-1.md": long, "roadmap/archive/done.md": ARCHIVE }), schema);
    const of = (code: string) => ix.diagnostics.filter((d) => d.code === code);
    expect(of("done-outside-archive")).toMatchObject([{ path: "roadmap/phase-1.md", line: 5, params: { count: 2, items: "1.10, 10", archive: "roadmap/archive/done.md" } }]);
    expect(of("status-section-long")).toMatchObject([{ path: "roadmap/phase-1.md", line: 14, params: { heading: "Status", max: 0.1 } }]);
    expect(ix.items.find((o) => o.id === "1.1")!.home).toBe("roadmap/phase-1.md");
    // The archive itself is not a phase: what is done there stays there.
    expect(of("done-outside-archive").some((d) => d.path === "roadmap/archive/done.md")).toBe(false);
  });

  it("makes a done item outside the archive a problem only where the hook moves it by itself (D43)", async () => {
    const level = async (text: string) => (await buildIndex(memorySource({ "roadmap/phase-1.md": PHASE_1 }), parseSchema(text))).diagnostics.find((d) => d.code === "done-outside-archive")?.level;
    expect(await level(SCHEMA)).toBe("info");
    expect(await level(SCHEMA.replace("    archive: roadmap/archive/done.md\n", "    archive: roadmap/archive/done.md\n    auto_archive: true\n"))).toBe("warning");
    expect(() => parseSchema(SCHEMA.replace("    archive: roadmap/archive/done.md\n", "    auto_archive: true\n"))).toThrow(/auto_archive: needs an archive/);
  });
});

describe("moveLinks, the other ways to write a link", () => {
  it("keeps a title, angle brackets and encoded spaces, and leaves inline code alone", () => {
    expect(moveLinks('[a](../docs/a.md "The plan")', "roadmap", "roadmap/archive")).toBe('[a](../../docs/a.md "The plan")');
    expect(moveLinks("[a](<../docs/my plan.md>)", "roadmap", "roadmap/archive")).toBe("[a](<../../docs/my plan.md>)");
    expect(moveLinks("[a](../docs/my%20plan.md#x)", "roadmap", "roadmap/archive")).toBe("[a](../../docs/my%20plan.md#x)");
    expect(moveLinks("see `[a](../docs/a.md)` and [b](../docs/b.md)", "roadmap", "roadmap/archive")).toBe("see `[a](../docs/a.md)` and [b](../../docs/b.md)");
  });
});

describe("moveLinks, images inside links and reference definitions (1.28)", () => {
  it("rewrites both targets of a linked image, and a definition", () => {
    expect(moveLinks("[![logo](../img/l.png)](../docs/b.md)", "roadmap", "roadmap/archive")).toBe("[![logo](../../img/l.png)](../../docs/b.md)");
    expect(moveLinks('[plan]: ../docs/plan.md "The plan"', "roadmap", "roadmap/archive")).toBe('[plan]: ../../docs/plan.md "The plan"');
    expect(moveLinks("[site]: https://x.org", "roadmap", "roadmap/archive")).toBe("[site]: https://x.org");
  });
});

describe("the archive never overwritten, never turned into code (1.28)", () => {
  it("reads an archive that the schema's exclude hides from the list, instead of writing it anew", async () => {
    const schema = parseSchema(SCHEMA.replace("project: Test", 'project: Test\nexclude: ["roadmap/archive/**"]'));
    const files: Record<string, string> = { "roadmap/phase-1.md": "# Phase 1 · Website\n\n- ✅ 1.2 New\n", "roadmap/archive/done.md": ARCHIVE };
    const hidden = { list: async () => ["roadmap/phase-1.md"], read: memorySource(files).read };
    const plan = await planArchive(hidden, schema);
    expect(plan.edits.find((e) => e.path === "roadmap/archive/done.md")!.after).toContain("- ✅ 1.1 Opening hours\n- ✅ 1.2 New\n- ✅ 1.9 Contact page");
  });

  it("takes off the indentation of an item nested under a plain bullet", async () => {
    const repo = files({ "roadmap/phase-1.md": "# Phase 1 · Website\n\n- Backend\n    - ✅ 1.1 Done\n      - ⬜ Left open\n- ⬜ 1.2 Open\n" });
    const plan = await planArchive(repo.source, parseSchema(SCHEMA));
    repo.apply(plan.edits);
    expect(repo.get("roadmap/archive/done.md")).toContain("## Phase 1 · Website\n\n- ✅ 1.1 Done\n  - ⬜ Left open\n");
    expect(plan.openInside).toEqual([{ id: "1.1", title: "Done", open: 1 }]);
  });

  it("moves nothing from a file it cannot parse", async () => {
    const repo = files({ "roadmap/phase-1.md": `# Phase 1\n\n- ✅ 1.1 Done\n${">".repeat(20000)}\n` });
    expect((await planArchive(repo.source, parseSchema(SCHEMA))).moves).toEqual([]);
  });
});
