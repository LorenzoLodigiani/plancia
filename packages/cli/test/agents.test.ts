import { describe, expect, it } from "vitest";
import { allowOutput, blockOutput, contextOutput, hookCommand, hookFile, mergeHookFile, patchFiles, readEvent, stopOutput } from "../src/agents.ts";
import { VERSION } from "../src/version.ts";

const PATCH = ["*** Begin Patch", "*** Update File: work/todo.md", "@@", "-a", "+b", "*** Add File: notes/new.md", "+hello", "*** Update File: docs/old.md", "*** Move to: docs/new.md", "*** Delete File: tmp.md", "*** End Patch"].join("\n");

describe("reading each agent's event", () => {
  it("Claude Code: the file of Edit and Write, the command of Bash", () => {
    expect(readEvent("claude", { session_id: "s", cwd: "/r", tool_input: { file_path: "/r/a.md" } })).toEqual({ session_id: "s", cwd: "/r", stop_hook_active: false, files: ["/r/a.md"], command: undefined });
    expect(readEvent("claude", { tool_input: { command: "git push" }, stop_hook_active: true })).toMatchObject({ files: [], command: "git push", stop_hook_active: true });
  });

  it("Codex: every file an apply_patch touches; a shell command as it is", () => {
    expect(patchFiles(PATCH)).toEqual(["work/todo.md", "notes/new.md", "docs/old.md", "docs/new.md", "tmp.md"]);
    expect(readEvent("codex", { session_id: "s", cwd: "/r", tool_name: "apply_patch", tool_input: { command: PATCH } })).toMatchObject({ files: ["work/todo.md", "notes/new.md", "docs/old.md", "docs/new.md", "tmp.md"], command: undefined });
    expect(readEvent("codex", { tool_name: "Bash", tool_input: { command: "git push origin main" } })).toMatchObject({ files: [], command: "git push origin main" });
  });

  it("Cursor: the conversation as the session, the workspace as the folder, a loop as a second stop", () => {
    expect(readEvent("cursor", { conversation_id: "c1", workspace_roots: ["/r"], tool_name: "Write", tool_input: { file_path: "/r/a.md" } })).toMatchObject({ session_id: "c1", cwd: "/r", files: ["/r/a.md"] });
    expect(readEvent("cursor", { conversation_id: "c1", command: "git push", cwd: "/r/sub" })).toMatchObject({ command: "git push", cwd: "/r/sub" });
    expect(readEvent("cursor", { conversation_id: "c1", status: "completed", loop_count: 1 }).stop_hook_active).toBe(true);
    expect(readEvent("cursor", { conversation_id: "c1", file_path: "/r/b.md" }).files).toEqual(["/r/b.md"]);
  });
});

describe("answering in each agent's format", () => {
  it("adds context the way each agent reads it", () => {
    expect(JSON.parse(contextOutput("codex", "PostToolUse", "x"))).toEqual({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "x" } });
    expect(JSON.parse(contextOutput("cursor", "SessionStart", "x"))).toEqual({ additional_context: "x" });
  });

  it("stops a push: exit 2 for Claude Code and Codex, a denial for Cursor, which also needs an explicit allow", () => {
    expect(blockOutput("codex", "no")).toEqual({ stderr: "no", code: 2 });
    expect(JSON.parse(blockOutput("cursor", "no").stdout!)).toEqual({ permission: "deny", user_message: "no", agent_message: "no" });
    expect(allowOutput("claude")).toBeNull();
    expect(JSON.parse(allowOutput("cursor")!)).toEqual({ permission: "allow" });
  });

  it("holds the end of a turn for the log: a block for Claude Code and Codex, a follow-up message for Cursor", () => {
    expect(JSON.parse(stopOutput("claude", "log")!)).toEqual({ decision: "block", reason: "log" });
    expect(JSON.parse(stopOutput("cursor", "log")!)).toEqual({ followup_message: "log" });
    expect(stopOutput("claude", null)).toBeNull();
    expect(stopOutput("codex", null)).toBe("{}");
  });
});

describe("the hooks files", () => {
  it("call the installed plancia, or the package from npm, with the agent named", () => {
    const c = hookCommand("cursor", "pre-push");
    expect(c).toContain("plancia hook pre-push --agent cursor");
    expect(c).toContain(`npx -y plancia-cli@${VERSION} hook pre-push --agent cursor`);
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    // Without Node, Cursor's shell check still gets an answer.
    expect(c).toContain(`echo '{"permission":"allow"}'`);
    expect(hookFile("codex").json).toMatchObject({ hooks: { PostToolUse: [{ matcher: "apply_patch|Edit|Write" }], PreToolUse: [{ matcher: "Bash" }] } });
    expect(hookFile("cursor").json).toMatchObject({ version: 1, hooks: { beforeShellExecution: [{ matcher: "\\bpush\\b" }], stop: [{ loop_limit: 1 }] } });
  });

  it("merge into an existing file: the other hooks stay, Plancia's are replaced, nothing to write the second time", () => {
    const existing = JSON.stringify({ version: 1, hooks: { afterFileEdit: [{ command: "prettier" }], stop: [{ command: "old plancia hook stop" }, { command: "notify" }] } });
    const once = mergeHookFile(hookFile("cursor"), existing)!;
    const json = JSON.parse(once);
    expect(json.hooks.afterFileEdit).toEqual([{ command: "prettier" }]);
    expect(json.hooks.stop.map((e: { command: string }) => e.command.includes("plancia hook stop --agent cursor") || e.command)).toEqual(["notify", true]);
    expect(mergeHookFile(hookFile("cursor"), once)).toBeNull();
    expect(() => mergeHookFile(hookFile("codex"), "{ not json")).toThrow(/not valid JSON/);
  });
});
