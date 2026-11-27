/**
 * Entry point of the `index` Action. Reads the schema, downloads only the declared paths, builds the
 * index with @plancia/core and sends it, compressed, to the Plancia API.
 *
 * Variables: PLANCIA_URL, PLANCIA_TOKEN, PLANCIA_SCHEMA (default .plancia/schema.yaml).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { buildIndex, parseSchema, report, type Diagnostic } from "@plancia/core";
import { recentCommits } from "@plancia/core/git";
import { applySparse, gitSource, sparsePatterns } from "./git.ts";

const url = required("PLANCIA_URL").replace(/\/$/, "");
const token = required("PLANCIA_TOKEN");
const root = process.env.GITHUB_WORKSPACE ?? process.cwd();
const schemaFile = process.env.PLANCIA_SCHEMA || ".plancia/schema.yaml";

const schema = parseSchema(await readFile(path.join(root, schemaFile), "utf8"));
const patterns = sparsePatterns(schema);
applySparse(root, patterns);
if (!patterns) console.log("Globs that do not translate to sparse-checkout: downloading the whole repo.");

const t0 = performance.now();
const index = await buildIndex(gitSource(root), schema);
const durationMs = Math.round(performance.now() - t0);
// The last 30 days of commits, for "what changed" and the activity in Today.
index.commits = recentCommits(root, { days: 30, max: 400 });
console.log(report(index, durationMs));
console.log(`${index.commits.length} commits in the last 30 days, ${index.views.length} views`);
annotate(index.diagnostics);

const body = gzipSync(JSON.stringify({ index, commit: process.env.GITHUB_SHA ?? null, durationMs }));
console.log(`\nSending ${(body.length / 1024).toFixed(0)} KB compressed to ${url}/api/index`);
// Hosts cap the size of a request (Vercel: 4.5 MB). Say it before it becomes a failed run with no reason.
const MB = 1024 * 1024;
if (body.length > 4.5 * MB) {
  console.log(`::error title=Plancia::The index is ${(body.length / MB).toFixed(1)} MB compressed: over the 4.5 MB a Vercel function accepts. Leave the heaviest folders out with "exclude" in .plancia/schema.yaml.`);
} else if (body.length > 3.5 * MB) {
  console.log(`::warning title=Plancia::The index is ${(body.length / MB).toFixed(1)} MB compressed, close to the 4.5 MB a Vercel function accepts. The heaviest documents are listed above: consider "exclude" in .plancia/schema.yaml.`);
}
const response = await fetch(`${url}/api/index`, {
  method: "POST",
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "content-encoding": "gzip" },
  body,
});
const text = await response.text();
if (!response.ok) {
  console.log(`::error::Plancia answered ${response.status}: ${text}`);
  process.exit(1);
}
console.log(`Index saved: ${text}`);

function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.log(`::error::Missing ${name}`);
    process.exit(1);
  }
  return v;
}

/** Warnings become annotations on the commit (the first 20, not to cover everything). */
function annotate(diagnostics: Diagnostic[]) {
  const clean = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  for (const d of diagnostics.filter((d) => d.level !== "info").slice(0, 20)) {
    const params = [...(d.path ? [`file=${d.path}`, `line=${d.line ?? 1}`] : []), `title=Plancia · ${d.code}`];
    console.log(`::${d.level === "error" ? "error" : "warning"} ${params.join(",")}::${clean(d.message)}`);
  }
}
