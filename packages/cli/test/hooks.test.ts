import { describe, expect, it } from "vitest";
import type { Index } from "@plancia/core";
import { closedKeys, isLog, LOG_RULES, needsLog, newSession, pending, pushFolder, recordEdit } from "../src/hooks.ts";

const MIN = 60_000;
const item = (key: string, id: string | null, kind: string) => ({ key, id, kind, status: kind }) as unknown as Index["items"][number];
const index = (...items: Index["items"]) => ({ items }) as Pick<Index, "items">;

describe("closedKeys", () => {
  it("counts done items with an ID, not superseded versions", () => {
    const ix = index(item("step:1.1", "1.1", "done"), item("step:1.2", "1.2", "todo"), item("decision:D1@a.md#3", "D1", "done"), item("doc:x#4", null, "done"));
    expect([...closedKeys(ix)]).toEqual(["step:1.1"]);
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
  const closed0 = new Set(["step:1.1"]);

  it("asks when a step closes in the session", () => {
    let s = newSession(t0, closed0);
    s = recordEdit(s, "product/phase-1.md", t0 + MIN, false, closed0);
    const closed = new Set(["step:1.1", "step:1.2"]);
    expect(needsLog(s, closed, t0 + 2 * MIN, false)).toEqual({ files: ["product/phase-1.md"], ids: ["1.2"] });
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
    const closed = new Set(["step:1.1", "step:1.2"]);
    let s = newSession(t0, closed0);
    s = recordEdit(s, "a.md", t0 + MIN, false, closed);
    expect(needsLog(s, closed, t0 + 2 * MIN, true)).toBeNull();
    s = recordEdit(s, "log/2026-11-30.md", t0 + 2 * MIN, true, closed);
    expect(pending(s, closed)).toEqual({ files: [], ids: [] });
    s = recordEdit(s, "b.md", t0 + 3 * MIN, false, closed);
    expect(needsLog(s, new Set([...closed, "step:1.3"]), t0 + 4 * MIN, false)).toBeNull(); // in the pause
    expect(needsLog(s, new Set([...closed, "step:1.3"]), t0 + (LOG_RULES.pauseMinutes + 3) * MIN, false)).toEqual({ files: ["b.md"], ids: ["1.3"] });
  });
});

describe("pushFolder", () => {
  it("finds the folder of a push", () => {
    expect(pushFolder("git push", "/r")).toBe("/r");
    expect(pushFolder("git status && git push origin main", "/r")).toBe("/r");
    expect(pushFolder("git -C ../other push", "/r")).toBe("/r/../other");
    expect(pushFolder('cd "/a b" && git push', "/r")).toBe("/a b");
    expect(pushFolder("cd ~/p && git push", "/r", "/home/x")).toBe("/home/x/p");
  });

  it("ignores what is not a push, and the explicit skip", () => {
    expect(pushFolder("git status", "/r")).toBeNull();
    expect(pushFolder("echo push", "/r")).toBeNull();
    expect(pushFolder("git stash push", "/r")).toBeNull();
    expect(pushFolder("PLANCIA_PUSH_UNCHECKED=1 git push", "/r")).toBeNull();
  });
});
