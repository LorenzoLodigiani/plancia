import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildIndex, parseSchema, pruner } from "@plancia/core";
import { localSource } from "@plancia/core/local";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applySparse, gitSource, sparsePatterns } from "../src/git.ts";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], { cwd, encoding: "utf8" });

describe("sparsePatterns", () => {
  it("translates the schema's globs into sparse-checkout patterns", () => {
    const s = parseSchema("project: P\nindex: ['docs/**', '*.md', '**/*.md']\nexclude: ['brain/**']\n");
    expect(sparsePatterns(s)).toEqual(["/.plancia/", "/docs/**", "/*.md", "**/*.md", "!/brain/**"]);
  });

  it("gives up when a glob does not translate", () => {
    expect(sparsePatterns(parseSchema("project: P\nindex: ['{a,b}/**']\n"))).toBeNull();
  });
});

describe("partial checkout, as in the Action", () => {
  let tmp: string;
  let clone: string;

  beforeAll(async () => {
    tmp = await mkdtemp(path.join(tmpdir(), "plancia-"));
    const origin = path.join(tmp, "origin");
    await cp(DEMO, origin, { recursive: true });
    git(origin, "init", "-q", "-b", "main");
    git(origin, "add", "-A");
    git(origin, "commit", "-q", "-m", "example");
    clone = path.join(tmp, "clone");
    // Like actions/checkout with sparse-checkout: .plancia
    git(tmp, "clone", "-q", "--no-checkout", origin, clone);
    git(clone, "sparse-checkout", "set", "--no-cone", "/.plancia/");
    git(clone, "checkout", "-q", "main");
  });

  afterAll(() => rm(tmp, { recursive: true, force: true }));

  it("downloads only the schema's paths and builds the same index as from disk", async () => {
    const schema = parseSchema(await readFile(path.join(clone, ".plancia/schema.yaml"), "utf8"));
    applySparse(clone, sparsePatterns(schema));
    expect(existsSync(path.join(clone, "work/todo.md"))).toBe(true);
    expect(existsSync(path.join(clone, "archive/plan-2025.md"))).toBe(false);

    const fromGit = await buildIndex(gitSource(clone), schema);
    const fromDisk = await buildIndex(localSource(DEMO, pruner(schema)), schema);
    expect(fromGit.documents.map((d) => d.path)).toEqual(fromDisk.documents.map((d) => d.path));
    expect(fromGit.items).toEqual(fromDisk.items);
    expect(fromGit.relations).toEqual(fromDisk.relations);
    expect(fromGit.diagnostics).toEqual(fromDisk.diagnostics);
  });
});
