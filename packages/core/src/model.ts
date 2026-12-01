import type { Role, StatusKind } from "./conventions.ts";
import type { Summary } from "./summary.ts";

/**
 * The index model: what the indexer produces and the web app reads.
 * It is always rebuilt from scratch from the repo, which stays the source of truth.
 */

export interface Document {
  /** `doc:<path>` */
  key: string;
  path: string;
  area: string | null;
  /** The `document` type that claims it (for example `log`), if any. */
  type: string | null;
  title: string;
  headings: { level: number; text: string; line: number }[];
  /** Estimated tokens to read it in full. */
  tokens: number;
  bytes: number;
  content: string;
}

export interface Item {
  /**
   * `<type>:<id>` when the item has an ID; `<type>:<path>` for a file-per-record without ID;
   * otherwise `<type>:<path>#<line>`, which changes when the file changes.
   */
  key: string;
  type: string;
  id: string | null;
  title: string;
  status: string | null;
  /**
   * What the status means (done, in progress, blocked, open, to do), decided by the indexer with the
   * schema's `status_words`. Absent when there is no status, and in indexes built before it existed.
   */
  kind?: StatusKind | null;
  fields: Record<string, unknown>;
  path: string;
  /** First line of the item in its file (1 for file-per-record). */
  line: number;
  /** Last line that belongs to the item (sub-items included). */
  endLine: number;
  area: string | null;
  /** The nearest heading or bold paragraph above the item (null for file-per-record). */
  section: string | null;
  /**
   * The document the item belongs to when it sits in another file: a done step moved to an archive keeps
   * the phase it came from, because its section there is the title of that phase's file (same type).
   * Absent when the item is at home.
   */
  home?: string | null;
  /** Registries: the other rows, in other files, that describe the same item. */
  elsewhere?: Location[];
  /**
   * Closed in a parallel worktree (1.22): the entry of `.plancia/closing/` that makes it done. Its own file
   * still has the old status until `plancia closing --write` runs on the main checkout.
   */
  closing?: { path: string; line: number; note: string | null };
}

/** Another row of the same item, with its own fields. */
export interface Location {
  path: string;
  line: number;
  endLine: number;
  section: string | null;
  fields: Record<string, unknown>;
}

export const RELATION_KINDS = ["link", "cites", "field", "contains", "supersedes"] as const;
export type RelationKind = (typeof RELATION_KINDS)[number];

export interface Relation {
  /** Key of a document or an item. */
  from: string;
  /** Key of a document or an item; `id:<ID>` when the cited ID matches no known item. */
  to: string;
  kind: RelationKind;
  /** Where the evidence of the relation is. */
  path: string;
  line: number;
  /** False when the cited ID matches no item, or more than one. */
  resolved: boolean;
}

export type DiagnosticCode =
  | "broken-link"
  | "ambiguous-id"
  | "duplicate-id"
  | "superseded-id"
  | "same-id-same-date"
  | "closing-pending"
  | "closing-unknown"
  | "empty-source"
  | "source-not-indexed"
  | "invalid-yaml"
  | "file-not-read"
  | "item-without-id"
  | "registry-merged"
  | "unresolved-citation"
  | "line-out-of-format"
  | "table-not-found"
  | "done-outside-archive"
  | "status-section-long"
  | "ids-outside-types"
  | "rollup-stale"
  | "rollup-unknown-type";

export interface Diagnostic {
  level: "error" | "warning" | "info";
  code: DiagnosticCode;
  /** In English; `params` let the screens and the CLI say it in another language (`diagnosticText`). */
  message: string;
  params?: Record<string, string | number>;
  path?: string;
  line?: number;
}

/** A recent commit, for "what changed". Only the author's name, no email. */
export interface Commit {
  sha: string;
  author: string;
  /** ISO 8601 */
  date: string;
  message: string;
  /** Files touched (at most 100). */
  files: string[];
}

/** A view declared in the schema (a kanban, for example): the app receives it with the index. */
export interface View {
  name: string;
  type: "kanban" | "table" | "roadmap" | "registry";
  of: string[];
  where?: string;
  columns: string;
  fields?: string[];
  filters?: string[];
}

/** How to show the name of a type, when the schema says so. */
export interface Label {
  singular: string;
  plural: string;
}

/**
 * The version of the index format. The API refuses a version it does not know, so an indexer and a web app
 * that are out of step say so instead of saving half an index. It changes only when a field changes meaning.
 */
export const INDEX_FORMAT = 1;

export interface Index {
  /** `INDEX_FORMAT` of the indexer that built it; absent in indexes built before it existed. */
  format?: number;
  project: string;
  /** The project's category from the schema ("business"), for the overview. */
  category?: string | null;
  /** The role of every type that has one (declared, or from its name). */
  roles?: Record<string, Role>;
  /** Numbers and entries to look at, for the overview of all projects. */
  summary?: Summary;
  /** The labels of the types declared in the schema, by type name. */
  labels: Record<string, Label>;
  documents: Document[];
  items: Item[];
  relations: Relation[];
  diagnostics: Diagnostic[];
  views: View[];
  /** Recent commits, when the indexer has git (local inspect, the CLI). */
  commits?: Commit[];
}
