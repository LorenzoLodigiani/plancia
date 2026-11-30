import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Index } from "@plancia/core";
import { cacheKey, readCached, writeCached } from "../src/cache.ts";

function repo() {
  const root = mkdtempSync(path.join(tmpdir(), "plancia-cache-"));
  writeFileSync(path.join(root, "a.md"), "- ⬜ 1.1 First\n");
  writeFileSync(path.join(root, "b.md"), "# B\n");
  return root;
}
const base = (root: string) => ({ root, files: ["a.md", "b.md"], schemaText: "types: {}", build: "1:100:1", day: "2026-11-30" });

describe("cacheKey", () => {
  it("is the same for the same state", () => {
    const root = repo();
    expect(cacheKey(base(root))).toBe(cacheKey(base(root)));
  });

  it("changes when a file changes, appears or disappears", () => {
    const root = repo();
    const before = cacheKey(base(root));
    writeFileSync(path.join(root, "a.md"), "- ✅ 1.1 First\n");
    utimesSync(path.join(root, "a.md"), new Date(), new Date(Date.now() + 5000));
    const edited = cacheKey(base(root));
    expect(edited).not.toBe(before);
    expect(cacheKey({ ...base(root), files: ["a.md"] })).not.toBe(edited);
    expect(cacheKey({ ...base(root), files: ["a.md", "b.md", "c.md"] })).not.toBe(edited);
  });

  it("changes with the schema, the build of the command and the day", () => {
    const root = repo();
    const k = cacheKey(base(root));
    expect(cacheKey({ ...base(root), schemaText: "types: { x: {} }" })).not.toBe(k);
    expect(cacheKey({ ...base(root), build: "1:101:1" })).not.toBe(k);
    expect(cacheKey({ ...base(root), day: "2026-12-01" })).not.toBe(k);
  });
});

describe("readCached / writeCached", () => {
  it("gives back the index for its key only", () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), "plancia-cache-")), "deep", "index-cache");
    const index = { format: 1, documents: [], items: [] } as unknown as Index;
    writeCached(file, "k1", index);
    expect(readCached(file, "k1")).toEqual(index);
    expect(readCached(file, "k2")).toBeNull();
  });

  it("treats a missing or broken file as a miss", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "plancia-cache-"));
    expect(readCached(path.join(dir, "none"), "k")).toBeNull();
    writeFileSync(path.join(dir, "broken"), "k\n{not json");
    expect(readCached(path.join(dir, "broken"), "k")).toBeNull();
  });
});
