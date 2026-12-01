import { readFile } from "node:fs/promises";
import { summarize as computeSummary, type Commit, type Diagnostic, type Document, type Index, type Item, type Label, type Relation, type Role, type Summary, type View } from "@plancia/core";
import { cache } from "react";
import { ilikeAny } from "./search";
import { previewActive, userClient } from "./supabase";
import { plain } from "./view";

/**
 * Where pages read the index from. Two implementations with the same shape: Supabase (production, with
 * the user's row level security) and a JSON file produced by `npm run inspect -- --json` (local preview,
 * no network and no sign-in). Pages do not know which one they use.
 */

export interface Workspace {
  id: string;
  name: string;
  repo: string;
  branch: string;
  /** Why the last push was not indexed, when it was not; the screens say it. */
  index_error?: string | null;
  index_error_at?: string | null;
  index_error_commit?: string | null;
}

export interface Indexing {
  received_at: string;
  commit_sha: string | null;
  duration_ms: number | null;
  documents: number;
  items: number;
  relations: number;
  diagnostics: Diagnostic[];
  /** The views declared in the schema (kanban, roadmap…). */
  views: View[];
  /** The labels of the types declared in the schema ("Business task"). */
  labels: Labels;
  /** The project's category from the schema ("business"); null if absent. */
  category: string | null;
  /** The role of the types (task, decision, blocker); empty in older indexes, and then the name counts. */
  roles: Record<string, Role>;
  /** For the overview; null for indexes sent before it existed. */
  summary: Summary | null;
}

/** The labels of the types by type name; types without a label are absent. */
export type Labels = Record<string, Label>;

/** A document without its content: for lists, graph and titles. */
export type DocumentSummary = Omit<Document, "content">;

export interface DataSource {
  workspaces(): Promise<Workspace[]>;
  workspace(id: string): Promise<Workspace | null>;
  latestIndexing(id: string): Promise<Indexing | null>;
  documents(id: string): Promise<DocumentSummary[]>;
  document(id: string, path: string): Promise<Document | null>;
  items(id: string): Promise<Item[]>;
  relations(id: string): Promise<Relation[]>;
  /** The documents that contain the text (case-insensitive), with their content for the excerpt. */
  searchDocuments(id: string, text: string): Promise<Document[]>;
  /** The commits since the given moment, newest first (at most 1000). */
  commits(id: string, since: Date): Promise<Commit[]>;
}

export const dataSource = cache(async (): Promise<DataSource> => (previewActive() ? previewSource() : supabaseSource()));

/** The latest indexing run, once per request: the layout, pages and components all ask for it. */
export const latestOf = cache(async (ws: string) => (await dataSource()).latestIndexing(ws));

/** The workspace's type labels, once per request: server components ask for them on their own. */
export const labelsOf = cache(async (ws: string): Promise<Labels> => (await latestOf(ws))?.labels ?? {});

/** The workspace's type roles; with `roleOf()` an older index, without roles, falls back to the type name. */
export const rolesOf = cache(async (ws: string): Promise<Record<string, Role>> => (await latestOf(ws))?.roles ?? {});

// ---------------------------------------------------------------- Supabase

type Client = Awaited<ReturnType<typeof userClient>>;
const DOC_COLUMNS = "key, path, area, type, title, headings, tokens, bytes";

/** PostgREST returns at most 1000 rows per request: read in pages. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

interface ItemRow extends Omit<Item, "endLine"> {
  end_line: number;
}
const fromItemRow = ({ end_line, ...o }: ItemRow): Item => forScreen({ ...o, endLine: end_line });

/* Pages of 1000 rows need an order that ties never shuffle: the key for items, every column for relations. */

/** Item titles come from Markdown lines: on screen they go without asterisks and backticks. */
const forScreen = <T extends { title: string }>(o: T): T => ({ ...o, title: plain(o.title) });

/** Summary entries have Markdown titles too. */
function indexingForScreen(i: Indexing): Indexing {
  const s = i.summary;
  return { ...i, summary: s ? { ...s, blockers: s.blockers.map(forScreen), deadlines: s.deadlines.map(forScreen) } : null };
}

async function supabaseSource(): Promise<DataSource> {
  const db: Client = await userClient();
  return {
    async workspaces() {
      const { data, error } = await db.from("workspace").select("id, name, repo, branch").order("name");
      if (error) throw new Error(error.message);
      return data;
    },
    async workspace(id) {
      const { data, error } = await db.from("workspace").select("id, name, repo, branch, index_error, index_error_at, index_error_commit").eq("id", id).maybeSingle();
      if (!error) return data;
      // A database without migration 20261201120000 yet: the workspace without its last failure.
      const { data: older } = await db.from("workspace").select("id, name, repo, branch").eq("id", id).maybeSingle();
      return older;
    },
    async latestIndexing(id) {
      const { data } = await db
        .from("indexing")
        .select("received_at, commit_sha, duration_ms, documents, items, relations, diagnostics, views, labels, category, roles, summary")
        .eq("workspace_id", id)
        .order("received_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data ? indexingForScreen(data as Indexing) : null;
    },
    documents: (id) => all<DocumentSummary>((from, to) => db.from("document").select(DOC_COLUMNS).eq("workspace_id", id).order("path").range(from, to)),
    async document(id, path) {
      const { data } = await db.from("document").select(`${DOC_COLUMNS}, content`).eq("workspace_id", id).eq("path", path).maybeSingle();
      return data as Document | null;
    },
    async items(id) {
      const rows = await all<ItemRow>((from, to) =>
        db.from("item").select("key, type, id, title, status, kind, fields, path, line, end_line, area, section, home, elsewhere").eq("workspace_id", id).order("path").order("line").order("key").range(from, to),
      );
      return rows.map(fromItemRow);
    },
    relations: (id) =>
      all<Relation>((from, to) =>
        db.from("relation").select("from, to, kind, path, line, resolved").eq("workspace_id", id).order("from").order("to").order("kind").order("path").order("line").range(from, to),
      ),
    async searchDocuments(id, text) {
      const { data, error } = await db
        .from("document")
        .select(`${DOC_COLUMNS}, content`)
        .eq("workspace_id", id)
        .or(ilikeAny(["content", "title"], text))
        .limit(50);
      if (error) throw new Error(error.message);
      return data as Document[];
    },
    async commits(id, since) {
      const { data, error } = await db
        .from("commit_log")
        .select("sha, author, date, message, files")
        .eq("workspace_id", id)
        .gte("date", since.toISOString())
        .order("date", { ascending: false })
        .limit(1000);
      if (error) throw new Error(error.message);
      return data as Commit[];
    },
  };
}

// ---------------------------------------------------------------- local preview

export const PREVIEW_ID = "preview";

/**
 * One or more indexes, comma-separated (`PLANCIA_PREVIEW=/tmp/a.json,/tmp/b.json`): the first is
 * `/w/preview`, the others `/w/preview-2`, `/w/preview-3`… So the overview can be tried too.
 */
async function previewSource(): Promise<DataSource> {
  const files = process.env.PLANCIA_PREVIEW!.split(",").map((f) => f.trim()).filter(Boolean);
  const indexes = new Map<string, { ws: Workspace; index: Index }>();
  for (const [i, f] of files.entries()) {
    const index = JSON.parse(await readFile(f, "utf8")) as Index;
    const id = i === 0 ? PREVIEW_ID : `${PREVIEW_ID}-${i + 1}`;
    indexes.set(id, { ws: { id, name: `${index.project} (preview)`, repo: "preview/local", branch: "main" }, index });
  }
  const of = (id: string) => indexes.get(id)?.index;
  return {
    workspaces: async () => [...indexes.values()].map((x) => x.ws).sort((a, b) => a.name.localeCompare(b.name)),
    workspace: async (id) => indexes.get(id)?.ws ?? null,
    latestIndexing: async (id) => {
      const index = of(id);
      if (!index) return null;
      return indexingForScreen({
        received_at: new Date().toISOString(),
        commit_sha: null,
        duration_ms: null,
        documents: index.documents.length,
        items: index.items.length,
        relations: index.relations.length,
        diagnostics: index.diagnostics,
        views: index.views ?? [],
        labels: index.labels ?? {},
        category: index.category ?? null,
        roles: index.roles ?? {},
        // A JSON produced before the summary existed: compute it here, with the same function.
        summary: index.summary ?? computeSummary(index.items, index.roles ?? {}),
      });
    },
    documents: async (id) => (of(id)?.documents ?? []).map(({ content: _c, ...d }) => d),
    document: async (id, path) => of(id)?.documents.find((d) => d.path === path) ?? null,
    items: async (id) => (of(id)?.items ?? []).map(forScreen),
    relations: async (id) => of(id)?.relations ?? [],
    searchDocuments: async (id, text) => {
      const t = text.toLowerCase();
      return (of(id)?.documents ?? []).filter((d) => d.content.toLowerCase().includes(t) || d.title.toLowerCase().includes(t)).slice(0, 50);
    },
    commits: async (id, since) =>
      (of(id)?.commits ?? []).filter((c) => new Date(c.date) >= since).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 1000),
  };
}
