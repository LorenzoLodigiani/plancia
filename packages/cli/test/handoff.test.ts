import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findTranscripts, handoffPath, handoffSkeleton, isHandoff, searchEntries, sessionCommits, transcriptEntries, transcriptStart, type HandoffInput } from "../src/handoff.ts";
import { TEXT } from "../src/text.ts";

const BASE: HandoffInput = {
  project: "Demo",
  date: "2026-11-30",
  time: "16:05",
  session: "0f3a9c2e-1111-2222-3333-444455556666",
  searchable: true,
  branch: "main",
  ahead: 2,
  behind: 0,
  commits: [{ sha: "abc1234def", subject: "Import of the rates", closed: [{ type: "step", id: "1.4", title: "Rates" }] }],
  allCommits: false,
  uncommitted: [{ type: "step", id: "1.5", title: "Export" }],
  files: ["roadmap/phase-1.md"],
  edited: ["src/a.ts", "roadmap/phase-1.md"],
};

describe("the handoff note", () => {
  const t = TEXT.en.handoff.skeleton;

  it("is a note of the inbox marked as a handoff, its first line saying what it is", () => {
    const text = handoffSkeleton({ ...BASE, to: "rates" }, t);
    expect(isHandoff(text)).toBe(true);
    expect(text).toMatch(/^---\nkind: handoff\nfrom: 0f3a9c2e-1111-2222-3333-444455556666\nto: rates\nwritten: 2026-11-30 16:05\n---\n# Handoff: /);
    expect(text).toContain("Demo. We continue <the phase or item>");
  });

  it("writes the facts it checked and leaves the rest to the agent", () => {
    const text = handoffSkeleton(BASE, t);
    expect(text).toContain("## Checked by plancia handoff at 16:05");
    expect(text).toContain("- Branch main: 2 commits not pushed, nothing to pull");
    expect(text).toContain("- Commit `abc1234` Import of the rates (closes 1.4)");
    expect(text).toContain("- Closed and not committed: 1.5 Export");
    expect(text).toContain("- Not committed: roadmap/phase-1.md");
    expect(text).toContain("- Edited in the session: src/a.ts, roadmap/phase-1.md");
    for (const h of ["Read only", "Where we stand", "Goal of the session", "Tried and discarded", "What the person said", "Waiting on the person", "Decisions taken and not yet written", "Technical notes"]) expect(text).toContain(`## ${h}\n`);
  });

  it("points to the conversation behind it only when it can be searched", () => {
    expect(handoffSkeleton(BASE, t)).toContain("plancia handoff search 0f3a9c2e <words>");
    expect(handoffSkeleton({ ...BASE, searchable: false }, t)).not.toContain("plancia handoff search");
    const bare = handoffSkeleton({ ...BASE, session: undefined, branch: null, ahead: null, behind: null, commits: [], uncommitted: [], files: [], edited: [] }, t);
    expect(bare).not.toContain("from:");
    expect(bare).toContain("Ask the session that wrote this note");
  });

  it("leaves a blank line after every heading, as Markdown wants before a list", () => {
    const text = handoffSkeleton(BASE, t);
    expect(text).toContain("## Checked by plancia handoff at 16:05\n\n- Branch main");
    expect(text).toContain("## Read only\n\n1. ");
    expect(text.match(/^## .*\n(?!\n)/gm)).toBeNull();
  });

  it("says when its commits may include those of a session open in parallel", () => {
    expect(handoffSkeleton(BASE, t)).not.toContain("open in parallel");
    expect(handoffSkeleton({ ...BASE, allCommits: true }, t)).toContain("the commits of other sessions open in parallel are among them");
    expect(handoffSkeleton({ ...BASE, allCommits: true, commits: [] }, t)).not.toContain("open in parallel");
  });

  it("keeps the commits that touch a file the session edited, all of them when it knows none", () => {
    const commits = [
      { sha: "a", files: ["src/a.ts", "log.md"] },
      { sha: "b", files: ["package.json"] },
      { sha: "c", files: ["roadmap/phase-1.md"] },
    ];
    expect(sessionCommits(commits, ["roadmap/phase-1.md", "src/a.ts"])).toEqual({ commits: [commits[0], commits[2]], all: false });
    expect(sessionCommits(commits, [])).toEqual({ commits, all: true });
  });

  it("says when the branch has no upstream", () => {
    expect(handoffSkeleton({ ...BASE, ahead: null, behind: null }, t)).toContain("- Branch main, no upstream");
  });

  it("goes to a file named after the session it is for, or the time, never over another", () => {
    expect(handoffPath("2026-11-30", "16:05", "Rates review", () => false)).toBe(".plancia/inbox/2026-11-30-handoff-rates-review.md");
    expect(handoffPath("2026-11-30", "16:05", undefined, () => false)).toBe(".plancia/inbox/2026-11-30-handoff-1605.md");
    const taken = new Set([".plancia/inbox/2026-11-30-handoff-x.md", ".plancia/inbox/2026-11-30-handoff-x-2.md"]);
    expect(handoffPath("2026-11-30", "16:05", "x", (p) => taken.has(p))).toBe(".plancia/inbox/2026-11-30-handoff-x-3.md");
  });

  it("tells a handoff from any other note", () => {
    expect(isHandoff("Review section 3\n")).toBe(false);
    expect(isHandoff("---\nkind: note\n---\nkind: handoff\n")).toBe(false);
    expect(isHandoff('---\nkind: "handoff"\n---\n# Handoff\n')).toBe(true);
  });
});

const line = (o: object) => JSON.stringify(o);
const TRANSCRIPT = [
  line({ type: "summary", summary: "ignored" }),
  line({ type: "user", timestamp: "2026-11-30T14:00:00Z", message: { role: "user", content: "Use the 2025 rates, not the 2024 ones" } }),
  line({ type: "user", isMeta: true, timestamp: "2026-11-30T14:00:01Z", message: { role: "user", content: "<system-reminder>rates</system-reminder>" } }),
  line({ type: "assistant", timestamp: "2026-11-30T14:00:05Z", message: { role: "assistant", content: [{ type: "thinking", thinking: "rates" }] } }),
  line({ type: "assistant", timestamp: "2026-11-30T14:00:06Z", message: { role: "assistant", content: [{ type: "tool_use", name: "Bash", input: { command: "grep -n rates data.csv" } }] } }),
  line({ type: "user", timestamp: "2026-11-30T14:00:07Z", message: { role: "user", content: [{ type: "tool_result", content: [{ type: "text", text: "3: rates 2025 missing for Asti" }] }] } }),
  line({ type: "assistant", timestamp: "2026-11-30T14:00:09Z", message: { role: "assistant", content: [{ type: "text", text: "The 2025 rates are missing for one town." }] } }),
  "not json",
].join("\n");

describe("the conversation behind a handoff", () => {
  it("reads the messages of a transcript, without what was injected and without thinking", () => {
    const entries = transcriptEntries(TRANSCRIPT);
    expect(entries.map((e) => [e.n, e.role])).toEqual([[1, "user"], [2, "call"], [3, "tool"], [4, "agent"]]);
    expect(entries[1]!.text).toBe('Bash {"command":"grep -n rates data.csv"}');
    expect(entries[2]!.text).toBe("3: rates 2025 missing for Asti");
  });

  it("finds the messages that hold every word, case ignored", () => {
    const entries = transcriptEntries(TRANSCRIPT);
    expect(searchEntries(entries, ["RATES", "2025"]).map((m) => m.entry.n)).toEqual([1, 3, 4]);
    expect(searchEntries(entries, ["asti"]).map((m) => m.entry.n)).toEqual([3]);
    expect(searchEntries(entries, [])).toEqual([]);
  });

  it("cuts the text around the first word, on one line", () => {
    const long = { n: 1, time: null, role: "agent" as const, text: `${"a ".repeat(200)}needle\n${"b ".repeat(200)}` };
    const [m] = searchEntries([long], ["needle"], 60);
    expect(m!.snippet).toMatch(/^….*needle.*…$/);
    expect(m!.snippet).not.toContain("\n");
    expect(m!.snippet.length).toBeLessThanOrEqual(62);
  });

  it("knows when the conversation began", () => {
    expect(transcriptStart(TRANSCRIPT)?.toISOString()).toBe("2026-11-30T14:00:00.000Z");
    expect(transcriptStart("{}\n")).toBeNull();
  });

  it("finds a transcript by the start of its session's ID, in any project folder", () => {
    const root = mkdtempSync(path.join(tmpdir(), "plancia-transcripts-"));
    for (const [dir, f] of [["-a", "0f3a9c2e-1.jsonl"], ["-b", "0f3a9c2e-2.jsonl"], ["-b", "77aa.jsonl"]] as const) {
      mkdirSync(path.join(root, dir), { recursive: true });
      writeFileSync(path.join(root, dir, f), "");
    }
    expect(findTranscripts("77aa", root)).toEqual([path.join(root, "-b", "77aa.jsonl")]);
    expect(findTranscripts("0f3a9c2e", root)).toHaveLength(2);
    expect(findTranscripts("../x", root)).toEqual([]);
    expect(findTranscripts("0f3", root)).toEqual([]);
  });
});
