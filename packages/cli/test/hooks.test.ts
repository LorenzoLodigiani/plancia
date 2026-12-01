import { describe, expect, it } from "vitest";
import type { Index } from "@plancia/core";
import { closedKeys, isLog, LOG_RULES, needsLog, newSession, pending, pushFolder, recordEdit } from "../src/hooks.ts";

const MIN = 60_000;
const item = (key: string, id: string | null, kind: string) => ({ key, id, kind, status: kind }) as unknown as Index["items"][number];
const index = (...items: Index["items"]) => ({ items }) as Pick<Index, "items">;

describe("closedKeys", () => {
  it("counts done items with an ID, not superseded versions, with the file they came from", () => {
    const archived = { ...item("step:1.3", "1.3", "done"), path: "done.md", home: "phase-1.md" } as Index["items"][number];
    const ix = index({ ...item("step:1.1", "1.1", "done"), path: "phase-1.md" } as Index["items"][number], item("step:1.2", "1.2", "todo"), item("decision:D1@a.md#3", "D1", "done"), item("doc:x#4", null, "done"), archived);
    expect([...closedKeys(ix)]).toEqual([["step:1.1", ["phase-1.md"]], ["step:1.3", ["done.md", "phase-1.md"]]]);
  });
});

describe("isLog", () => {
  it("follows the schema's log, or log/YYYY-MM-DD.md", () => {
    expect(isLog({}, "log/2026-11-30.md")).toBe(true);
    expect(isLog({}, "docs/2026-11-30.md")).toBe(false);
    expect(isLog({ log: "journal/YYYY/MM-DD.md" }, "journal/2026/11-30.md")).toBe(true);
    expect(isLog({ log: "journal/YYYY/MM-DD.md" }, "log/2026-11-30.md")).toBe(false);
  });
});

describe("the log reminder", () => {
  const t0 = 1_000_000_000_000;
  const closed = (...entries: [string, string][]) => new Map(entries.map(([k, f]) => [k, [f]]));
  const closed0 = closed(["step:1.1", "phase-1.md"]);

  it("asks when a step closes in a file the session edited", () => {
    let s = newSession(t0, closed0);
    s = recordEdit(s, "phase-1.md", t0 + MIN, false, closed0);
    expect(needsLog(s, closed(["step:1.1", "phase-1.md"], ["step:1.2", "phase-1.md"]), t0 + 2 * MIN, false)).toEqual({ files: ["phase-1.md"], ids: ["1.2"] });
  });

  it("does not count what a pull or someone else closed in files the session did not edit", () => {
    let s = newSession(t0, closed0);
    // Marta took D3; the pull brings it while this session edits the tasks.
    const pulled = closed(["step:1.1", "phase-1.md"], ["decision:D3", "decisions.md"]);
    s = recordEdit(s, "todo.md", t0 + MIN, false, pulled);
    expect(pending(s)).toEqual({ files: ["todo.md"], ids: [] });
    expect(needsLog(s, pulled, t0 + 2 * MIN, false)).toBeNull();
    // Seen once, it stays someone else's even if the session edits that file later.
    s = recordEdit(s, "decisions.md", t0 + 3 * MIN, false, pulled);
    expect(pending(s).ids).toEqual([]);
  });

  it("follows a step the hook moved to the archive back to the phase the session edited", () => {
    let s = newSession(t0, closed0);
    const archived = new Map([...closed0, ["step:1.2", ["done.md", "phase-1.md"]]]);
    s = recordEdit(s, "phase-1.md", t0 + MIN, false, archived);
    expect(pending(s).ids).toEqual(["1.2"]);
  });

  it("asks after enough files, or after long work on one", () => {
    let s = newSession(t0, closed0);
    s = recordEdit(s, "a.md", t0 + MIN, false, closed0);
    expect(needsLog(s, closed0, t0 + 2 * MIN, false)).toBeNull();
    expect(needsLog(s, closed0, t0 + (LOG_RULES.workMinutes + 1) * MIN, false)).not.toBeNull();
    s = recordEdit(recordEdit(s, "b.md", t0 + 2 * MIN, false, closed0), "c.md", t0 + 3 * MIN, false, closed0);
    expect(needsLog(s, closed0, t0 + 4 * MIN, false)?.files).toEqual(["a.md", "b.md", "c.md"]);
  });

  it("is quiet after an entry, during the pause, and on the second stop in a row", () => {
    const two = closed(["step:1.1", "a.md"], ["step:1.2", "a.md"]);
    let s = newSession(t0, closed0);
    s = recordEdit(s, "a.md", t0 + MIN, false, two);
    expect(needsLog(s, two, t0 + 2 * MIN, true)).toBeNull();
    s = recordEdit(s, "log/2026-11-30.md", t0 + 2 * MIN, true, two);
    expect(pending(s)).toEqual({ files: [], ids: [] });
    s = recordEdit(s, "b.md", t0 + 3 * MIN, false, two);
    const three = new Map([...two, ["step:1.3", ["b.md"]]]);
    expect(needsLog(s, three, t0 + 4 * MIN, false)).toBeNull(); // in the pause
    expect(needsLog(s, three, t0 + (LOG_RULES.pauseMinutes + 3) * MIN, false)).toEqual({ files: ["b.md"], ids: ["1.3"] });
  });

  it("reads a session file written before closedSeen and closedHere existed", () => {
    const old = { start: t0, closedAtStart: ["step:1.1"], closedLogged: [], edits: {}, lastLog: null, lastAsk: null, reported: false };
    const s = recordEdit(old, "phase-1.md", t0 + MIN, false, closed(["step:1.1", "phase-1.md"], ["step:1.2", "phase-1.md"]));
    expect(pending(s)).toEqual({ files: ["phase-1.md"], ids: ["1.2"] });
  });
});

describe("pushFolder", () => {
  it("finds the folder of a push", () => {
    expect(pushFolder("git push", "/r")).toBe("/r");
    expect(pushFolder("git status && git push origin main", "/r")).toBe("/r");
    expect(pushFolder("git -C ../other push", "/r")).toBe("/r/../other");
    expect(pushFolder('cd "/a b" && git push', "/r")).toBe("/a b");
    expect(pushFolder("cd ~/p && git push", "/r", "/home/x")).toBe("/home/x/p");
    expect(pushFolder("cd sub; git push", "/r")).toBe("/r/sub");
  });

  it("ignores what is not a push, and the explicit skip", () => {
    expect(pushFolder("git status", "/r")).toBeNull();
    expect(pushFolder("echo push", "/r")).toBeNull();
    expect(pushFolder("git stash push", "/r")).toBeNull();
    expect(pushFolder("PLANCIA_PUSH_UNCHECKED=1 git push", "/r")).toBeNull();
    // A push named inside quotes is text: a commit message, an echo.
    expect(pushFolder('git commit -m "notes; git push later"', "/r")).toBeNull();
    expect(pushFolder("echo 'then git push'", "/r")).toBeNull();
    expect(pushFolder('git commit -m "x; cd /tmp" && git -C "/a b" push', "/r")).toBe("/a b");
  });
});
