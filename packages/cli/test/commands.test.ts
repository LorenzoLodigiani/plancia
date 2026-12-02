import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildIndex, parseSchema, planArchive, planIds, pruner, type Index, type Schema } from "@plancia/core";
import { localSource } from "@plancia/core/local";
import type { ItemChange } from "@plancia/core";
import { TEXT } from "../src/text.ts";

const TEXT_EN = TEXT.en;
import { idsText, archiveText, changelogText, check, transition, find, impact, impactText, map, radius, readJson, resolveRef, show, today } from "../src/commands.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");
const NOW = new Date("2026-11-27T10:00:00Z");

let ix: Index;
let schema: Schema;
const file = (p: string) => readFile(path.join(DEMO, p), "utf8");

beforeAll(async () => {
  schema = parseSchema(await file(".plancia/schema.yaml"));
  ix = await buildIndex(localSource(DEMO, pruner(schema)), schema);
});

describe("resolveRef", () => {
  it("finds an item by ID whatever the case, a document by path, and an ID that is only cited", () => {
    expect(resolveRef(ix, "t1")).toMatchObject({ kind: "item", items: [{ key: "task:T1" }] });
    expect(resolveRef(ix, "work/todo.md")).toMatchObject({ kind: "document", key: "doc:work/todo.md" });
    expect(resolveRef(ix, "T15")).toEqual({ kind: "unresolved", key: "id:T15" });
    expect(resolveRef(ix, "Z99")).toBeNull();
  });

  it("leads an ID to its current row, not to the superseded one", () => {
    const r = resolveRef(ix, "D5");
    expect(r).toMatchObject({ kind: "item", items: [{ status: "open" }] });
    expect(r?.kind === "item" && r.items).toHaveLength(1);
  });
});

describe("today", () => {
  it("lists what is due, what blocks and what is to decide, with file and line", () => {
    const text = today(ix, { now: NOW, days: 14 });
    expect(text).toContain("Due within 14 days (3, 0 overdue)");
    expect(text).toMatch(/T1\s+in 4d\s+Buy the van — Marta\s+work\/todo\.md:7/);
    // An issue mirrored from Linear is a task like the others.
    expect(text).toMatch(/WEB-15\s+in 8d\s+Price list page — Marta\s+\.plancia\/mirror\/linear\/WEB-15\.md:1/);
    expect(text).toContain("Blocked tasks and open blockers (3)");
    expect(text).toContain("Decisions to take (2)");
    // A closed task is not due.
    expect(text).not.toContain("T4");
  });

  it("with the schema, says where each phase stands and what is blocked in it; --all cuts no list", () => {
    const text = today(ix, { now: NOW, schema });
    expect(text).toContain("Under way, file by file: Product step (2)");
    expect(text).toMatch(/🟡 Phase 1 .* · 2\/5 · next 1\.2 · blocked: Online payments: waiting on D3 {2}product\/phase-1\.md/);
    // A file per record (a mirrored event) is a record, not a phase.
    expect(text).not.toContain("Event");
    expect(today(ix, { now: NOW })).not.toContain("file by file");
    const many: Index = { ...ix, items: [...ix.items, ...Array.from({ length: 15 }, (_, i) => ({ ...ix.items.find((o) => o.id === "T1")!, key: `task:X${i}`, id: `X${i}` }))] };
    expect(today(many, { now: NOW })).toContain("more (--all)");
    expect(today(many, { now: NOW, all: true })).not.toContain("more (--all)");
  });

  it("names the mirrors of outside tools that have not been refreshed for a while", () => {
    const text = today(ix, { now: NOW, mirrors: [{ tool: "linear", refreshed: "2026-11-01", days: 26 }] });
    expect(text).toContain("Mirrors not refreshed for 14 days or more (1): refresh them from their tool (plancia mirror <tool>)");
    expect(text).toMatch(/linear\s+refreshed 2026-11-01, 26 days ago/);
    expect(today(ix, { now: NOW })).not.toContain("Mirrors");
  });

  it("keeps only one owner's tasks when asked, and shows the notes left in the inbox first", () => {
    const text = today(ix, { now: NOW, owner: "luca", inbox: [{ path: ".plancia/inbox/2026-11-27-note.md", text: "Review section 3 after the call" }] });
    expect(text).not.toContain("Buy the van");
    expect(text.indexOf("Notes for you")).toBeLessThan(text.indexOf("Blocked"));
    expect(text).toContain("Review section 3 after the call");
  });
});

describe("show and radius", () => {
  it("shows an item with its fields, its sub-lines and who cites it", () => {
    const text = show(ix, "T1", () => ["", "", "", "", "", "", "- [~] **T1 · Buy the van**", "  - [ ] Three quotes", "  - [x] Budget approved"]);
    expect(text).toContain("T1 · task · in progress · work/todo.md:7–9");
    expect(text).toContain("owner: Marta · due: 2026-12-01");
    expect(text).toContain("  |   - [ ] Three quotes");
    expect(text).toContain("Cites: D2");
    expect(text).toMatch(/Cited 5 times in 5 files/);
  });

  it("shows the history of an item, with what each version brought", () => {
    const text = show(ix, "D5", () => undefined, "en");
    expect(text).toContain("History (2 versions, oldest first):");
    expect(text).toMatch(/2026-10-15 taken +Closed on Mondays {2}work\/decisions\.md:9\n/);
    expect(text).toMatch(/Open again on Mondays\? .* · brings S2 {2}← this/);
  });

  it("finds a version that is only history by its ID", () => {
    const text = show(ix, "S1", () => undefined, "en");
    expect(text).toContain("S1 · source · superseded");
    expect(text).toMatch(/Regional cycling survey 2026 .*← current/);
  });

  it("says where an ID that matches no item is cited", () => {
    expect(show(ix, "T15", () => undefined)).toContain("log/2026-11-10.md:8");
  });

  it("lists every place that cites a decision", () => {
    const text = radius(ix, "D2");
    expect(text).toContain("cited 5 times in 5 files");
    expect(text).toContain("work/todo.md:7  task T1 Buy the van");
  });
});

describe("find", () => {
  it("lists a type as a table, with the fields asked for", () => {
    const text = find(ix, "customer", { fields: ["Next step"] });
    expect(text.split("\n")[1]).toBe("id | status | title | next_step | where");
    expect(text).toContain("central-cafe | quote | Central Café | Send the quote for the delivery bikes (T1) | contacts/customers.md:16");
  });

  it("filters with the same rule as the views, and can leave out the closed ones", () => {
    expect(find(ix, "task", { where: "owner~luca" }).split("\n")[0]).toBe("3 tasks where owner~luca");
    expect(find(ix, "task", { open: true })).not.toContain("| done |");
    expect(find(ix, undefined)).toContain("task (4)");
    expect(find(ix, "invoice")).toContain('No items of type "invoice"');
  });

  it("filters on the title it shows, and names the fields when the one asked for does not exist", () => {
    expect(find(ix, "customer", { where: "title~café" })).toContain("central-cafe");
    const text = find(ix, "task", { where: "assignee~luca" });
    expect(text).toMatch(/^No task has the field "assignee"\. Fields: status, title, .*owner/);
    expect(find(ix, "task", { where: "owner~nobody" })).toBe("No task matches.");
  });
});

describe("check", () => {
  it("counts the problems apart from the notes", () => {
    const r = check(ix);
    // 1.1 left in its phase is a note: the demo's archive is moved by hand.
    expect(r.problems).toBe(3);
    expect(r.text.split("\n")[0]).toBe("3 problems, 7 notes · 41 items, 26 documents");
    expect(check(ix, { file: "README.md" })).toMatchObject({ problems: 1 });
  });
});

describe("map", () => {
  it("gives the cost of the repo by area and of its heaviest documents", () => {
    const text = map(ix);
    expect(text).toMatch(/^Aurora Bike Workshop: 26 documents/);
    expect(text).toMatch(/work\s+3 docs/);
  });
});

describe("impact", () => {
  it("says who cites an item whose status changed since the last commit", async () => {
    // At the last commit D2 was still open: now it is taken.
    const before = (await file("work/decisions.md")).replace("## Decisions open", "## Decisions open\n\n| ID | Decision | Due |\n|---|---|---|\n| D2 | Van for home pick-up | |\n");
    const i = impact(ix, schema, "work/decisions.md", before);
    const d2 = i.changes.find((c) => c.id === "D2");
    expect(d2).toMatchObject({ before: "open", after: "taken", removed: false });
    const text = impactText("work/decisions.md", i);
    expect(text).toContain('D2 (decision) went from "open" to "taken"');
    expect(text).toContain("work/todo.md:7");
  });

  it("says when an item that is still cited has disappeared", async () => {
    const before = `${await file("work/todo.md")}\n- [ ] **T15 · Order the tyres** — owner: Luca\n`;
    const i = impact(ix, schema, "work/todo.md", before);
    expect(i.changes).toMatchObject([{ id: "T15", removed: true }]);
    expect(impactText("work/todo.md", i)).toContain("T15 (task) is no longer in work/todo.md nor anywhere else. It is cited in 1 place outside this file: log/2026-11-10.md:8");
  });

  it("reports the citations of the file that lead nowhere, and stays silent when there is nothing", async () => {
    const log = impact(ix, schema, "log/2026-11-10.md", await file("log/2026-11-10.md"));
    expect(log.unresolved).toEqual([{ id: "T15", line: 8 }]);
    expect(impactText("log/2026-11-10.md", log)).toContain("cites 1 ID that matches no item: T15 (line 8)");
    const quiet = impact(ix, schema, "work/incidents.md", await file("work/incidents.md"));
    expect(impactText("work/incidents.md", quiet)).toBe("");
  });

  it("has nothing to compare for a new file", () => {
    expect(impact(ix, schema, "work/incidents.md", null).changes).toEqual([]);
  });
});

describe("read", () => {
  it("gives tools the schema, the files of every type, the items with their fields and the diagnostics", () => {
    const r = JSON.parse(readJson(ix, schema, "it")) as {
      schema: { types: Record<string, { format: string }> };
      files: Record<string, string[]>;
      items: { type: string; id: string | null; title: string; status: string | null; kind: string | null; fields: Record<string, unknown>; path: string; line: number; superseded: boolean; elsewhere: { path: string }[] }[];
      diagnostics: { code: string; message: string }[];
    };
    expect(r.schema.types.task!.format).toBe("lines");
    expect(r.files.source).toEqual(["sources/S1-bike-shop-market-2025.md", "sources/S2-regional-cycling-survey-2026.md"]);
    expect(r.items).toHaveLength(41);
    expect(r.items.find((o) => o.id === "T1")).toMatchObject({ type: "task", status: "in progress", kind: "inProgress", path: "work/todo.md", line: 7, fields: { owner: "Marta" } });
    expect(r.items.find((o) => o.id === "S1")).toMatchObject({ superseded: true, kind: "done" });
    expect(r.items.find((o) => o.title.startsWith("Giulia Bianchi"))!.elsewhere).toMatchObject([{ path: "contacts/sponsors.md" }]);
    expect(r.diagnostics.find((d) => d.code === "broken-link")!.message).toContain("non esiste");
  });
});

describe("in Italian", () => {
  it("says the same things, with the same IDs and places", () => {
    const en = today(ix, { now: NOW });
    const it_ = today(ix, { now: NOW, lang: "it" });
    expect(it_).toContain("Decisioni da prendere");
    expect(it_).not.toContain("Decisions to take");
    const ids = (s: string) => [...s.matchAll(/\b[A-Z]\d+\b/g)].map((m) => m[0]);
    expect(ids(it_)).toEqual(ids(en));
    expect(radius(ix, "Z99", 30, "it")).toBe("Z99: nessun elemento, documento o ID citato con questo nome");
    expect(check(ix, { lang: "it" }).text).toMatch(/^\d+ problem[ai], \d+ not[ae]/);
  });
});

describe("archive", () => {
  it("says which done steps leave their phase for the archive, and that --write moves them", async () => {
    const plan = await planArchive(localSource(DEMO, pruner(schema)), schema);
    expect(plan.moves.map((m) => [m.id, m.from, m.to, m.section])).toEqual([["1.1", "product/phase-1.md", "product/done.md", "Phase 1 · Website and bookings"]]);
    expect(archiveText(plan, schema, false).split("\n")).toEqual([
      "To archive (1 item):",
      "  1.1    Page with opening hours (T4)  product/phase-1.md:5 → product/done.md",
      "plancia archive --write moves them.",
    ]);
    expect(archiveText({ moves: [], emptied: [], edits: [] }, schema, false, "it")).toBe("Niente da archiviare: nessun elemento fatto fuori dal suo archivio.");
    const emptied = archiveText({ ...plan, emptied: [{ type: "product-step", path: "product/phase-1.md" }] }, schema, true);
    expect(emptied).toContain('product/phase-1.md has nothing open left: rewrite its "Status" section, and its row in the index unless a rollup writes it.');
    // The indexer reports the same step, so `check` fails until it is moved.
    expect(ix.diagnostics.find((d) => d.code === "done-outside-archive")).toMatchObject({ path: "product/phase-1.md", line: 5 });
  });
});

describe("changelog", () => {
  it("prints one block per day, newest first, the undated last, in the reader's language", () => {
    const entry = (id: string, title: string, date: string | null) => ({ key: `task:${id}`, type: "task", role: "task" as const, id, title, date, sha: null, group: null });
    const entries = [entry("T3", "Wheel truing stand", "2026-11-20"), entry("T1", "**Price list** for repairs", "2026-11-20"), entry("T2", "New sign", null)];
    expect(changelogText("Aurora Bike Workshop", entries).split("\n")).toEqual([
      "Aurora Bike Workshop: 3 items closed, newest first",
      "",
      "2026-11-20",
      "  T3  Wheel truing stand",
      "  T1  Price list for repairs",
      "",
      "No date (not committed yet, or closed before the history tells)",
      "  T2  New sign",
    ]);
    expect(changelogText("Aurora Bike Workshop", [], { since: "2026-11-01", lang: "it" })).toBe("Niente di chiuso dal 2026-11-01: nessuna task fatta e nessuna decisione presa.");
  });
});

describe("changes by others", () => {
  const change = (over: Partial<ItemChange> = {}): ItemChange => ({
    type: "decision", id: "D3", title: "Second workshop: North", before: "open", after: "taken", added: false, removed: false,
    sha: "abc", author: "Marta", date: "2026-11-27T09:00:00Z", message: "D3 taken", pulled: false, ...over,
  });

  it("warns when the edit touches an item that cites something another person changed", async () => {
    const now = await file("work/todo.md");
    // T3 had another due date at the last commit: this edit touched it.
    const before = now.replace("due: 2027-03-01", "due: 2027-02-01");
    const i = impact(ix, schema, "work/todo.md", before, [change()]);
    expect(i.others.map((o) => [o.item, o.cited])).toEqual([["T3", "D3"]]);
    expect(impactText("work/todo.md", i, 8, "en", NOW)).toContain(
      "T3 cites D3, changed today by Marta (open → taken), not pulled yet: git pull first. Check that T3 still holds before you commit.",
    );
    // Untouched items, and new items cited, say nothing.
    expect(impact(ix, schema, "work/todo.md", now, [change()]).others).toEqual([]);
    expect(impact(ix, schema, "work/todo.md", before, [change({ added: true, before: null })]).others).toEqual([]);
  });

  it("lists in today what others changed since yesterday, one line per item", () => {
    const changes = [change({ pulled: true }), change({ date: "2026-11-26T18:00:00Z", after: "open", before: null, added: true }), change({ id: "T9", type: "task", date: "2026-11-20T10:00:00Z" })];
    const text = today(ix, { now: NOW, changes, lang: "it" });
    expect(text).toContain("Cambiati da altri da ieri (1)\n  D3     open → taken           Marta · oggi  Second workshop: North");
    expect(transition(change({ added: true }), TEXT_EN)).toBe("new");
  });
});

describe("today on the local day, without superseded versions", () => {
  const SCHEMA = `project: T
types:
  task:
    source: todo.md
    format: lines
    pattern: '^- \\[(?<status>.)\\] (?<id>T\\d+) (?<title>.+?) · due: (?<due>\\S+)$'
    statuses: { " ": to do, "x": done }
  decision:
    source: decisions.md
    format: table
    id: 'D\\d+'
    sections: { "Decisions taken": taken, "Decisions open": open }
`;
  const DECISIONS = "# Decisions\n\n## Decisions taken\n\n| ID | Decision | Supersedes |\n|---|---|---|\n| D2 | North | D1 |\n\n## Decisions open\n\n| ID | Decision |\n|---|---|\n| D1 | North or South? |\n| D3 | Open on Mondays? |\n";

  it("does not count a decision that a newer one replaced as to decide", async () => {
    const { memorySource } = await import("@plancia/core");
    const small = await buildIndex(memorySource({ "decisions.md": DECISIONS, "todo.md": "- [ ] T1 Van · due: 2026-12-02\n" }), parseSchema(SCHEMA));
    const text = today(small, { now: new Date("2026-12-01T10:00:00Z") });
    expect(text).toContain("Decisions to take (1)");
    expect(text).toMatch(/D3\s+open/);
    expect(text).not.toMatch(/D1\s+open/);
    expect(small.summary?.openDecisions).toBe(1);
  });

  it("counts days on the local clock, as the session start does", async () => {
    const { memorySource } = await import("@plancia/core");
    const small = await buildIndex(memorySource({ "decisions.md": DECISIONS, "todo.md": "- [ ] T1 Van · due: 2026-12-02\n" }), parseSchema(SCHEMA));
    const tz = process.env.TZ;
    try {
      process.env.TZ = "Pacific/Kiritimati"; // UTC+14: at 11:00 UTC on 1 December it is already 2 December
      const text = today(small, { now: new Date("2026-12-01T11:00:00Z") });
      expect(text.split("\n")[0]).toBe("T · 2026-12-02");
      expect(text).toMatch(/T1\s+today/);
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});

describe("ids", () => {
  it("lists the IDs to add on the demo, with what keeps none and how to write them", async () => {
    const schema = parseSchema(await readFile(path.join(DEMO, ".plancia/schema.yaml"), "utf8"));
    const plan = await planIds(localSource(DEMO, pruner(schema)), schema);
    const text = idsText(plan, false, "en");
    expect(text.split("\n")[0]).toBe("IDs to add (5 IDs):");
    expect(text).toContain("  1.3     product/phase-1.md:9  Price page, after D1");
    expect(text).toContain("2 sub-items stay part of their items, without an ID of their own.");
    expect(text.endsWith("plancia ids --write adds them, after the person's yes.")).toBe(true);
    expect(idsText({ proposals: [], left: [], nested: 0, others: [], edits: [] }, false, "it")).toBe("Ogni elemento ha un ID.");
  });
});
