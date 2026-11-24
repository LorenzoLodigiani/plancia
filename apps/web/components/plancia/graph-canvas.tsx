"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from "react-force-graph-2d";
import { hrefChiave } from "@/lib/percorsi";
import { piuCollegati, type Grafo, type NodoGrafo } from "@/lib/grafo";
import type { Etichette } from "@/lib/dati";
import { esadecimaleTipo, nomeTipo } from "./tipo";

/**
 * La tela del grafo (canvas, solo nel browser). Si carica con next/dynamic e ssr: false da GrafoVista.
 * Disegno: nodi colorati per tipo e grandi secondo il grado, ID non risolti tratteggiati, archi sottili;
 * al passaggio del mouse il nodo e i vicini restano pieni e il resto si attenua.
 */

// `id` è riservato da force-graph: l'ID dell'oggetto viaggia come `idOggetto`.
type Nodo = NodeObject<Omit<NodoGrafo, "id"> & { idOggetto: string | null; r: number }>;
type Arco = LinkObject<Nodo, { tipo: string; peso: number }>;

const ARCO = "#d4d4d8";
const ARCO_ATTIVO = "#71717a";
const VIOLA = "#7c3aed";
const ETICHETTE_SEMPRE = 14;

const raggio = (grado: number) => 3 + Math.sqrt(grado) * 1.7;
const estremo = (x: string | number | Nodo | undefined) => (typeof x === "object" ? (x.chiave as string) : String(x));
const etichetta = (n: Nodo) => (n.idOggetto && n.tipo !== "documento" ? n.idOggetto : n.titolo.length > 30 ? `${n.titolo.slice(0, 29)}…` : n.titolo);

export default function GrafoTela({ ws, grafo, etichette }: { ws: string; grafo: Grafo; etichette: Etichette }) {
  const router = useRouter();
  const contenitore = useRef<HTMLDivElement>(null);
  const fg = useRef<ForceGraphMethods<Nodo, Arco> | undefined>(undefined);
  const [misura, setMisura] = useState({ w: 0, h: 0 });
  const [sopra, setSopra] = useState<Nodo | null>(null);
  const [punto, setPunto] = useState<{ x: number; y: number } | null>(null);
  const adattato = useRef(false);

  // Il grafo occupa tutto il contenitore e lo segue quando cambia dimensione.
  useEffect(() => {
    const el = contenitore.current;
    if (!el) return;
    // Misura subito, senza aspettare il primo avviso del ResizeObserver.
    const r = el.getBoundingClientRect();
    setMisura({ w: Math.floor(r.width), h: Math.floor(r.height) });
    const ro = new ResizeObserver(([e]) => setMisura({ w: Math.floor(e!.contentRect.width), h: Math.floor(e!.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // force-graph modifica gli oggetti che riceve (x, y, vx…): gli si danno copie, rifatte quando cambiano i filtri.
  const dati = useMemo(() => {
    const nodi: Nodo[] = grafo.nodi.map(({ id, ...n }) => ({ ...n, idOggetto: id, r: raggio(n.grado) }));
    const links: Arco[] = grafo.archi.map((a) => ({ source: a.da, target: a.a, tipo: a.tipo, peso: a.peso }));
    return { nodes: nodi, links };
  }, [grafo]);

  const vicini = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const a of grafo.archi) {
      m.set(a.da, (m.get(a.da) ?? new Set()).add(a.a));
      m.set(a.a, (m.get(a.a) ?? new Set()).add(a.da));
    }
    return m;
  }, [grafo]);

  // Da lontano si leggono solo gli ID più collegati (corti); i titoli dei documenti allo zoom o al passaggio.
  const sempreEtichetta = useMemo(
    () => piuCollegati(grafo.nodi.filter((n) => n.id && n.tipo !== "documento" && n.tipo !== "id"), ETICHETTE_SEMPRE),
    [grafo],
  );

  // Forze un po' più larghe del default, perché trecento nodi non diventino un gomitolo.
  useEffect(() => {
    const g = fg.current;
    if (!g) return;
    (g.d3Force("charge") as unknown as { strength: (s: number) => void; distanceMax: (d: number) => void } | undefined)?.strength(-80);
    (g.d3Force("charge") as unknown as { distanceMax: (d: number) => void } | undefined)?.distanceMax(360);
    (g.d3Force("link") as unknown as { distance: (d: number) => void } | undefined)?.distance(44);
    adattato.current = false;
    g.d3ReheatSimulation();
    // Dopo il riscaldamento le posizioni ci sono già: si inquadra subito, poi di nuovo quando si assesta.
    const t = setTimeout(() => fg.current?.zoomToFit(0, 40), 60);
    return () => clearTimeout(t);
  }, [dati, misura.w > 0]);

  const attivo = (chiave: string) => !sopra || sopra.chiave === chiave || vicini.get(sopra.chiave as string)?.has(chiave);

  return (
    <div ref={contenitore} className="relative h-full w-full" onMouseLeave={() => setSopra(null)}>
      {misura.w > 0 && (
        <ForceGraph2D<Nodo, Arco>
          ref={fg}
          width={misura.w}
          height={misura.h}
          graphData={dati}
          nodeId="chiave"
          backgroundColor="#ffffff"
          warmupTicks={120}
          cooldownTicks={90}
          d3AlphaDecay={0.035}
          onEngineStop={() => {
            if (adattato.current) return;
            adattato.current = true;
            fg.current?.zoomToFit(400, 36);
          }}
          linkColor={(l) => {
            const da = estremo(l.source);
            const a = estremo(l.target);
            const tocca = sopra && (da === sopra.chiave || a === sopra.chiave);
            if (l.tipo === "sostituisce") return sopra && !tocca ? "rgba(124,58,237,0.15)" : VIOLA;
            if (tocca) return ARCO_ATTIVO;
            return sopra ? "rgba(212,212,216,0.25)" : ARCO;
          }}
          linkWidth={(l) => (l.tipo === "sostituisce" ? 1.6 : 0.5 + Math.min(1.2, Math.log2(l.peso) * 0.4))}
          linkDirectionalArrowLength={(l) => (l.tipo === "contiene" ? 0 : 2.6)}
          linkDirectionalArrowRelPos={1}
          linkDirectionalArrowColor={(l) => (l.tipo === "sostituisce" ? VIOLA : sopra ? ARCO_ATTIVO : "#a1a1aa")}
          linkLineDash={(l) => (l.tipo === "contiene" ? [2, 2] : null)}
          nodeCanvasObject={(n, ctx, scala) => {
            const x = n.x ?? 0;
            const y = n.y ?? 0;
            const pieno = attivo(n.chiave as string);
            ctx.globalAlpha = pieno ? 1 : 0.12;
            ctx.beginPath();
            ctx.arc(x, y, n.r, 0, 2 * Math.PI);
            if (n.tipo === "id") {
              ctx.fillStyle = "#ffffff";
              ctx.fill();
              ctx.setLineDash([1.5, 1.5]);
              ctx.strokeStyle = "#a1a1aa";
              ctx.lineWidth = 1 / Math.max(scala, 0.6);
              ctx.stroke();
              ctx.setLineDash([]);
            } else {
              ctx.fillStyle = esadecimaleTipo(n.tipo);
              ctx.fill();
              ctx.strokeStyle = "#ffffff";
              ctx.lineWidth = 1.2 / Math.max(scala, 0.6);
              ctx.stroke();
            }
            if (sopra?.chiave === n.chiave) {
              ctx.beginPath();
              ctx.arc(x, y, n.r + 3 / scala, 0, 2 * Math.PI);
              ctx.strokeStyle = VIOLA;
              ctx.lineWidth = 1.5 / scala;
              ctx.stroke();
            }
            const mostra = sopra ? pieno : sempreEtichetta.has(n.chiave as string) || scala > 2.6;
            if (mostra) {
              const px = Math.max(10 / scala, 2.2);
              ctx.font = `500 ${px}px ui-sans-serif, system-ui, sans-serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "top";
              const testo = etichetta(n);
              const ty = y + n.r + 2 / scala;
              ctx.lineWidth = 3 / scala;
              ctx.strokeStyle = "rgba(255,255,255,0.92)";
              ctx.strokeText(testo, x, ty);
              ctx.fillStyle = "#3f3f46";
              ctx.fillText(testo, x, ty);
            }
            ctx.globalAlpha = 1;
          }}
          nodePointerAreaPaint={(n, colore, ctx) => {
            ctx.fillStyle = colore;
            ctx.beginPath();
            ctx.arc(n.x ?? 0, n.y ?? 0, n.r + 2, 0, 2 * Math.PI);
            ctx.fill();
          }}
          onNodeHover={(n) => {
            setSopra(n ?? null);
            if (n && fg.current) setPunto(fg.current.graph2ScreenCoords(n.x ?? 0, n.y ?? 0));
            if (contenitore.current) contenitore.current.style.cursor = n ? "pointer" : "";
          }}
          onNodeClick={(n) => router.push(hrefChiave(ws, n.chiave as string))}
        />
      )}
      {sopra && punto && (
        <div
          className="pointer-events-none absolute z-10 max-w-64 -translate-x-1/2 -translate-y-full rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: punto.x, top: punto.y - (sopra.r ?? 4) * 2 - 6 }}
        >
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full" style={{ background: sopra.tipo === "id" ? "#a1a1aa" : esadecimaleTipo(sopra.tipo) }} />
            {nomeTipo(sopra.tipo, false, etichette)}
            {sopra.idOggetto && sopra.tipo !== "id" && <span className="font-mono">{sopra.idOggetto}</span>}
            <span className="tabular-nums">· {sopra.grado} legami</span>
          </div>
          <div className="mt-0.5 font-medium text-popover-foreground">{sopra.titolo}</div>
        </div>
      )}
    </div>
  );
}
