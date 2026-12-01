import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { recentCommits } from "../src/git.ts";

let dir: string;
const git = (...a: string[]) => execFileSync("git", ["-c", "user.name=Marta Rossi", "-c", "user.email=marta@example.com", ...a], { cwd: dir });

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "plancia-git-"));
  git("init", "-q", "-b", "main");
  await writeFile(path.join(dir, "a.md"), "# A\n");
  git("add", "-A");
  git("commit", "-q", "-m", "First: added A");
  await writeFile(path.join(dir, "b.md"), "# B\n");
  await writeFile(path.join(dir, "a.md"), "# A2\n");
  git("add", "-A");
  git("commit", "-q", "-m", "Second | with separators: B and A");
});
afterAll(() => rm(dir, { recursive: true, force: true }));

it("reads the latest commits with author, message and files, newest first", () => {
  const c = recentCommits(dir);
  expect(c.map((x) => x.message)).toEqual(["Second | with separators: B and A", "First: added A"]);
  expect(c[0]).toMatchObject({ author: "Marta Rossi", files: ["a.md", "b.md"] });
  expect(c[0]!.sha).toMatch(/^[0-9a-f]{40}$/);
  expect(Number.isNaN(Date.parse(c[0]!.date))).toBe(false);
  expect(JSON.stringify(c)).not.toContain("marta@example.com");
});

it("keeps to a folder inside a bigger repo, with paths relative to it", async () => {
  await mkdir(path.join(dir, "demo"));
  await writeFile(path.join(dir, "demo/c.md"), "# C\n");
  git("add", "-A");
  git("commit", "-q", "-m", "Third: the demo");
  expect(recentCommits(path.join(dir, "demo")).map((c) => [c.message, c.files])).toEqual([["Third: the demo", ["c.md"]]]);
  expect(recentCommits(dir)[0]!.files).toEqual(["demo/c.md"]);
});

it("reads the history of another commit than HEAD", () => {
  expect(recentCommits(dir, { ref: "HEAD~1" }).map((c) => c.message)).toEqual(["Second | with separators: B and A", "First: added A"]);
  expect(recentCommits(dir, { ref: "--all" })).toEqual([]);
});

it("returns an empty list outside a git repo", () => {
  expect(recentCommits(tmpdir())).toEqual([]);
});
