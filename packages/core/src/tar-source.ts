/**
 * A Source on a tar archive, gzip-compressed or not: what GitHub gives for a commit
 * (`GET /repos/{owner}/{repo}/tarball/{ref}`). The web app indexes a push with it, with no git and no disk.
 *
 * Reads the ustar format with its two extensions for long paths: pax headers (`x`, what GitHub writes)
 * and GNU long names (`L`). Only regular files are listed; directories, links and the global pax header
 * (`g`, where GitHub puts the commit) are skipped. GitHub wraps the repo in one folder
 * (`owner-repo-sha/`): `stripFirst` removes it.
 */
import { gunzipSync } from "node:zlib";
import type { Source } from "./source.ts";

const BLOCK = 512;
/** Beyond this, uncompressed, the archive is refused: a repo this large is not what Plancia is for. */
export const MAX_TAR_BYTES = 512 * 1024 * 1024;

export interface TarOptions {
  /** Remove the first folder of every path, as in GitHub's tarballs. Default true. */
  stripFirst?: boolean;
}

export function tarEntries(archive: Uint8Array, { stripFirst = true }: TarOptions = {}): Map<string, Uint8Array> {
  const gz = archive[0] === 0x1f && archive[1] === 0x8b;
  let buf: Uint8Array;
  try {
    buf = gz ? new Uint8Array(gunzipSync(archive, { maxOutputLength: MAX_TAR_BYTES })) : archive;
  } catch (e) {
    // The message reaches the screen of the index: say what the limit is, not "Cannot create a Buffer".
    if (e instanceof RangeError || (e as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") {
      throw new Error(`the repo is larger than ${MAX_TAR_BYTES / 1024 / 1024} MB uncompressed, everything in it counted (PDFs and images too): Plancia does not index a repo this large`);
    }
    throw e;
  }
  const files = new Map<string, Uint8Array>();
  const text = (from: number, len: number) => {
    const s = buf.subarray(from, from + len);
    const end = s.indexOf(0);
    return new TextDecoder().decode(end === -1 ? s : s.subarray(0, end));
  };
  let longName: string | null = null;
  let paxPath: string | null = null;
  for (let at = 0; at + BLOCK <= buf.length; ) {
    const start = at;
    const header = buf.subarray(start, start + BLOCK);
    if (header.every((b) => b === 0)) break; // end of archive
    const size = parseInt(text(start + 124, 12).trim() || "0", 8);
    const type = String.fromCharCode(header[156] ?? 0);
    const data = buf.subarray(start + BLOCK, start + BLOCK + size);
    at = start + BLOCK + Math.ceil(size / BLOCK) * BLOCK;

    if (type === "L") {
      longName = new TextDecoder().decode(data).replace(/\0+$/, "");
      continue;
    }
    if (type === "x") {
      paxPath = paxField(new TextDecoder().decode(data), "path");
      continue;
    }
    if (type === "g") continue;
    const prefix = text(start + 257, 6).startsWith("ustar") ? text(start + 345, 155) : "";
    const short = text(start, 100);
    const name = paxPath ?? longName ?? (prefix ? `${prefix}/${short}` : short);
    longName = paxPath = null;
    if (type !== "0" && type !== "\0" && type !== "7") continue; // only regular files
    const rel = stripFirst ? name.slice(name.indexOf("/") + 1) : name;
    if (!rel || rel.endsWith("/") || (stripFirst && !name.includes("/"))) continue;
    files.set(rel, data);
  }
  return files;
}

function paxField(records: string, key: string): string | null {
  // Records are "<length> <key>=<value>\n".
  for (const line of records.split("\n")) {
    const m = /^\d+ ([^=]+)=(.*)$/s.exec(line);
    if (m && m[1] === key) return m[2]!;
  }
  return null;
}

/** The files of the archive as a Source: the list is every regular file, reading decodes UTF-8. */
export function tarSource(archive: Uint8Array, options?: TarOptions): Source {
  const files = tarEntries(archive, options);
  const paths = [...files.keys()].sort();
  return {
    list: async () => paths,
    read: async (p) => {
      const f = files.get(p);
      if (!f) throw new Error(`${p}: not in the archive`);
      return new TextDecoder().decode(f);
    },
  };
}
