import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildIndex,
  citedMirrorFiles,
  isClosed,
  kindOf,
  memorySource,
  MIRROR_MAX_BODY,
  mirrorMarkdown,
  mirrorPath,
  parseMirrorInput,
  parseSchema,
  planMirror,
  proposeSchema,
  staleMirrors,
  type MirrorRecord,
} from "../src/index.ts";
import { localSource } from "../src/local-source.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

const issue = (over: Partial<MirrorRecord> = {}): MirrorRecord => ({ id: "WEB-12", title: "Online booking", status: "In Progress", owner: "Luca", due: "2026-12-10", url: "https://linear.app/x/issue/WEB-12", ...over });

describe("the file of a record", () => {
  it("has the fields in the front matter, a line that says where it comes from, the title and the body", () => {
    const md = mirrorMarkdown("linear", issue({ body: "Pick a slot.", fields: { priority: "High", labels: ["website"], empty: "" } }), "2026-11-28");
    expect(md).toBe(
      [
        "---",
        "id: WEB-12",
        "title: Online booking",
        "status: In Progress",
        "owner: Luca",
        "due: 2026-12-10",
        "url: https://linear.app/x/issue/WEB-12",
        "mirrored: 2026-11-28",
        "priority: High",
        "labels:",
        "  - website",
        "---",
        "<!-- Mirror of linear, written by `plancia mirror linear`: change it in linear, not here. -->",
        "",
        "# Online booking",
        "",
        "Pick a slot.",
        "",
      ].join("\n"),
    );
  });

  it("is read by a file-per-record type like any other: ID, status, owner, due date", async () => {
    const schema = parseSchema(`project: P\ntypes:\n  issue: { source: ".plancia/mirror/linear/*.md", format: file-per-record, role: task }\nstatus_words: { in_progress: [In Review] }\n`);
    const files = {
      [mirrorPath("linear", issue())]: mirrorMarkdown("linear", issue(), "2026-11-28"),
      [mirrorPath("linear", issue({ id: "WEB-15", status: "In Review" }))]: mirrorMarkdown("linear", issue({ id: "WEB-15", status: "In Review" }), "2026-11-28"),
    };
    const ix = await buildIndex(memorySource(files), schema);
    expect(ix.items.map((i) => [i.key, i.status, kindOf(i), i.fields.owner, i.fields.due])).toEqual([
      ["issue:WEB-12", "In Progress", "inProgress", "Luca", "2026-12-10"],
      ["issue:WEB-15", "In Review", "inProgress", "Luca", "2026-12-10"],
    ]);
  });

  it("is named after the ID; pages of text go in pages/", () => {
    expect(mirrorPath("linear", { id: "WEB-12" })).toBe(".plancia/mirror/linear/WEB-12.md");
    expect(mirrorPath("notion", { id: "1f2e3d4c-5b6a", kind: "page" })).toBe(".plancia/mirror/notion/pages/1f2e3d4c-5b6a.md");
    expect(mirrorPath("x", { id: "a/b c" })).toBe(".plancia/mirror/x/a-b-c.md");
  });

  it("cuts a long body and says where the rest is", () => {
    const md = mirrorMarkdown("notion", issue({ body: "word ".repeat(MIRROR_MAX_BODY) }), "2026-11-28");
    expect(md.length).toBeLessThan(MIRROR_MAX_BODY + 600);
    expect(md).toContain("[…] (cut here: the full text is in notion, https://linear.app/x/issue/WEB-12)");
  });

  it("leaves status, owner and due date out of a page", () => {
    const md = mirrorMarkdown("notion", issue({ kind: "page" }), "2026-11-28");
    expect(md).not.toMatch(/^status:|^owner:|^due:/m);
  });
});

describe("the records the agent hands over", () => {
  it("takes a list or { scope, items }, and keeps other fields of the tool", () => {
    const r = parseMirrorInput({ scope: "team WEB", items: [{ id: "WEB-1", title: "A", priority: "High", fields: { project: "Site" } }] });
    expect(r).toMatchObject({ scope: "team WEB", errors: [], records: [{ id: "WEB-1", title: "A", kind: "item", fields: { priority: "High", project: "Site" } }] });
    expect(parseMirrorInput([{ id: 7, title: "B" }]).records[0]?.id).toBe("7");
  });

  it("says what is wrong instead of guessing", () => {
    expect(parseMirrorInput({ nope: 1 }).errors).toHaveLength(1);
    expect(parseMirrorInput([{ title: "no id" }, { id: "A-1" }, { id: "A-2", title: "x", due: "next week" }, { id: "A-3", title: "x", kind: "task" }]).errors).toEqual([
      "record 1: no id",
      "A-1: no title",
      'A-2: due is YYYY-MM-DD, not "next week"',
      'A-3: kind is "item" or "page"',
    ]);
  });
});

describe("a refresh", () => {
  const first = planMirror("linear", [issue(), issue({ id: "WEB-14", title: "Opening hours", status: "Done" })], new Map(), { date: "2026-11-28", scope: "team WEB" });
  const files = new Map(first.edits.map((e) => [e.path, e.after]));

  it("writes one file per record and the meta file", () => {
    expect(first.edits.map((e) => e.path)).toEqual([".plancia/mirror/linear/WEB-12.md", ".plancia/mirror/linear/WEB-14.md", ".plancia/mirror/linear.json"]);
    expect(JSON.parse(files.get(".plancia/mirror/linear.json")!)).toEqual({ tool: "linear", refreshed: "2026-11-28", scope: "team WEB", items: 2, pages: 0 });
  });

  it("does not rewrite a record that did not change, so its mirrored date stays", () => {
    const again = planMirror("linear", [issue(), issue({ id: "WEB-14", title: "Opening hours", status: "Done" })], files, { date: "2026-12-01", scope: "team WEB" });
    expect(again.unchanged).toBe(2);
    expect(again.edits.map((e) => e.path)).toEqual([".plancia/mirror/linear.json"]);
  });

  it("rewrites a record that changed, with the date of this refresh", () => {
    const again = planMirror("linear", [issue({ status: "Done" }), issue({ id: "WEB-14", title: "Opening hours", status: "Done" })], files, { date: "2026-12-01" });
    expect(again.edits[0]).toMatchObject({ path: ".plancia/mirror/linear/WEB-12.md" });
    expect(again.edits[0]!.after).toContain("status: Done\n");
    expect(again.edits[0]!.after).toContain("mirrored: 2026-12-01\n");
  });

  it("removes what the tool no longer returns, unless the repo cites it", () => {
    const withOld = new Map([...files, [".plancia/mirror/linear/WEB-3.md", "x"], [".plancia/mirror/linear/WEB-4.md", "x"]]);
    const again = planMirror("linear", [issue()], withOld, { date: "2026-12-01", cited: (p) => p.endsWith("WEB-3.md") });
    expect(again.removed).toEqual([".plancia/mirror/linear/WEB-14.md", ".plancia/mirror/linear/WEB-4.md"]);
    expect(again.kept).toEqual([".plancia/mirror/linear/WEB-3.md"]);
  });

  it("writes nothing when the read returned nothing, or two records would share a file", () => {
    expect(planMirror("linear", [], files, { date: "2026-12-01" }).invalid[0]).toMatch(/^no records: the 2 files of the mirror would all go/);
    const twice = planMirror("linear", [issue(), issue({ title: "again" })], new Map(), { date: "2026-12-01" });
    expect(twice.invalid).toEqual(["WEB-12 and WEB-12 would both be .plancia/mirror/linear/WEB-12.md"]);
    expect(twice.edits).toEqual([]);
    expect(planMirror("Linear App", [issue()], new Map(), { date: "2026-12-01" }).invalid).toHaveLength(1);
  });
});

describe("how old a mirror is", () => {
  it("reports the mirrors not refreshed for 14 days or more, oldest first", () => {
    const meta = (tool: string, refreshed: string) => ({ path: `.plancia/mirror/${tool}.json`, content: JSON.stringify({ tool, refreshed }) });
    expect(staleMirrors([meta("linear", "2026-11-28"), meta("notion", "2026-11-10"), meta("github", "2026-10-01"), { path: "x.json", content: "{" }], "2026-12-01")).toEqual([
      { tool: "github", refreshed: "2026-10-01", days: 61 },
      { tool: "notion", refreshed: "2026-11-10", days: 21 },
    ]);
  });
});

describe("the mirrors of the demo", async () => {
  const schema = parseSchema(await localSource(DEMO).read(".plancia/schema.yaml"));
  const ix = await buildIndex(localSource(DEMO), schema);

  it("are items with the tool's own status words, and pages of text are documents", () => {
    const issues = ix.items.filter((i) => i.type === "issue");
    expect(issues.map((i) => [i.id, kindOf(i)])).toEqual([
      ["WEB-12", "inProgress"],
      ["WEB-14", "done"],
      ["WEB-15", "inProgress"],
      ["WEB-17", "todo"],
      ["WEB-9", "done"],
    ]);
    expect(ix.items.filter((i) => i.type === "event" && !isClosed(i)).map((i) => i.id)).toEqual(["EV-3"]);
    const page = ix.documents.find((d) => d.path.startsWith(".plancia/mirror/notion/pages/"));
    expect(page).toMatchObject({ type: null, title: "Workshop handbook" });
    expect(ix.items.some((i) => i.path === page!.path)).toBe(false);
  });

  it("are linked to the rest: the README cites WEB-12 and EV-3", () => {
    const from = (key: string) => ix.relations.filter((r) => r.to === key && r.kind === "cites").map((r) => r.path);
    expect(from("issue:WEB-12")).toEqual([".plancia/mirror/notion/pages/1f2e3d4c5b6a47980a1b2c3d4e5f6a7b.md", "README.md"]);
    expect(from("event:EV-3")).toEqual(["README.md"]);
  });

  it("keep on a refresh what the repo cites from outside the mirror", () => {
    expect([...citedMirrorFiles(ix, "linear")]).toEqual([".plancia/mirror/linear/WEB-12.md"]);
    expect([...citedMirrorFiles(ix, "notion")]).toEqual([".plancia/mirror/notion/EV-3.md"]);
  });

  it("are proposed by init as one type per tool, named after it, with their IDs citable", async () => {
    const p = await proposeSchema(localSource(DEMO), "Aurora");
    const parsed = parseSchema(p.yaml);
    expect(parsed.types.linear).toMatchObject({ source: [".plancia/mirror/linear/*.md"], format: "file-per-record" });
    expect(parsed.types.notion).toMatchObject({ source: [".plancia/mirror/notion/*.md"], format: "file-per-record" });
    expect(Object.values(parsed.types).some((t) => JSON.stringify(t.source).includes("pages"))).toBe(false);
    expect(parsed.citable_ids).toContain("WEB");
    expect(parsed.exclude).toContain(".plancia/inbox/**");
    expect(parsed.exclude).not.toContain(".plancia/**");
  });
});

describe("text written in another tool", () => {
  it("does not make problems in this repo: unknown IDs and broken links in a mirror are quiet", async () => {
    const schema = parseSchema(`project: P\ncitable_ids: '\\b(T\\d+)\\b'\ntypes:\n  task: { source: todo.md, format: lines, pattern: '^- \\[(?<status>.)\\] (?<id>T\\d+) (?<title>.+)$' }\n`);
    const ix = await buildIndex(
      memorySource({
        "todo.md": "- [ ] T1 Something\n",
        ".plancia/mirror/notion/pages/abc.md": "---\nid: abc\ntitle: Notes\n---\n# Notes\n\nSee T9 and [the spec](spec.md).\n",
      }),
      schema,
    );
    expect(ix.diagnostics.filter((d) => d.level !== "info")).toEqual([]);
  });
});
