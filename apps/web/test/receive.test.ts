import { describe, expect, it } from "vitest";
import { checkIndex, readLimited } from "@/lib/receive";

const base = { documents: [], items: [], relations: [] };

describe("checkIndex, beyond the three tables", () => {
  it("refuses the shapes that would break a screen", () => {
    expect(checkIndex(base)).toBeNull();
    expect(checkIndex({ ...base, summary: { statuses: [], openDecisions: 0, blockers: [], deadlines: [] } })).toBeNull();
    expect(checkIndex({ ...base, summary: { statuses: "x" } })).toBe("invalid summary");
    expect(checkIndex({ ...base, diagnostics: [{ code: "x", message: "m", level: "loud" }] })).toBe("invalid diagnostics");
    expect(checkIndex({ ...base, labels: [] })).toBe("invalid labels or roles");
    expect(checkIndex({ ...base, items: [{ key: "t:1", type: "t", title: "x", path: "a.md", line: 1, endLine: 1, fields: "no" }] })).toBe("invalid item");
    expect(checkIndex({ ...base, commits: [{ sha: "a", date: "2026-12-01", message: 3 }] })).toBe("invalid commits");
    expect(checkIndex({ ...base, commits: [{ sha: "a", date: "2026-12-01", message: "m" }] })).toBe("invalid commits");
    const item = { key: "t:1", type: "t", title: "x", path: "a.md", line: 1, endLine: 1 };
    expect(checkIndex({ ...base, items: [{ ...item, line: 1.5 }] })).toBe("invalid item");
    expect(checkIndex({ ...base, items: [item, item] })).toBe("the same item key twice");
  });
});

describe("readLimited", () => {
  const post = (body: string, headers: Record<string, string> = {}) => new Request("http://localhost/x", { method: "POST", body, headers });

  it("reads a body up to the limit and refuses one beyond, declared or not", async () => {
    expect((await readLimited(post("hello"), 10))?.toString()).toBe("hello");
    expect(await readLimited(post("x".repeat(11)), 10)).toBeNull();
    expect(await readLimited(post("x", { "content-length": "999" }), 10)).toBeNull();
  });
});
