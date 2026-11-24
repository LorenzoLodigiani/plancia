import type { Role } from "./conventions.ts";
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
  fields: Record<string, unknown>;
  path: string;
  /** First line of the item in its file (1 for file-per-record). */
  line: number;
  /** Last line that belongs to the item (sub-items included). */
  endLine: number;
  area: string | null;
  /** The nearest heading or bold paragraph above the item (null for file-per-record). */
  section: string | null;
  /** Registries: the other rows, in other files, that describe the same item. */
  elsewhere?: Location[];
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
  | "empty-source"
  | "source-not-indexed"
  | "invalid-yaml"
  | "item-without-id"
  | "registry-merged";

export interface Diagnostic {
  level: "error" | "warning" | "info";
  code: DiagnosticCode;
  message: string;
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

export interface Index {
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
  /** Recent commits, when the indexer has git (Action, local inspect). */
  commits?: Commit[];
}
