import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { costruisciIndice, leggiSchema, potatura } from "@plancia/core";
import { sorgenteLocale } from "@plancia/core/locale";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applicaSparse, modelliSparse, sorgenteGit } from "../src/git.js";

const DEMO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../examples/demo");
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=prova", "-c", "user.email=prova@esempio.it", ...args], { cwd, encoding: "utf8" });

describe("modelliSparse", () => {
  it("traduce i glob dello schema in modelli sparse-checkout", () => {
    const s = leggiSchema("progetto: P\nindicizza: ['docs/**', '*.md', '**/*.md']\nescludi: ['brain/**']\n");
    expect(modelliSparse(s)).toEqual(["/.plancia/", "/docs/**", "/*.md", "**/*.md", "!/brain/**"]);
  });

  it("rinuncia se un glob non si traduce", () => {
    expect(modelliSparse(leggiSchema("progetto: P\nindicizza: ['{a,b}/**']\n"))).toBeNull();
  });
});

describe("checkout parziale, come nell'Action", () => {
  let tmp: string;
  let clone: string;

  beforeAll(async () => {
    tmp = await mkdtemp(path.join(tmpdir(), "plancia-"));
    const origine = path.join(tmp, "origine");
    await cp(DEMO, origine, { recursive: true });
    git(origine, "init", "-q", "-b", "main");
    git(origine, "add", "-A");
    git(origine, "commit", "-q", "-m", "esempio");
    clone = path.join(tmp, "clone");
    // Come actions/checkout con sparse-checkout: .plancia
    git(tmp, "clone", "-q", "--no-checkout", origine, clone);
    git(clone, "sparse-checkout", "set", "--no-cone", "/.plancia/");
    git(clone, "checkout", "-q", "main");
  });

  afterAll(() => rm(tmp, { recursive: true, force: true }));

  it("scarica solo i percorsi dello schema e produce lo stesso indice del disco", async () => {
    const schema = leggiSchema(await readFile(path.join(clone, ".plancia/schema.yaml"), "utf8"));
    applicaSparse(clone, modelliSparse(schema));
    expect(existsSync(path.join(clone, "lavoro/todo.md"))).toBe(true);
    expect(existsSync(path.join(clone, "archivio/piano-2025.md"))).toBe(false);

    const daGit = await costruisciIndice(sorgenteGit(clone), schema);
    const daDisco = await costruisciIndice(sorgenteLocale(DEMO, potatura(schema)), schema);
    expect(daGit.documenti.map((d) => d.percorso)).toEqual(daDisco.documenti.map((d) => d.percorso));
    expect(daGit.oggetti).toEqual(daDisco.oggetti);
    expect(daGit.legami).toEqual(daDisco.legami);
    expect(daGit.diagnostica).toEqual(daDisco.diagnostica);
  });
});
