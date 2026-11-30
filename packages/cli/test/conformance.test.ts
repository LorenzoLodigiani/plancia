import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildIndex, parseSchema, pruner } from "@plancia/core";
import { localSource } from "@plancia/core/local";

/**
 * One implementation, checked: the plugin's hooks still read the formats with a Python copy of the rules
 * (`plancia_schema.py`). Until they run on this CLI, the two readers must give the same items for the same
 * repo. The test runs when the Python reader is next to this repo (`../os-plugin`) or at PLANCIA_PY_READER;
 * elsewhere (CI) it is skipped. More repos to compare: PLANCIA_CONFORMANCE_REPOS, separated by `:`.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../../..");
const READER = process.env.PLANCIA_PY_READER ?? path.resolve(REPO, "../os-plugin/tools/plancia_schema.py");
const REPOS = [path.join(REPO, "examples/demo"), ...(process.env.PLANCIA_CONFORMANCE_REPOS ?? "").split(":").filter(Boolean)];

const DRIVER = `
import json, os, sys
sys.path.insert(0, sys.argv[1])
from plancia_schema import carica, oggetti
root = sys.argv[2]
schema, errore = carica(root)
if schema is None:
    sys.exit(errore)
out = []
for tipo, (_files, trovati, _lette) in oggetti(root, schema).items():
    for o in trovati:
        out.append({"type": tipo, "id": o["id"], "status": o["stato"], "path": o["path"], "line": o["riga"], "merged": "unita_a" in o})
print(json.dumps(out))
`;

interface Row {
  type: string;
  id: string | null;
  status: string | null;
  path: string;
  line: number;
}

const key = (r: Row, withStatus = true) => `${r.type} | ${r.id ?? "—"} | ${r.path}:${r.line}${withStatus ? ` | ${r.status ?? "—"}` : ""}`;

describe.skipIf(!existsSync(READER))("the Python reader of the plugin agrees with core", () => {
  for (const root of REPOS) {
    it(`on ${path.basename(root)}`, async () => {
      const schema = parseSchema(await readFile(path.join(root, ".plancia/schema.yaml"), "utf8"));
      const ix = await buildIndex(localSource(root, pruner(schema)), schema);
      // The Python reader knows the `lines`, `table` and `file-per-record` formats: those are the ones compared.
      const compared = new Set(Object.entries(schema.types).filter(([, t]) => t.format === "lines" || t.format === "table" || t.format === "file-per-record").map(([n]) => n));

      const core = new Set<string>();
      const coreMerged = new Set<string>();
      for (const o of ix.items) {
        if (!compared.has(o.type)) continue;
        core.add(key(o));
        // The other rows of a merged registry item: same item, their own place.
        for (const a of o.elsewhere ?? []) coreMerged.add(key({ ...o, path: a.path, line: a.line }, false));
      }

      const python = JSON.parse(execFileSync("python3", ["-I", "-c", DRIVER, path.dirname(READER), root], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })) as (Row & { merged: boolean })[];
      const py = new Set(python.filter((r) => !r.merged).map((r) => key(r)));
      const pyMerged = new Set(python.filter((r) => r.merged).map((r) => key(r, false)));

      const onlyCore = [...core].filter((k) => !py.has(k)).sort();
      const onlyPython = [...py].filter((k) => !core.has(k)).sort();
      expect({ onlyCore, onlyPython }).toEqual({ onlyCore: [], onlyPython: [] });
      expect([...pyMerged].sort()).toEqual([...coreMerged].sort());
    });
  }
});
