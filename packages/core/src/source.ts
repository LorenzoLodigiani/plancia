/**
 * Where files come from. The rest of the package does not know whether it reads from disk, from a
 * checkout in the Action or from the GitHub API: that is what makes one implementation possible.
 */
export interface Source {
  /** Paths relative to the repo root, with `/` as separator. */
  list(): Promise<string[]>;
  read(path: string): Promise<string>;
}

/** In-memory source: for tests, and for the web app when it already has the files. */
export function memorySource(files: Record<string, string>): Source {
  return {
    list: async () => Object.keys(files).sort(),
    read: async (p) => {
      const t = files[p];
      if (t === undefined) throw new Error(`file not found: ${p}`);
      return t;
    },
  };
}
