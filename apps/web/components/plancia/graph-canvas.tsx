"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from "react-force-graph-2d";
import { hrefKey } from "@/lib/paths";
import { mostConnected, type Graph, type GraphNode } from "@/lib/graph";
import type { Labels } from "@/lib/data";
import { useText } from "./lang";
import { typeHex, typeName } from "./type-icon";

/**
 * The canvas of the graph (browser only). GraphView loads it with next/dynamic and ssr: false.
 * Drawing: nodes coloured by type and sized by degree, unresolved IDs dashed, thin edges;
 * on hover the node and its neighbours stay full and the rest fades.
 */

// `id` is reserved by force-graph: the item's ID travels as `itemId`.
type CanvasNode = NodeObject<Omit<GraphNode, "id"> & { itemId: string | null; r: number }>;
type CanvasEdge = LinkObject<CanvasNode, { kind: string; weight: number }>;

const EDGE = "#d4d4d8";
const EDGE_ACTIVE = "#71717a";
const ACCENT = "#18181b";
const ALWAYS_LABELLED = 14;

const radiusOf = (degree: number) => 3 + Math.sqrt(degree) * 1.7;
const endOf = (x: string | number | CanvasNode | undefined) => (typeof x === "object" ? (x.key as string) : String(x));
const labelOf = (n: CanvasNode) => (n.itemId && n.type !== "document" ? n.itemId : n.title.length > 30 ? `${n.title.slice(0, 29)}…` : n.title);

export default function GraphCanvas({ ws, graph, labels }: { ws: string; graph: Graph; labels: Labels }) {
  const router = useRouter();
  const { lang } = useText();
  const container = useRef<HTMLDivElement>(null);
  const fg = useRef<ForceGraphMethods<CanvasNode, CanvasEdge> | undefined>(undefined);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hovered, setHovered] = useState<CanvasNode | null>(null);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const fitted = useRef(false);

  // The graph fills its container and follows it when it changes size.
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    // Measure at once, without waiting for the first ResizeObserver call.
    const r = el.getBoundingClientRect();
    setSize({ w: Math.floor(r.width), h: Math.floor(r.height) });
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e!.contentRect.width), h: Math.floor(e!.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // force-graph mutates the objects it receives (x, y, vx…): it gets copies, rebuilt when the filters change.
  const data = useMemo(() => {
    const nodes: CanvasNode[] = graph.nodes.map(({ id, ...n }) => ({ ...n, itemId: id, r: radiusOf(n.degree) }));
    const links: CanvasEdge[] = graph.edges.map((e) => ({ source: e.from, target: e.to, kind: e.kind, weight: e.weight }));
    return { nodes, links };
  }, [graph]);

  const neighbours = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of graph.edges) {
      m.set(e.from, (m.get(e.from) ?? new Set()).add(e.to));
      m.set(e.to, (m.get(e.to) ?? new Set()).add(e.from));
    }
    return m;
  }, [graph]);

  // From afar only the most connected IDs (short) are readable; document titles on zoom or hover.
  const alwaysLabelled = useMemo(
    () => mostConnected(graph.nodes.filter((n) => n.id && n.type !== "document" && n.type !== "id"), ALWAYS_LABELLED),
    [graph],
  );

  // Forces a little wider than the default, so that three hundred nodes do not become a ball of yarn.
  useEffect(() => {
    const g = fg.current;
    if (!g) return;
    (g.d3Force("charge") as unknown as { strength: (s: number) => void; distanceMax: (d: number) => void } | undefined)?.strength(-80);
    (g.d3Force("charge") as unknown as { distanceMax: (d: number) => void } | undefined)?.distanceMax(360);
    (g.d3Force("link") as unknown as { distance: (d: number) => void } | undefined)?.distance(44);
    fitted.current = false;
    g.d3ReheatSimulation();
    // After the warm-up the positions are already there: frame at once, then again when it settles.
    const t = setTimeout(() => fg.current?.zoomToFit(0, 40), 60);
    return () => clearTimeout(t);
  }, [data, size.w > 0]);

  const isActive = (key: string) => !hovered || hovered.key === key || neighbours.get(hovered.key as string)?.has(key);

  return (
    <div ref={container} className="relative h-full w-full" onMouseLeave={() => setHovered(null)}>
      {size.w > 0 && (
        <ForceGraph2D<CanvasNode, CanvasEdge>
          ref={fg}
          width={size.w}
          height={size.h}
          graphData={data}
          nodeId="key"
          backgroundColor="#ffffff"
          warmupTicks={120}
          cooldownTicks={90}
          d3AlphaDecay={0.035}
          onEngineStop={() => {
            if (fitted.current) return;
            fitted.current = true;
            fg.current?.zoomToFit(400, 36);
          }}
          linkColor={(l) => {
            const from = endOf(l.source);
            const to = endOf(l.target);
            const touches = hovered && (from === hovered.key || to === hovered.key);
            if (l.kind === "supersedes") return hovered && !touches ? "rgba(24,24,27,0.15)" : ACCENT;
            if (touches) return EDGE_ACTIVE;
            return hovered ? "rgba(212,212,216,0.25)" : EDGE;
          }}
          linkWidth={(l) => (l.kind === "supersedes" ? 1.6 : 0.5 + Math.min(1.2, Math.log2(l.weight) * 0.4))}
          linkDirectionalArrowLength={(l) => (l.kind === "contains" ? 0 : 2.6)}
          linkDirectionalArrowRelPos={1}
          linkDirectionalArrowColor={(l) => (l.kind === "supersedes" ? ACCENT : hovered ? EDGE_ACTIVE : "#a1a1aa")}
          linkLineDash={(l) => (l.kind === "contains" ? [2, 2] : null)}
          nodeCanvasObject={(n, ctx, scale) => {
            const x = n.x ?? 0;
            const y = n.y ?? 0;
            const full = isActive(n.key as string);
            ctx.globalAlpha = full ? 1 : 0.12;
            ctx.beginPath();
            ctx.arc(x, y, n.r, 0, 2 * Math.PI);
            if (n.type === "id") {
              ctx.fillStyle = "#ffffff";
              ctx.fill();
              ctx.setLineDash([1.5, 1.5]);
              ctx.strokeStyle = "#a1a1aa";
              ctx.lineWidth = 1 / Math.max(scale, 0.6);
              ctx.stroke();
              ctx.setLineDash([]);
            } else {
              ctx.fillStyle = typeHex(n.type);
              ctx.fill();
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = 1.2 / Math.max(scale, 0.6);
              ctx.stroke();
            }
            if (hovered?.key === n.key) {
              ctx.beginPath();
              ctx.arc(x, y, n.r + 3 / scale, 0, 2 * Math.PI);
              ctx.strokeStyle = ACCENT;
              ctx.lineWidth = 1.5 / scale;
              ctx.stroke();
            }
            const show = hovered ? full : alwaysLabelled.has(n.key as string) || scale > 2.6;
            if (show) {
              const px = Math.max(10 / scale, 2.2);
              ctx.font = `500 ${px}px ui-sans-serif, system-ui, sans-serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "top";
              const text = labelOf(n);
              const ty = y + n.r + 2 / scale;
              ctx.lineWidth = 3 / scale;
              ctx.strokeStyle = "rgba(255,255,255,0.92)";
              ctx.strokeText(text, x, ty);
              ctx.fillStyle = "#3f3f46";
              ctx.fillText(text, x, ty);
            }
            ctx.globalAlpha = 1;
          }}
          nodePointerAreaPaint={(n, color, ctx) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(n.x ?? 0, n.y ?? 0, n.r + 2, 0, 2 * Math.PI);
            ctx.fill();
          }}
          onNodeHover={(n) => {
            setHovered(n ?? null);
            if (n && fg.current) setPoint(fg.current.graph2ScreenCoords(n.x ?? 0, n.y ?? 0));
            if (container.current) container.current.style.cursor = n ? "pointer" : "";
          }}
          onNodeClick={(n) => router.push(hrefKey(ws, n.key as string))}
        />
      )}
      {hovered && point && (
        <div
          className="pointer-events-none absolute z-10 max-w-64 -translate-x-1/2 -translate-y-full rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: point.x, top: point.y - (hovered.r ?? 4) * 2 - 6 }}
        >
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full" style={{ background: hovered.type === "id" ? "#a1a1aa" : typeHex(hovered.type) }} />
            {typeName(hovered.type, false, labels, lang)}
            {hovered.itemId && hovered.type !== "id" && <span className="font-mono">{hovered.itemId}</span>}
            <span className="tabular-nums">· {hovered.degree} relations</span>
          </div>
          <div className="mt-0.5 font-medium text-popover-foreground">{hovered.title}</div>
        </div>
      )}
    </div>
  );
}
