import { mkdtempSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { OverviewProject, Summary } from "@plancia/core";
import { describe, expect, it } from "vitest";
import { accountFile, fetchOverview, readAccount, repoOfRemote, writeAccount } from "../src/account.ts";
import { overview } from "../src/commands.ts";

const home = () => mkdtempSync(path.join(os.tmpdir(), "plancia-account-"));
const count = (todo: number, inProgress: number, blocked: number, done = 0) => ({ todo, inProgress, blocked, done, total: todo + inProgress + blocked + done });

const summary: Summary = {
  statuses: [
    { type: "task", role: "task", count: count(4, 2, 1, 9) },
    { type: "step", role: null, count: count(3, 1, 0) },
  ],
  openDecisions: 2,
  blockers: [{ key: "task:T3", type: "task", id: "T3", title: "Sign the **lease**", status: "blocked", owner: "Marta", due: "2026-12-10" }],
  deadlines: [
    { key: "task:T1", type: "task", id: "T1", title: "Send the quote", status: "to do", owner: null, due: "2026-11-30" },
    { key: "task:T2", type: "task", id: "T2", title: "Book the room", status: "to do", owner: "Luca", due: "2026-12-04" },
    { key: "task:T9", type: "task", id: "T9", title: "Plan next year", status: "to do", owner: null, due: "2027-01-20" },
  ],
};
const project = (name: string, repo: string, over: Partial<OverviewProject> = {}): OverviewProject => ({
  name,
  repo,
  branch: "main",
  indexedAt: "2026-12-02T08:00:00Z",
  commit: "abc",
  category: null,
  summary,
  indexError: null,
  indexErrorAt: null,
  ...over,
});

describe("the account file", () => {
  it("is read from the config folder, and the environment takes its place when both values are set", () => {
    const h = home();
    expect(readAccount({}, h)).toBeNull();
    const file = accountFile({}, h);
    expect(file).toBe(path.join(h, ".config/plancia/account.json"));
    expect(accountFile({ XDG_CONFIG_HOME: "/x" }, h)).toBe("/x/plancia/account.json");
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ url: "https://p.example.com", token: "plcu_a", today: true }));
    expect(readAccount({}, h)).toEqual({ url: "https://p.example.com", token: "plcu_a", today: true, from: file });
    expect(readAccount({ PLANCIA_URL: "https://q.example.com", PLANCIA_PERSONAL_TOKEN: "plcu_b" }, h)).toMatchObject({ url: "https://q.example.com", token: "plcu_b", today: false, from: "environment" });
    expect(readAccount({ PLANCIA_URL: "https://q.example.com" }, h)?.token).toBe("plcu_a");
    writeFileSync(file, "not json");
    expect(readAccount({}, h)).toBeNull();
  });

  it("is written readable only by its owner, keeping what a change does not name", () => {
    const h = home();
    const file = writeAccount({ url: "https://p.example.com", token: "plcu_a" }, {}, h);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    writeAccount({ today: true }, {}, h);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ url: "https://p.example.com", token: "plcu_a", today: true });
    writeAccount({ today: false, url: undefined }, {}, h);
    expect(readAccount({}, h)).toMatchObject({ url: "https://p.example.com", today: false });
  });
});

describe("fetchOverview", () => {
  const account = { url: "https://p.example.com", token: "plcu_a" };
  const answer = (status: number, body: unknown, headers: Record<string, string> = {}) => async () => new Response(JSON.stringify(body), { status, headers });

  it("asks the overview endpoint with the token, and reads the projects", async () => {
    let seen: { url: string; auth: string | null; redirect?: string } | null = null;
    const f = (async (url: string, init: RequestInit) => {
      seen = { url, auth: new Headers(init.headers).get("authorization"), redirect: init.redirect };
      return new Response(JSON.stringify({ format: 1, projects: [project("One", "example/one")] }));
    }) as unknown as typeof fetch;
    const r = await fetchOverview(account, { fetch: f });
    expect(seen).toEqual({ url: "https://p.example.com/api/overview", auth: "Bearer plcu_a", redirect: "manual" });
    expect(r).toMatchObject({ status: "ok", projects: [{ name: "One" }] });
  });

  it("says why it could not read it", async () => {
    expect(await fetchOverview({ ...account, url: "http://p.example.com" })).toMatchObject({ status: "failed", reason: "insecure-url" });
    expect(await fetchOverview(account, { fetch: answer(401, { error: "invalid or revoked token" }) as unknown as typeof fetch })).toEqual({ status: "failed", reason: "refused", detail: "401 invalid or revoked token" });
    expect(await fetchOverview(account, { fetch: answer(200, { format: 99, projects: [] }) as unknown as typeof fetch })).toMatchObject({ status: "failed", reason: "format" });
    expect(await fetchOverview(account, { fetch: answer(302, {}, { location: "https://elsewhere" }) as unknown as typeof fetch })).toEqual({ status: "failed", reason: "redirect", detail: "https://elsewhere" });
    const down = (async () => {
      throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
    }) as unknown as typeof fetch;
    expect(await fetchOverview(account, { fetch: down })).toEqual({ status: "failed", reason: "unreachable", detail: "ENOTFOUND" });
  });
});

describe("repoOfRemote", () => {
  it("reads owner/repo from the usual remotes", () => {
    expect(repoOfRemote("git@github.com:Example/One.git")).toBe("example/one");
    expect(repoOfRemote("https://github.com/example/one")).toBe("example/one");
    expect(repoOfRemote("https://gitlab.example.com/example/one.git\n")).toBe("example/one");
    expect(repoOfRemote(null)).toBeNull();
  });
});

describe("overview", () => {
  const now = new Date(2026, 11, 2, 10);

  it("gives each project a line of counts, then what blocks and what is due within the days asked", () => {
    const text = overview([project("One", "example/one"), project("Two", "example/two", { summary: null, indexedAt: null })], { now });
    expect(text).toBe(
      [
        "Your projects on Plancia (2)",
        "  One  indexed today · 4 to do, 2 in progress, 1 blocked · 2 decisions to take",
        "    blocked       T3     Sign the lease — Marta",
        "    2d overdue    T1     Send the quote",
        "    in 2d         T2     Book the room — Luca",
        "  Two  never indexed",
      ].join("\n"),
    );
    expect(overview([project("One", "example/one")], { now, days: 60 })).toContain("T9");
  });

  it("in today, leaves out the repo it already describes, and says why a push was not indexed", () => {
    const text = overview([project("One", "Example/One"), project("Two", "example/two", { indexError: "schema does not parse" })], { now, exclude: "example/one", inToday: true });
    expect(text.split("\n")[0]).toBe("Your other projects (1)");
    expect(text).not.toContain("One ");
    expect(text).toContain("last push not indexed: schema does not parse");
    expect(overview([], { now, lang: "it" })).toContain("Nessun altro progetto");
  });
});
