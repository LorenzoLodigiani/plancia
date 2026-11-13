import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { commitRecenti } from "../src/git.ts";

let dir: string;
const git = (...a: string[]) => execFileSync("git", ["-c", "user.name=Marta Rossi", "-c", "user.email=marta@esempio.it", ...a], { cwd: dir });

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "plancia-git-"));
  git("init", "-q", "-b", "main");
  await writeFile(path.join(dir, "a.md"), "# A\n");
  git("add", "-A");
  git("commit", "-q", "-m", "Primo: aggiunto A");
  await writeFile(path.join(dir, "b.md"), "# B\n");
  await writeFile(path.join(dir, "a.md"), "# A2\n");
  git("add", "-A");
  git("commit", "-q", "-m", "Secondo | con separatori: B e A");
});
afterAll(() => rm(dir, { recursive: true, force: true }));

it("legge gli ultimi commit con autore, messaggio e file, dal più recente", () => {
  const c = commitRecenti(dir);
  expect(c.map((x) => x.messaggio)).toEqual(["Secondo | con separatori: B e A", "Primo: aggiunto A"]);
  expect(c[0]).toMatchObject({ autore: "Marta Rossi", file: ["a.md", "b.md"] });
  expect(c[0]!.sha).toMatch(/^[0-9a-f]{40}$/);
  expect(Number.isNaN(Date.parse(c[0]!.data))).toBe(false);
  expect(JSON.stringify(c)).not.toContain("marta@esempio.it");
});

it("restituisce un elenco vuoto fuori da un repo git", () => {
  expect(commitRecenti(tmpdir())).toEqual([]);
});
