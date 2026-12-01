// Reads the changelog with the plancia command the plugin ships (one file, no dependencies), so the
// site uses the same rule of core as `plancia changelog` and the CHANGELOG of a release (D27). It starts on
// the day of the launch, `config.changelogSince` of the root package.json (D46); until that is set, it is empty.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

// The build runs in site/ (locally and on Vercel); the pages are bundled elsewhere, so not from import.meta.url.
const root = path.resolve(process.cwd(), "..");

export function readChangelog() {
  const since = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).config?.changelogSince;
  if (!since) return { days: [], total: 0 };
  const out = execFileSync(process.execPath, [path.join(root, "plugin/bin/plancia.mjs"), "changelog", "--json", "--since", since, "--root", root], {
    encoding: "utf8",
    env: { ...process.env, PLANCIA_LANG: "en" },
    maxBuffer: 32 * 1024 * 1024,
  });
  const { entries } = JSON.parse(out);
  const byDay = new Map();
  for (const e of entries) if (e.date) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const days = [...byDay.entries()].sort(([a], [b]) => (a < b ? 1 : -1));
  return { days, total: days.reduce((n, [, list]) => n + list.length, 0) };
}

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The inline Markdown of a title: `code` and **bold**, everything else as text. */
export function inline(text) {
  return escape(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}
