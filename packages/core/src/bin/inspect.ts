/**
 * Runs the indexer on a local folder, with no network and no database.
 *
 *   npm run inspect -- <folder> [--schema <file>] [--json <file>]
 *
 * The schema defaults to `<folder>/.plancia/schema.yaml`. Prints a compact report:
 * items by type, relations, the most cited IDs and the problems found.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildIndex, parseSchema, pruner, report } from "../index.ts";
import { recentCommits } from "../git.ts";
import { localSource } from "../local-source.ts";

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
// npm runs the script inside packages/core: paths resolve against where you called it from.
const base = process.env.INIT_CWD ?? process.cwd();
const inBase = (p: string | undefined) => (p ? path.resolve(base, p) : undefined);
const schemaFile = inBase(option("--schema"));
const jsonFile = inBase(option("--json"));
const folder = args[0];
if (!folder) {
  console.error("usage: npm run inspect -- <folder> [--schema <file>] [--json <file>]");
  process.exit(2);
}

const root = path.resolve(base, folder);
const schema = parseSchema(await readFile(schemaFile ?? path.join(root, ".plancia/schema.yaml"), "utf8"));
const t0 = performance.now();
const index = await buildIndex(localSource(root, pruner(schema)), schema);
const ms = Math.round(performance.now() - t0);

// Like the Action: when the folder is a git repo, the index also carries the latest commits.
index.commits = recentCommits(root, { days: 30, max: 400 });
if (jsonFile) await writeFile(jsonFile, JSON.stringify(index, null, 2));
console.log(report(index, ms));
