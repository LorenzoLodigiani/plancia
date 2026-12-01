import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { itemChanges, itemPaths, parseSchema, type CommitChange } from "../src/index.ts";
import { recentChanges } from "../src/git.ts";

const SCHEMA = parseSchema(`
project: Bakery
types:
  task:
    source: todo.md
    format: lines
    pattern: '^- \\[(?<status>.)\\] (?<id>T\\d+) (?<title>.+?)(?: · due: (?<due>\\S+))?$'
    statuses: { " ": to do, "x": done }
  step:
    source: plan/phase-*.md
    archive: plan/done.md
    format: lines
    pattern: '^- (?<status>⬜|✅) (?<id>\\d+\\.\\d+) (?<title>.+)$'
  decision:
    source: decisions.md
    format: table
    id: 'D\\d+'
    sections: { "Decisions taken": taken, "Decisions open": open }
  log:
    source: "log/*.md"
    format: document
`);

const decisions = (taken: string[], open: string[]) =>
  ["# Decisions", "", "## Decisions taken", "", "| ID | Decision |", "|---|---|", ...taken, "", "## Decisions open", "", "| ID | Question |", "|---|---|", ...open, ""].join("\n");

const commit = (files: CommitChange["files"], over: Partial<CommitChange> = {}): CommitChange => ({
  sha: "c1", author: "Marta", date: "2026-12-01T10:00:00+01:00", message: "m", pulled: true, files, ...over,
});

describe("itemChanges", () => {
  it("reads a decision moving from open to taken as a change of status, whatever the table", () => {
    const c = commit([{ path: "decisions.md", before: decisions([], ["| D3 | North or South? |"]), after: decisions(["| D3 | North |"], []) }]);
    expect(itemChanges(SCHEMA, [c])).toMatchObject([{ type: "decision", id: "D3", title: "North", before: "open", after: "taken", added: false, removed: false, author: "Marta" }]);
  });

  it("sees an edited field, a new item and a removed one; not a step that only moves to its archive", () => {
    const c = commit([
      { path: "todo.md", before: "- [ ] T1 Buy flour · due: 2026-12-03\n- [ ] T2 Old task\n", after: "- [ ] T1 Buy flour · due: 2026-12-05\n- [ ] T3 New task\n" },
      { path: "plan/phase-1.md", before: "# Phase 1\n\n- ✅ 1.1 Oven\n", after: "# Phase 1\n" },
      { path: "plan/done.md", before: null, after: "# Done\n\n## Phase 1\n\n- ✅ 1.1 Oven\n" },
    ]);
    expect(itemChanges(SCHEMA, [c]).map((x) => [x.id, x.added, x.removed, x.before, x.after])).toEqual([
      ["T1", false, false, "to do", "to do"],
      ["T2", false, true, "to do", null],
      ["T3", true, false, null, "to do"],
    ]);
  });

  it("reads the files of every item type, archives included, and not the documents", () => {
    expect(itemPaths(SCHEMA)).toEqual(["todo.md", "plan/phase-*.md", "plan/done.md", "decisions.md"]);
  });
});

describe("recentChanges", () => {
  let dir: string;
  const git = (cwd: string, ...a: string[]) => execFileSync("git", a, { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString();
  const as = (cwd: string, name: string, ...a: string[]) => git(cwd, "-c", `user.name=${name}`, "-c", `user.email=${name.toLowerCase()}@example.com`, ...a);

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "plancia-changes-"));
    git(dir, "init", "-q", "--bare", "-b", "main", "origin.git");
    for (const who of ["marta", "luca"]) git(dir, "clone", "-q", "origin.git", who);
    const marta = path.join(dir, "marta");
    git(marta, "checkout", "-q", "-b", "main");
    await writeFile(path.join(marta, "decisions.md"), decisions([], ["| D3 | North or South? |"]));
    await writeFile(path.join(marta, "todo.md"), "- [ ] T1 Open the shop\n");
    as(marta, "Marta", "add", "-A");
    as(marta, "Marta", "commit", "-q", "-m", "Start");
    git(marta, "push", "-q", "-u", "origin", "main");
    const luca = path.join(dir, "luca");
    git(luca, "pull", "-q", "origin", "main");
    git(luca, "branch", "-q", "--set-upstream-to=origin/main", "main");
    await mkdir(path.join(marta, "log"));
    await writeFile(path.join(marta, "log/2026-12-01.md"), "# Log\n");
    await writeFile(path.join(marta, "decisions.md"), decisions(["| D3 | North |"], []));
    as(marta, "Marta", "add", "-A");
    as(marta, "Marta", "commit", "-q", "-m", "D3 taken");
    git(marta, "push", "-q");
    git(luca, "fetch", "-q");
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("gives the upstream commits not pulled yet, with the item files before and after; not the first commit", () => {
    const luca = path.join(dir, "luca");
    const c = recentChanges(luca, itemPaths(SCHEMA));
    expect(c.map((x) => [x.message, x.author, x.pulled, x.files.map((f) => f.path)])).toEqual([["D3 taken", "Marta", false, ["decisions.md"]]]);
    expect(itemChanges(SCHEMA, c)).toMatchObject([{ id: "D3", before: "open", after: "taken", pulled: false }]);
    git(luca, "pull", "-q");
    expect(recentChanges(luca, itemPaths(SCHEMA))[0]?.pulled).toBe(true);
  });

  it("is empty outside a git repo", () => {
    expect(recentChanges(tmpdir(), ["*.md"])).toEqual([]);
  });
});
