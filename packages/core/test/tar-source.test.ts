import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildIndex } from "../src/build.ts";
import { localSource } from "../src/local-source.ts";
import { parseSchema } from "../src/schema.ts";
import { tarEntries, tarSource } from "../src/tar-source.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");

/** A tarball like GitHub's: everything inside one folder, gzip-compressed, made by the system's tar. */
function tarball(files: Record<string, string>, top = "owner-repo-abc123"): Uint8Array {
  const dir = mkdtempSync(path.join(tmpdir(), "plancia-tar-"));
  for (const [p, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, top, p)), { recursive: true });
    writeFileSync(path.join(dir, top, p), content);
  }
  const out = path.join(dir, "repo.tar.gz");
  // COPYFILE_DISABLE: macOS tar would add "._" files for extended attributes; GitHub's tarballs have none.
  execFileSync("tar", ["-czf", out, "--format", "pax", "-C", dir, top], { env: { ...process.env, COPYFILE_DISABLE: "1" } });
  return new Uint8Array(readFileSync(out));
}

describe("tarSource", () => {
  it("lists the files without the top folder and reads them as text", async () => {
    const src = tarSource(tarball({ "README.md": "# Hi\n", "work/todo.md": "- [ ] T1 · Città\n", "a/b/c.txt": "x" }));
    expect(await src.list()).toEqual(["README.md", "a/b/c.txt", "work/todo.md"]);
    expect(await src.read("work/todo.md")).toBe("- [ ] T1 · Città\n");
    await expect(src.read("nope.md")).rejects.toThrow();
  });

  it("keeps long paths (pax) and empty files", () => {
    const long = `${"deep/".repeat(30)}file-with-a-long-name.md`;
    const files = tarEntries(tarball({ [long]: "long", "empty.md": "" }));
    expect(files.has(long)).toBe(true);
    expect(files.get("empty.md")?.length).toBe(0);
  });

  it("builds the same index as the folder it came from", async () => {
    const all: Record<string, string> = {};
    const disk = localSource(DEMO);
    for (const p of await disk.list()) all[p] = await disk.read(p);
    const schema = parseSchema(all[".plancia/schema.yaml"]!);
    const fromTar = await buildIndex(tarSource(tarball(all)), schema);
    const fromDisk = await buildIndex(disk, schema);
    expect(fromTar.items.map((i) => i.key)).toEqual(fromDisk.items.map((i) => i.key));
    expect(fromTar.diagnostics).toEqual(fromDisk.diagnostics);
  });
});
