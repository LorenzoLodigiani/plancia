/**
 * The same hooks for every agent (1.19, D33): Claude Code, Codex and Cursor call the same `plancia hook`
 * commands; this module reads each agent's event into one shape and writes the answer in each agent's
 * format. Pure functions, so they are tested without the agents.
 *
 * Claude Code: the plugin's hooks (plugin/hooks/hooks.json). Codex: `.codex/hooks.json`, events and answers
 * shaped like Claude Code's; file edits arrive as an `apply_patch` whose patch text names the files.
 * Cursor: `.cursor/hooks.json`, camelCase events, flat answers (`additional_context`, `permission`,
 * `followup_message`), the conversation as the session.
 */

import { VERSION } from "./version.ts";

export const AGENTS = ["claude", "codex", "cursor"] as const;
export type Agent = (typeof AGENTS)[number];
export const isAgent = (a: unknown): a is Agent => typeof a === "string" && (AGENTS as readonly string[]).includes(a);

/** What every hook needs to know, whatever agent sent it. */
export interface HookEvent {
  session_id?: string;
  cwd?: string;
  /** The stop hook already asked once in this turn: never twice in a row. */
  stop_hook_active?: boolean;
  /** The files an edit touched (absolute or relative to `cwd`). */
  files: string[];
  /** The shell command about to run. */
  command?: string;
}

type Raw = Record<string, unknown>;
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);
const obj = (v: unknown): Raw => (v && typeof v === "object" ? (v as Raw) : {});

/** The files a Codex `apply_patch` adds, updates, deletes or moves to. */
export function patchFiles(patch: string): string[] {
  const out: string[] = [];
  for (const m of patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+?)\s*$|^\*\*\* Move to: (.+?)\s*$/gmu)) {
    const f = m[1] ?? m[2];
    if (f && !out.includes(f)) out.push(f);
  }
  return out;
}

/** The path fields agents use for the file a tool wrote. */
const PATH_KEYS = ["file_path", "notebook_path", "path", "target_file", "filePath", "file"];

export function readEvent(agent: Agent, raw: Raw): HookEvent {
  const input = obj(raw.tool_input);
  const paths = PATH_KEYS.map((k) => str(input[k])).filter((x): x is string => Boolean(x));
  if (agent === "cursor") {
    const roots = Array.isArray(raw.workspace_roots) ? raw.workspace_roots.filter((x): x is string => typeof x === "string") : [];
    return {
      session_id: str(raw.session_id) ?? str(raw.conversation_id),
      cwd: str(raw.cwd) ?? str(input.working_directory) ?? roots[0],
      stop_hook_active: typeof raw.loop_count === "number" && raw.loop_count > 0,
      // postToolUse carries the tool's input; afterFileEdit the file itself.
      files: paths.length ? [paths[0]!] : str(raw.file_path) ? [str(raw.file_path)!] : [],
      command: str(raw.command) ?? str(input.command),
    };
  }
  const command = str(input.command);
  // Codex reports every edit as apply_patch, the patch in `command`.
  const files = paths.length ? [paths[0]!] : agent === "codex" && command && /^\*\*\* Begin Patch/mu.test(command) ? patchFiles(command) : [];
  return {
    session_id: str(raw.session_id),
    cwd: str(raw.cwd),
    stop_hook_active: raw.stop_hook_active === true,
    files,
    command: files.length ? undefined : command,
  };
}

/** Text added to the agent's context: at the start of a session, or after an edit. */
export function contextOutput(agent: Agent, event: "SessionStart" | "PostToolUse", text: string): string {
  if (agent === "cursor") return JSON.stringify({ additional_context: text });
  return JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });
}

/** A shell command stopped (a push with problems): what to print, where, and the exit code. */
export function blockOutput(agent: Agent, reason: string): { stdout?: string; stderr?: string; code: number } {
  if (agent === "cursor") return { stdout: JSON.stringify({ permission: "deny", user_message: reason, agent_message: reason }), code: 0 };
  return { stderr: reason, code: 2 };
}

/** A shell command let through. Cursor reads a permission hook's silence as an invalid answer. */
export function allowOutput(agent: Agent): string | null {
  return agent === "cursor" ? JSON.stringify({ permission: "allow" }) : null;
}

/** The end of a turn held back until the log is written; `null` lets it end. */
export function stopOutput(agent: Agent, reason: string | null): string | null {
  if (agent === "cursor") return reason ? JSON.stringify({ followup_message: reason }) : null;
  if (reason) return JSON.stringify({ decision: "block", reason });
  // Codex wants JSON from a stop hook that exits 0.
  return agent === "codex" ? "{}" : null;
}

// ---------------------------------------------------------------- the hook files written into a repo

export type HookName = "session-start" | "post-edit" | "pre-push" | "stop";

/**
 * The command an agent runs for a hook: the installed `plancia` when there is one, otherwise the package
 * from npm at the version that wrote the file, never whatever is latest when the hook runs. Without Node it
 * says nothing, except to Cursor's shell check, which needs an answer.
 */
export function hookCommand(agent: Agent, hook: HookName): string {
  const run = `plancia hook ${hook} --agent ${agent}`;
  const noNode = agent === "cursor" && hook === "pre-push" ? `echo '{"permission":"allow"}'; exit 0` : "exit 0";
  return `command -v node >/dev/null 2>&1 || { ${noNode}; }; if command -v plancia >/dev/null 2>&1; then ${run}; else npx -y plancia-cli@${VERSION} hook ${hook} --agent ${agent}; fi`;
}

type HookFile = { path: string; json: Raw };

/** The hooks file of Codex or Cursor, with Plancia's four hooks. */
export function hookFile(agent: Exclude<Agent, "claude">): HookFile {
  if (agent === "cursor") {
    return {
      path: ".cursor/hooks.json",
      json: {
        version: 1,
        hooks: {
          sessionStart: [{ command: hookCommand("cursor", "session-start"), timeout: 15 }],
          postToolUse: [{ matcher: "Write", command: hookCommand("cursor", "post-edit"), timeout: 20 }],
          beforeShellExecution: [{ matcher: "\\bpush\\b", command: hookCommand("cursor", "pre-push"), timeout: 20 }],
          stop: [{ command: hookCommand("cursor", "stop"), timeout: 20, loop_limit: 1 }],
        },
      },
    };
  }
  const handler = (hook: HookName, timeout: number) => ({ type: "command", command: hookCommand("codex", hook), timeout });
  return {
    path: ".codex/hooks.json",
    json: {
      hooks: {
        SessionStart: [{ matcher: "startup|resume|clear|compact", hooks: [handler("session-start", 15)] }],
        PostToolUse: [{ matcher: "apply_patch|Edit|Write", hooks: [handler("post-edit", 20)] }],
        PreToolUse: [{ matcher: "Bash", hooks: [handler("pre-push", 20)] }],
        Stop: [{ hooks: [handler("stop", 20)] }],
      },
    },
  };
}

const isPlancia = (entry: unknown) => JSON.stringify(entry).includes("plancia hook ");

/**
 * The hooks file merged into the one a repo may already have: the other hooks stay as they are, Plancia's
 * entries are replaced by the current ones. Returns the new text, or null when nothing changes.
 */
export function mergeHookFile(file: HookFile, existing: string | null): string | null {
  let current: Raw = {};
  if (existing) {
    try {
      current = obj(JSON.parse(existing));
    } catch {
      throw new Error(`${file.path} is not valid JSON: fix it, or add Plancia's hooks by hand (plancia hooks <agent> prints them)`);
    }
  }
  const hooks = obj(current.hooks);
  const mine = obj(file.json.hooks);
  const merged: Raw = { ...hooks };
  for (const [event, entries] of Object.entries(mine)) {
    const others = Array.isArray(hooks[event]) ? (hooks[event] as unknown[]).filter((e) => !isPlancia(e)) : [];
    merged[event] = [...others, ...(entries as unknown[])];
  }
  const next = { ...file.json, ...current, ...(file.json.version !== undefined ? { version: current.version ?? file.json.version } : {}), hooks: merged };
  const text = `${JSON.stringify(next, null, 2)}\n`;
  return existing !== null && text === existing ? null : text;
}
