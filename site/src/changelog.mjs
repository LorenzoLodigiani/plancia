// Reads the changelog with the plancia command the plugin ships (one file, no dependencies), so the
// site uses the same rule of core as `plancia changelog` and the CHANGELOG of a release (D27).
import { execFileSync } from "node:child_process";
import path from "node:path";

export const REPO = "https://github.com/LorenzoLodigiani/plancia";
// The build runs in site/ (locally and on Vercel); the pages are bundled elsewhere, so not from import.meta.url.
const root = path.resolve(process.cwd(), "..");

export function readChangelog() {
  const out = execFileSync(process.execPath, [path.join(root, "plugin/bin/plancia.mjs"), "changelog", "--json", "--root", root], {
    encoding: "utf8",
    env: { ...process.env, PLANCIA_LANG: "en" },
    maxBuffer: 32 * 1024 * 1024,
  });
  const { entries } = JSON.parse(out);
  const byDay = new Map();
  const undated = [];
  for (const e of entries) {
    if (!e.date) undated.push(e);
    else byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  }
  const days = [...byDay.entries()].sort(([a], [b]) => (a < b ? 1 : -1));
  return { days, undated, total: entries.length };
}

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The inline Markdown of a title: `code` and **bold**, everything else as text. */
export function inline(text) {
  return escape(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}
