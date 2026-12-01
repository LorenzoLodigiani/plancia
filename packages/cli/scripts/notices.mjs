// Writes THIRD-PARTY-NOTICES.md for the bundle: every package esbuild put into dist/plancia.mjs, with its
// version, its licence and the text of its licence file. Reads the metafile of the build (dist/meta.json).
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const here = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const meta = JSON.parse(readFileSync(path.join(here, "dist/meta.json"), "utf8"));

// The root of the package an input belongs to: the folder after the last node_modules/ (with its scope).
const roots = new Set();
for (const input of Object.keys(meta.inputs)) {
  const m = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(input);
  if (m) roots.add(path.resolve(here, m[1]));
}

const packages = [...roots]
  .map((dir) => {
    const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
    const file = readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\.|$)/i.test(f));
    const license = typeof pkg.license === "string" ? pkg.license : (pkg.license?.type ?? "see the package");
    return { name: pkg.name, version: pkg.version, license, text: file ? readFileSync(path.join(dir, file), "utf8").trim() : null };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

const missing = packages.filter((p) => !p.text);
const out = [
  "# Third-party notices",
  "",
  `The \`plancia\` command (\`plancia.mjs\`) is one file that bundles these ${packages.length} packages. Their licences follow; Plancia itself is under the Apache License 2.0 (LICENSE).`,
  "",
  ...packages.map((p) => `- ${p.name} ${p.version} (${p.license})`),
  "",
  ...packages.flatMap((p) => [`## ${p.name} ${p.version}`, "", `Licence: ${p.license}`, "", ...(p.text ? ["```", p.text, "```"] : ["The package ships no licence file; its package.json declares the licence above."]), ""]),
].join("\n");

for (const target of [path.join(here, "dist/THIRD-PARTY-NOTICES.md"), path.resolve(here, "../../plugin/THIRD-PARTY-NOTICES.md")]) {
  if (existsSync(path.dirname(target))) writeFileSync(target, out);
}
console.log(`THIRD-PARTY-NOTICES.md: ${packages.length} packages${missing.length ? `, ${missing.length} without a licence file (${missing.map((p) => p.name).join(", ")})` : ""}`);
