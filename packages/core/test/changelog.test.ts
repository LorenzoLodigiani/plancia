import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildIndex, changelog, changelogMarkdown, changelogPaths, closings, memorySource, parseSchema, type CommitFiles } from "../src/index.ts";
import { fileHistory } from "../src/git.ts";

const SCHEMA = parseSchema(`
project: Bakery
types:
  step:
    source: plan/phase-*.md
    archive: plan/done.md
    format: lines
    role: task
    pattern: '^- (?<status>⬜|🟡|✅) (?<id>\\d+\\.\\d+) (?<title>.+)$'
    statuses: { "⬜": to do, "🟡": in progress, "✅": done }
  decision:
    source: decisions.md
    format: table
    id: 'D\\d+'
    sections: { "Decisions taken": taken, "Decisions open": open }
  blocker:
    source: blockers.md
    format: lines
    pattern: '^- (?<status>⬜|✅) (?<id>B\\d+) (?<title>.+)$'
    statuses: { "⬜": open, "✅": done }
`);

const phase = (...steps: string[]) => `# Phase 1 · Oven\n\n${steps.join("\n")}\n`;
const archive = (...steps: string[]) => `# Done\n\n## Phase 1 · Oven\n\n${steps.join("\n")}\n`;
const decisions = (taken: string[], open: string[] = []) =>
  ["# Decisions", "", "## Decisions taken", "", "| ID | Date | Decision |", "|---|---|---|", ...taken, "", "## Decisions open", "", "| ID | Question |", "|---|---|", ...open, ""].join("\n");

const commit = (sha: string, date: string, files: Record<string, string | null>): CommitFiles => ({
  sha,
  date: `${date}T10:00:00+01:00`,
  message: `commit ${sha}`,
  files: Object.entries(files).map(([p, content]) => ({ path: p, content })),
});

const HISTORY = [
  commit("a1", "2026-03-01", { "plan/phase-1.md": phase("- ⬜ 1.1 Buy the oven", "- ⬜ 1.2 Hire a baker"), "decisions.md": decisions([], ["| D1 | Wood or gas? |"]) }),
  commit("b2", "2026-03-04", { "plan/phase-1.md": phase("- ✅ 1.1 Buy the oven", "- 🟡 1.2 Hire a baker"), "blockers.md": "- ✅ B1 Lease signed\n" }),
  // Moved to the archive later: it stays closed on the 4th.
  commit("c3", "2026-03-06", { "plan/phase-1.md": phase("- 🟡 1.2 Hire a baker"), "plan/done.md": archive("- ✅ 1.1 Buy the oven") }),
  commit("d4", "2026-03-09", { "plan/phase-1.md": phase("- ✅ 1.2 Hire a baker"), "decisions.md": decisions(["| D1 | 2026-03-08 | Gas |"]) }),
  // Reopened, then closed again: the later date counts.
  commit("e5", "2026-03-10", { "plan/phase-1.md": phase("- 🟡 1.2 Hire a baker") }),
  commit("f6", "2026-03-12", { "plan/phase-1.md": phase("- ✅ 1.2 Hire a baker") }),
];

async function indexOf(files: Record<string, string>) {
  return buildIndex(memorySource(files), SCHEMA);
}

describe("changelog", () => {
  it("dates each closed task by the commit that closed it, and a decision by its own date", async () => {
    const ix = await indexOf({ "plan/phase-1.md": phase("- ✅ 1.2 Hire a baker"), "plan/done.md": archive("- ✅ 1.1 Buy the oven"), "decisions.md": decisions(["| D1 | 2026-03-08 | Gas |"]), "blockers.md": "- ✅ B1 Lease signed\n" });
    const entries = changelog(ix, closings(SCHEMA, { commits: HISTORY, shallow: false }));
    expect(entries.map((e) => [e.id, e.date, e.sha, e.group])).toEqual([
      ["1.2", "2026-03-12", "f6", "Phase 1 · Oven"],
      ["D1", "2026-03-08", "d4", "Decisions"],
      ["1.1", "2026-03-04", "b2", "Phase 1 · Oven"],
    ]);
    // Blockers are not part of it.
    expect(entries.some((e) => e.id === "B1")).toBe(false);
  });

  it("leaves undated what the history does not know: not committed, or already done in a file that appears", async () => {
    const ix = await indexOf({ "plan/phase-1.md": phase("- ✅ 1.1 Buy the oven", "- ✅ 1.2 Hire a baker", "- ✅ 1.3 Paint the shop"), "decisions.md": decisions([]) });
    // The roadmap moved here from a file the schema does not read: 1.1 was closed before, nobody knows when.
    // 1.2 is written straight as done into a file that already existed: that is when it closed.
    const moved = [
      commit("x1", "2026-04-01", { "plan/phase-1.md": phase("- ✅ 1.1 Buy the oven") }),
      commit("x2", "2026-04-03", { "plan/phase-1.md": phase("- ✅ 1.1 Buy the oven", "- ✅ 1.2 Hire a baker") }),
    ];
    const dated = (shallow: boolean) => changelog(ix, closings(SCHEMA, { commits: moved, shallow })).map((e) => [e.id, e.date]);
    expect(dated(false)).toEqual([["1.2", "2026-04-03"], ["1.1", null], ["1.3", null]]);
    expect(dated(true)).toEqual(dated(false));
  });

  it("keeps only what closed from a day on, and writes Markdown by day", async () => {
    const ix = await indexOf({ "plan/phase-1.md": phase("- ✅ 1.2 Hire a baker"), "plan/done.md": archive("- ✅ 1.1 Buy the oven"), "decisions.md": decisions(["| D1 | 2026-03-08 | Gas |"]) });
    const entries = changelog(ix, closings(SCHEMA, { commits: HISTORY, shallow: false }), { since: "2026-03-05" });
    expect(entries.map((e) => e.id)).toEqual(["1.2", "D1"]);
    expect(changelogMarkdown(entries)).toBe("# Changelog\n\n## 2026-03-12\n\n- **Step 1.2** Hire a baker\n\n## 2026-03-08\n\n- **D1** Gas\n");
  });

  it("reads the files of the task and decision types only", () => {
    expect(changelogPaths(SCHEMA)).toEqual(["plan/phase-*.md", "plan/done.md", "decisions.md"]);
  });
});

describe("fileHistory", () => {
  let dir: string;
  const git = (...a: string[]) => execFileSync("git", ["-c", "user.name=Marta Rossi", "-c", "user.email=marta@example.com", ...a], { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: "2026-03-01T10:00:00Z", GIT_COMMITTER_DATE: "2026-03-01T10:00:00Z" } });

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "plancia-changelog-"));
    git("init", "-q", "-b", "main");
    await mkdir(path.join(dir, "plan"));
    await writeFile(path.join(dir, "plan/phase-1.md"), phase("- ⬜ 1.1 Buy the oven"));
    await writeFile(path.join(dir, "notes.md"), "# Notes\n");
    git("add", "-A");
    git("commit", "-q", "-m", "Start");
    await writeFile(path.join(dir, "plan/phase-1.md"), phase("- ✅ 1.1 Buy the oven"));
    git("add", "-A");
    git("commit", "-q", "-m", "Oven bought (1.1)");
    await writeFile(path.join(dir, "notes.md"), "# Notes\n\nNothing to do with steps.\n");
    await rm(path.join(dir, "plan/phase-1.md"));
    await writeFile(path.join(dir, "plan/done.md"), archive("- ✅ 1.1 Buy the oven"));
    git("add", "-A");
    git("commit", "-q", "-m", "Archive");
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("gives the matching files as each commit left them, oldest first, deletions as null", () => {
    const h = fileHistory(dir, changelogPaths(SCHEMA));
    expect(h.shallow).toBe(false);
    expect(h.commits.map((c) => c.message)).toEqual(["Start", "Oven bought (1.1)", "Archive"]);
    expect(h.commits[1]!.files).toEqual([{ path: "plan/phase-1.md", content: phase("- ✅ 1.1 Buy the oven") }]);
    expect(h.commits[2]!.files).toEqual([
      { path: "plan/done.md", content: archive("- ✅ 1.1 Buy the oven") },
      { path: "plan/phase-1.md", content: null },
    ]);
    expect(closings(SCHEMA, h).get("step\u00001.1")).toMatchObject({ sha: h.commits[1]!.sha, message: "Oven bought (1.1)" });
  });

  it("is empty outside a git repo", () => {
    expect(fileHistory(tmpdir(), ["*.md"])).toEqual({ commits: [], shallow: false });
  });
});
