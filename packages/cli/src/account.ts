/**
 * The overview of every project a person has access to on a Plancia instance, read with their personal token
 * (`GET /api/overview`, `apps/web/lib/personal.ts`). `plancia overview` prints it; `plancia today` adds it at
 * the end when the person turned it on (`plancia account --today`).
 *
 * Where the address and the token live: `~/.config/plancia/account.json` (`$XDG_CONFIG_HOME` if set), a file of
 * the person, never of a repo, readable only by them. PLANCIA_URL and PLANCIA_PERSONAL_TOKEN, when both are set,
 * take its place. The token is never printed.
 *
 * Kept apart from `main.ts`, like `publish.ts`, so the tests run it with a fake `fetch` and a folder of their own.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { OVERVIEW_FORMAT, type OverviewProject } from "@plancia/core";
import { endpointOf } from "./publish.ts";

export interface Account {
  url: string;
  token: string;
  /** `plancia today` ends with the overview of the other projects. */
  today: boolean;
  /** Where it was read from: the file's path, or "environment". */
  from: string;
}

/** The file of the account: one per person and machine. */
export function accountFile(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const base = env.XDG_CONFIG_HOME?.trim() || path.join(home, ".config");
  return path.join(base, "plancia", "account.json");
}

/** The account, or null when there is none or the file cannot be read. */
export function readAccount(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): Account | null {
  if (env.PLANCIA_URL?.trim() && env.PLANCIA_PERSONAL_TOKEN?.trim()) {
    return { url: env.PLANCIA_URL.trim(), token: env.PLANCIA_PERSONAL_TOKEN.trim(), today: false, from: "environment" };
  }
  const file = accountFile(env, home);
  if (!existsSync(file)) return null;
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as { url?: unknown; token?: unknown; today?: unknown };
    if (typeof raw.url !== "string" || typeof raw.token !== "string" || !raw.url.trim() || !raw.token.trim()) return null;
    return { url: raw.url.trim(), token: raw.token.trim(), today: raw.today === true, from: file };
  } catch {
    return null;
  }
}

/**
 * Writes the account file, readable only by its owner. What is not given keeps its value; a token only
 * from stdin, never from an argument.
 */
export function writeAccount(change: { url?: string; token?: string; today?: boolean }, env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const file = accountFile(env, home);
  let current: Record<string, unknown> = {};
  try {
    current = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    // A new file, or one that cannot be read: written from scratch.
  }
  const next = { ...current, ...Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) };
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
  return file;
}

export type OverviewFailure = "bad-url" | "insecure-url" | "unreachable" | "redirect" | "refused" | "format";

export type OverviewResult = { status: "ok"; projects: OverviewProject[] } | { status: "failed"; reason: OverviewFailure; detail?: string };

/** The overview of the account's projects. `timeoutMs` is short in `today`, which must not wait on the network. */
export async function fetchOverview(account: Pick<Account, "url" | "token">, { fetch: f = fetch, timeoutMs = 10_000 }: { fetch?: typeof fetch; timeoutMs?: number } = {}): Promise<OverviewResult> {
  const endpoint = endpointOf(account.url, "/api/overview");
  if (endpoint === "bad-url" || endpoint === "insecure-url") return { status: "failed", reason: endpoint, detail: account.url };
  let response: Response;
  try {
    response = await f(endpoint, {
      headers: { authorization: `Bearer ${account.token}`, accept: "application/json" },
      // A redirect could carry the token elsewhere: say where it goes instead.
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    const cause = (e as { cause?: { code?: string; message?: string } }).cause;
    const name = (e as Error).name;
    return { status: "failed", reason: "unreachable", detail: name === "TimeoutError" ? `no answer in ${timeoutMs / 1000}s` : (cause?.code ?? cause?.message ?? (e as Error).message) };
  }
  if (response.status >= 300 && response.status < 400) return { status: "failed", reason: "redirect", detail: response.headers.get("location") ?? String(response.status) };
  const answer = (await response.json().catch(() => null)) as { error?: unknown; format?: unknown; projects?: unknown } | null;
  if (!response.ok) {
    const said = typeof answer?.error === "string" ? answer.error : response.statusText || "unexpected answer";
    return { status: "failed", reason: "refused", detail: `${response.status} ${said}` };
  }
  if (answer?.format !== OVERVIEW_FORMAT || !Array.isArray(answer.projects)) return { status: "failed", reason: "format", detail: String(answer?.format ?? "none") };
  return { status: "ok", projects: answer.projects as OverviewProject[] };
}

/** `owner/repo` of the repo's `origin` remote on GitHub-like hosts, lower case; null without one. */
export function repoOfRemote(remote: string | null | undefined): string | null {
  const m = /[:/]([^/:]+\/[^/]+?)(?:\.git)?\/?$/.exec(remote?.trim() ?? "");
  return m ? m[1]!.toLowerCase() : null;
}
