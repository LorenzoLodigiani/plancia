import type { Item, Relation, RelationKind } from "@plancia/core";
import type { DocumentSummary } from "./data";
import { nodeOf, nodesByKey } from "./view";

/**
 * The index as a compact graph, for the Graph screen: only the fields the drawing needs.
 * Pure functions, no network: they are tested.
 */

export interface GraphNode {
  key: string;
  /** The item type, `document` for a file, `id` for a cited ID that matches no item. */
  type: string;
  title: string;
  id: string | null;
  area: string | null;
  /** How many (distinct) edges touch the node, with the current filters. */
  degree: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  kind: RelationKind;
  /** How many occurrences of the same relation were gathered in this edge. */
  weight: number;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export const GRAPH_RELATION_KINDS: RelationKind[] = ["cites", "link", "field", "supersedes", "contains"];
/** `contains` (document → item) is only noise: it is off until asked for. */
export const DEFAULT_RELATIONS: RelationKind[] = ["cites", "link", "field", "supersedes"];

/** A node for every document, item and unresolved ID; edges gathered by (from, to, kind), without loops. */
export function buildGraph(documents: DocumentSummary[], items: Item[], relations: Relation[]): Graph {
  const nodes = nodesByKey(documents, items);
  const byEdge = new Map<string, GraphEdge>();
  for (const l of relations) {
    if (l.from === l.to) continue;
    const k = `${l.from}\u0000${l.to}\u0000${l.kind}`;
    const existing = byEdge.get(k);
    if (existing) existing.weight++;
    else byEdge.set(k, { from: l.from, to: l.to, kind: l.kind, weight: 1 });
  }
  const edges = [...byEdge.values()];

  const keys = new Set<string>(nodes.keys());
  for (const e of edges) {
    keys.add(e.from);
    keys.add(e.to);
  }
  const list: GraphNode[] = [...keys].map((k) => {
    const n = nodeOf(nodes, k);
    return { key: k, type: n.type, title: n.title, id: n.id, area: n.area, degree: 0 };
  });
  return withDegree({ nodes: list, edges }, DEFAULT_RELATIONS);
}

/** Recomputes the degree of every node counting only the edges of the given kinds. */
function withDegree(g: Graph, kinds: RelationKind[]): Graph {
  const degree = new Map<string, number>();
  for (const e of g.edges) {
    if (!kinds.includes(e.kind)) continue;
    degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
    degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
  }
  return { nodes: g.nodes.map((n) => ({ ...n, degree: degree.get(n.key) ?? 0 })), edges: g.edges };
}

export const NO_AREA = "—";

export interface Filters {
  /** Visible node types. */
  types: Set<string>;
  /** Visible areas (`NO_AREA` for nodes without area); null = all. */
  areas: Set<string> | null;
  relations: Set<RelationKind>;
  hideIsolated: boolean;
}

/**
 * The visible subgraph with the filters: nodes of the chosen types and areas, edges of the chosen kinds
 * between visible nodes, degree recomputed on the visible edges. Unresolved IDs have no area: they stay
 * visible if their type is.
 */
export function filterGraph(g: Graph, f: Filters): Graph {
  const areaOk = (n: GraphNode) => !f.areas || n.type === "id" || f.areas.has(n.area ?? NO_AREA);
  const visible = new Set(g.nodes.filter((n) => f.types.has(n.type) && areaOk(n)).map((n) => n.key));
  const edges = g.edges.filter((e) => f.relations.has(e.kind) && visible.has(e.from) && visible.has(e.to));
  const degree = new Map<string, number>();
  for (const e of edges) {
    degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
    degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
  }
  const nodes = g.nodes
    .filter((n) => visible.has(n.key))
    .map((n) => ({ ...n, degree: degree.get(n.key) ?? 0 }))
    .filter((n) => !f.hideIsolated || n.degree > 0);
  return { nodes, edges };
}

/** How many nodes per value (type or area), in decreasing order. */
export function counts(nodes: GraphNode[], value: (n: GraphNode) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const n of nodes) m.set(value(n), (m.get(value(n)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** The keys of the nodes with the highest degree: they show their label even from afar. */
export function mostConnected(nodes: GraphNode[], howMany: number): Set<string> {
  return new Set(
    [...nodes]
      .filter((n) => n.degree > 0)
      .sort((a, b) => b.degree - a.degree)
      .slice(0, howMany)
      .map((n) => n.key),
  );
}
