import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/** The hooks as an agent runs them: the command on a scratch repo, the event on stdin. */
const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/main.ts");
const TSX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../node_modules/.bin/tsx");

const SCHEMA = (extra = "", top = "") => `project: Test
${top}types:
  step:
    source: "roadmap/phase-*.md"
    format: lines
    pattern: '^- (?<status>⬜|✅) (?<id>\\d+\\.\\d+) (?<title>.+)$'
    statuses: { "⬜": to do, "✅": done }
    archive: roadmap/done.md
${extra}`;
const PHASE = "# Phase 1\n\n- ✅ 1.1 First\n- ⬜ 1.2 Second\n";

function repo(schema: string): string {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "plancia-hooks-")));
  for (const [p, text] of Object.entries({ ".plancia/schema.yaml": schema, "roadmap/phase-1.md": PHASE, "src/a.ts": "export const a = 1;\n" })) {
    mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    writeFileSync(path.join(root, p), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}

function hook(root: string, name: string, event: Record<string, unknown>): { stdout: string; status: number | null } {
  const r = spawnSync(TSX, [CLI, "hook", name], {
    cwd: root,
    input: JSON.stringify({ session_id: "s1", cwd: root, ...event }),
    encoding: "utf8",
    env: { ...process.env, PLANCIA_LANG: "en", PLANCIA_NO_CACHE: "1", CLAUDE_PROJECT_DIR: root },
  });
  return { stdout: r.stdout, status: r.status };
}

describe("the post-edit hook and the archive", () => {
  it("moves nothing without auto_archive: it says what could move, and check does not stop a push for it", () => {
    const root = repo(SCHEMA());
    const out = hook(root, "post-edit", { tool_input: { file_path: path.join(root, "src/a.ts") } });
    expect(readFileSync(path.join(root, "roadmap/phase-1.md"), "utf8")).toBe(PHASE);
    expect(out.stdout).not.toContain("Archived");
    const onPhase = hook(root, "post-edit", { tool_input: { file_path: path.join(root, "roadmap/phase-1.md") } });
    expect(onPhase.stdout).toContain("1 done item in roadmap/phase-1.md can move to the archive");
    expect(readFileSync(path.join(root, "roadmap/phase-1.md"), "utf8")).toBe(PHASE);
    const check = spawnSync(TSX, [CLI, "check", "--root", root], { cwd: root, encoding: "utf8", env: { ...process.env, PLANCIA_LANG: "en", PLANCIA_NO_CACHE: "1" } });
    expect(check.status).toBe(0);
  }, 30_000);

  it("moves the done items of a type with auto_archive", () => {
    const root = repo(SCHEMA("    auto_archive: true\n"));
    const out = hook(root, "post-edit", { tool_input: { file_path: path.join(root, "src/a.ts") } });
    expect(out.stdout).toContain("Archived (1 item)");
    expect(readFileSync(path.join(root, "roadmap/phase-1.md"), "utf8")).not.toContain("1.1");
    expect(readFileSync(path.join(root, "roadmap/done.md"), "utf8")).toContain("- ✅ 1.1 First");
  }, 30_000);
});

describe("the stop hook and the log", () => {
  const edits = (root: string) => {
    for (const f of ["src/a.ts", "src/b.ts", "src/c.ts"]) {
      writeFileSync(path.join(root, f), "export {};\n");
      hook(root, "post-edit", { tool_input: { file_path: path.join(root, f) } });
    }
  };

  it("asks for no log when the schema declares none, and creates no log folder", () => {
    const root = repo(SCHEMA());
    edits(root);
    expect(hook(root, "stop", {}).stdout.trim()).toBe("");
    expect(spawnSync("ls", [path.join(root, "log")]).status).not.toBe(0);
  }, 60_000);

  it("asks for it when the schema declares one", () => {
    const root = repo(SCHEMA("", "log: log/YYYY-MM-DD.md\n"));
    edits(root);
    expect(JSON.parse(hook(root, "stop", {}).stdout)).toMatchObject({ decision: "block" });
  }, 60_000);
});

describe("the session start and a handoff", () => {
  it("names a handoff left in the inbox before anything else, and counts the other notes apart", () => {
    const root = repo(SCHEMA());
    mkdirSync(path.join(root, ".plancia/inbox"), { recursive: true });
    writeFileSync(path.join(root, ".plancia/inbox/2026-11-30-handoff-x.md"), "---\nkind: handoff\n---\n# Handoff: rates\n");
    writeFileSync(path.join(root, ".plancia/inbox/2026-11-30-note.md"), "Review section 3\n");
    const context = JSON.parse(hook(root, "session-start", {}).stdout).hookSpecificOutput.additionalContext as string;
    const brief = context.slice(context.indexOf("Where this repo stands:"));
    expect(brief.split("\n")[1]).toBe("- A handoff from an earlier session: .plancia/inbox/2026-11-30-handoff-x.md. Read it before anything else and do what its opening asks.");
    expect(brief).toContain("1 note left for you in .plancia/inbox/");
  }, 30_000);

  it("writes the note with the facts it checked, from the session the agent names", () => {
    const root = repo(SCHEMA());
    const r = spawnSync(TSX, [CLI, "handoff", "--to", "next", "--write", "--root", root], { cwd: root, encoding: "utf8", env: { ...process.env, PLANCIA_LANG: "en", PLANCIA_NO_CACHE: "1", CLAUDE_CODE_SESSION_ID: "s1", CLAUDE_CONFIG_DIR: root } });
    expect(r.status).toBe(0);
    const file = r.stdout.match(/Written: (\S+)\./)![1]!;
    expect(file).toMatch(/^\.plancia\/inbox\/\d{4}-\d{2}-\d{2}-handoff-next\.md$/);
    const text = readFileSync(path.join(root, file), "utf8");
    expect(text).toContain("from: s1\nto: next");
    expect(text).toContain("- Not committed: ");
    expect(text).not.toContain("plancia handoff search");
    expect(r.stdout).toContain(`"Handoff in ${file}: read it first`);
  }, 30_000);
});

