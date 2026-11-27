"use client";

import type { RelationKind } from "@plancia/core";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { counts, DEFAULT_RELATIONS, filterGraph, GRAPH_RELATION_KINDS, NO_AREA, type Graph } from "@/lib/graph";
import { cn } from "@/lib/utils";
import type { Labels } from "@/lib/data";
import { typeHex, TypeIcon, typeName } from "./type-icon";

// The graph uses canvas and window: browser only.
const GraphCanvas = dynamic(() => import("./graph-canvas"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

const KIND_NAMES: Record<RelationKind, string> = {
  cites: "Cites",
  link: "Link",
  field: "Field",
  supersedes: "Supersedes",
  contains: "Contains",
};

/** The colour of the `supersedes` edges: the accent, against the grey of the others. */
export const SUPERSEDES_COLOR = "#18181b";

function Chip({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium whitespace-nowrap transition-colors",
        "focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none",
        active ? "border-primary/30 bg-accent text-accent-foreground" : "border-border bg-card text-muted-foreground opacity-70 hover:opacity-100",
      )}
    >
      {children}
    </button>
  );
}

function ChipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
      <span className="shrink-0 text-[0.7rem] font-medium tracking-wider text-muted-foreground uppercase sm:w-16">{label}</span>
      <div className="-my-1 flex min-w-0 gap-1.5 overflow-x-auto py-1 [scrollbar-width:none]">{children}</div>
    </div>
  );
}

/** Filters, legend and canvas of the graph. It receives the whole graph from the server and filters in the browser. */
export function GraphView({ ws, graph, labels }: { ws: string; graph: Graph; labels: Labels }) {
  const allTypes = useMemo(() => counts(graph.nodes, (n) => n.type), [graph]);
  const allAreas = useMemo(() => counts(graph.nodes.filter((n) => n.type !== "id"), (n) => n.area ?? NO_AREA), [graph]);

  const [types, setTypes] = useState(() => new Set(allTypes.map(([t]) => t)));
  const [areas, setAreas] = useState<Set<string> | null>(null);
  const [relations, setRelations] = useState(() => new Set<RelationKind>(DEFAULT_RELATIONS));
  const [hideIsolated, setHideIsolated] = useState(true);

  const visible = useMemo(() => filterGraph(graph, { types, areas, relations, hideIsolated }), [graph, types, areas, relations, hideIsolated]);

  const toggle = <T,>(s: Set<T>, v: T) => {
    const n = new Set(s);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    return n;
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <Card className="min-w-0 gap-3 px-4 py-3">
        <ChipGroup label="Types">
          {allTypes.map(([t, n]) => (
            <Chip key={t} active={types.has(t)} onClick={() => setTypes(toggle(types, t))}>
              <TypeIcon type={t} size="sm" className="size-5 rounded-md [&_svg]:size-3" />
              {typeName(t, true, labels)}
              <span className="tabular-nums opacity-60">{n}</span>
            </Chip>
          ))}
        </ChipGroup>
        {allAreas.length > 1 && (
          <ChipGroup label="Areas">
            <Chip active={areas === null} onClick={() => setAreas(null)}>
              All
            </Chip>
            {allAreas.map(([a, n]) => (
              <Chip
                key={a}
                active={areas?.has(a) ?? false}
                onClick={() => {
                  const next = toggle(areas ?? new Set<string>(), a);
                  setAreas(next.size === 0 ? null : next);
                }}
              >
                {a === NO_AREA ? "No area" : a}
                <span className="tabular-nums opacity-60">{n}</span>
              </Chip>
            ))}
          </ChipGroup>
        )}
        <ChipGroup label="Relations">
          {GRAPH_RELATION_KINDS.map((t) => (
            <Chip key={t} active={relations.has(t)} onClick={() => setRelations(toggle(relations, t))}>
              <span
                className={cn("h-0.5 w-3 rounded-full", t === "contains" && "border-t border-dashed bg-transparent")}
                style={{ background: t === "supersedes" ? SUPERSEDES_COLOR : t === "contains" ? undefined : "#a1a1aa", borderColor: "#a1a1aa" }}
              />
              {KIND_NAMES[t]}
            </Chip>
          ))}
          <span className="mx-1 w-px shrink-0 self-stretch bg-border" />
          <Chip active={hideIsolated} onClick={() => setHideIsolated(!hideIsolated)} title="Hides the nodes without visible relations">
            Hide isolated
          </Chip>
        </ChipGroup>
      </Card>

      <Card className="relative h-[max(480px,calc(100dvh-360px))] min-w-0 gap-0 overflow-hidden p-0">
        {visible.nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
            No nodes with these filters. Turn some type or relation back on.
          </div>
        ) : (
          <GraphCanvas ws={ws} graph={visible} labels={labels} />
        )}
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-card/90 px-2.5 py-1.5 text-[0.7rem] text-muted-foreground backdrop-blur">
          <span className="tabular-nums">
            {visible.nodes.length} nodes · {visible.edges.length} relations
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full border border-dashed border-zinc-400" /> unresolved ID
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3 rounded-full" style={{ background: SUPERSEDES_COLOR }} /> supersedes
          </span>
          <span className="hidden sm:inline">Size = relations · click to open</span>
        </div>
        <div className="pointer-events-none absolute top-3 right-3 hidden flex-col gap-1 rounded-lg border bg-card/90 px-2.5 py-1.5 text-[0.7rem] text-muted-foreground backdrop-blur sm:flex">
          {allTypes
            .filter(([t]) => types.has(t))
            .slice(0, 8)
            .map(([t]) => (
              <span key={t} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: t === "id" ? "#e4e4e7" : typeHex(t) }} />
                {typeName(t, true, labels)}
              </span>
            ))}
        </div>
      </Card>
    </div>
  );
}
