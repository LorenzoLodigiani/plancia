import { describe, expect, it } from "vitest";
import { closedBetween, logSkeleton, parseSchema } from "../src/index.ts";

const schema = parseSchema(`
project: P
types:
  step:
    source: "plan/phase-*.md"
    format: lines
    pattern: '^- (?<status>⬜|✅) (?<id>\\d+\\.\\d+) (?<title>.+)'
    statuses: { "⬜": to do, "✅": done }
    archive: plan/done.md
  decision: { source: decisions.md, format: table, id: 'D\\d+' }
`);

const decisions = (rows: string) => `# Decisions\n\n| ID | Decision | Status |\n|---|---|---|\n${rows}`;

describe("closedBetween", () => {
  it("finds the items closed, moved to the archive or not, and the decisions taken, not what only moved", () => {
    const before = new Map<string, string | null>([
      ["plan/phase-1.md", "# Phase 1\n\n- ⬜ 1.1 Flour\n- ✅ 1.2 Oven\n- ⬜ 1.3 Bread\n"],
      ["plan/done.md", null],
      ["decisions.md", decisions("| D1 | Wood | taken |\n")],
    ]);
    const after = new Map<string, string | null>([
      ["plan/phase-1.md", "# Phase 1\n\n- ✅ 1.3 Bread\n"],
      ["plan/done.md", "# Archive\n\n## Phase 1\n\n- ✅ 1.1 Flour\n- ✅ 1.2 Oven\n"],
      ["decisions.md", decisions("| D1 | Wood | taken |\n| D2 | Gas too | taken |\n| D3 | Van | open |\n")],
    ]);
    expect(closedBetween(schema, before, after).map((o) => o.id).sort()).toEqual(["1.1", "1.3", "D2"]);
  });
});

describe("logSkeleton", () => {
  const base = { date: "2026-12-01", time: "18:50", author: "Ada", files: [] as string[] };

  it("opens the day's file, or follows the entries already there with ---", () => {
    expect(logSkeleton({ ...base, log: null, commits: [], uncommitted: [] })).toBe("# Log 2026-12-01\n\n## 18:50 · Ada\n\n- <what was done>\n\n### Next steps\n- <the next action, with the file to open>\n");
    expect(logSkeleton({ ...base, log: "# Log 2026-12-01\n\n## 09:00 · Ada\n", commits: [], uncommitted: [] }).startsWith("---\n\n## 18:50 · Ada\n")).toBe(true);
  });

  it("lists the commits with what they closed, and leaves out what the log already cites", () => {
    const text = logSkeleton({
      ...base,
      log: "# Log 2026-12-01\n\n## 09:00 · Ada\n\n- 1.1 in `aaaaaaa`: flour bought. See 1.20.\n",
      commits: [
        { sha: "aaaaaaa111", subject: "Flour", closed: [{ type: "step", id: "1.1", title: "Flour" }] },
        { sha: "bbbbbbb222", subject: "Bread and gas", closed: [{ type: "step", id: "1.2", title: "Bread" }, { type: "decision", id: "D2", title: "Gas too" }] },
        { sha: "ccccccc333", subject: "Typos", closed: [] },
      ],
      uncommitted: [{ type: "step", id: "1.2", title: "Bread" }, { type: "step", id: "1.3", title: "Van" }],
      files: ["plan/phase-1.md"],
    });
    expect(text).toBe(
      "---\n\n## 18:50 · Ada\n\n" +
        "- 1.2, D2 in `bbbbbbb`: <what was done> (1.2 Bread; D2 Gas too)\n" +
        "- `ccccccc` Typos: <what was done>\n" +
        "- 1.3, not committed: <what was done> (Van)\n" +
        "- Not committed: plan/phase-1.md\n\n" +
        "### Next steps\n- <the next action, with the file to open>\n",
    );
  });
});
