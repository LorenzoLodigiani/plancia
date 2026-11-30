/**
 * A cache of the index for the commands that run many times in a row (the plugin's hooks after every edit).
 * The index is rebuilt only when the repo's state changes: the list of files with their size and time, the
 * schema, the command itself and the day (deadlines are relative to today). It lives in the git folder
 * (`.git/plancia/`), never in the working tree, and only the last state is kept.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Index } from "@plancia/core";

export interface CacheKeyInput {
  root: string;
  files: string[];
  schemaText: string;
  /** What identifies this build of the command: its own file's size and time, and the index format. */
  build: string;
  day: string;
}

/** The key of a state: a hash of every input. A file that cannot be read counts as missing. */
export function cacheKey({ root, files, schemaText, build, day }: CacheKeyInput): string {
  const h = createHash("sha256");
  h.update(`${build}\0${day}\0${schemaText}\0`);
  for (const f of files) {
    let stamp = "-";
    try {
      const s = statSync(path.join(root, f));
      stamp = `${s.size}:${s.mtimeMs}`;
    } catch {
      /* gone between the list and now */
    }
    h.update(`${f}\0${stamp}\0`);
  }
  return h.digest("hex");
}

/** The cached index for this key, or null. Any problem reading it is a miss, never an error. */
export function readCached(file: string, key: string): Index | null {
  try {
    const raw = readFileSync(file, "utf8");
    const nl = raw.indexOf("\n");
    if (raw.slice(0, nl) !== key) return null;
    return JSON.parse(raw.slice(nl + 1)) as Index;
  } catch {
    return null;
  }
}

/** Keeps the index for this key, replacing the previous one. A folder that cannot be written is ignored. */
export function writeCached(file: string, key: string, index: Index): void {
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${key}\n${JSON.stringify(index)}`);
  } catch {
    /* no cache: the next call builds again */
  }
}
