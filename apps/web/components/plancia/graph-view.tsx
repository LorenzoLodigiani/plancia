"use client";

import type { TipoLegame } from "@plancia/core";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { conteggi, filtraGrafo, LEGAMI_PREDEFINITI, SENZA_AREA, TIPI_LEGAME_GRAFO, type Grafo } from "@/lib/grafo";
import { cn } from "@/lib/utils";
import type { Etichette } from "@/lib/dati";
import { esadecimaleTipo, IconaTipo, nomeTipo } from "./tipo";

// Il grafo usa canvas e window: solo nel browser.
const GrafoTela = dynamic(() => import("./grafo-tela"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

const NOMI_LEGAME: Record<TipoLegame, string> = {
  cita: "Cita",
  link: "Link",
  campo: "Campo",
  sostituisce: "Sostituisce",
  contiene: "Contiene",
};

function Chip({ attivo, onClick, children, titolo }: { attivo: boolean; onClick: () => void; children: React.ReactNode; titolo?: string }) {
  return (
    <button
      type="button"
      aria-pressed={attivo}
      title={titolo}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium whitespace-nowrap transition-colors",
        "focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none",
        attivo ? "border-primary/30 bg-accent text-accent-foreground" : "border-border bg-card text-muted-foreground opacity-70 hover:opacity-100",
      )}
    >
      {children}
    </button>
  );
}

function Gruppo({ etichetta, children }: { etichetta: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
      <span className="shrink-0 text-[0.7rem] font-medium tracking-wider text-muted-foreground uppercase sm:w-14">{etichetta}</span>
      <div className="-my-1 flex min-w-0 gap-1.5 overflow-x-auto py-1 [scrollbar-width:none]">{children}</div>
    </div>
  );
}

/** Filtri, legenda e tela del grafo. Riceve il grafo intero dal server e filtra nel browser. */
export function GrafoVista({ ws, grafo, etichette }: { ws: string; grafo: Grafo; etichette: Etichette }) {
  const tuttiTipi = useMemo(() => conteggi(grafo.nodi, (n) => n.tipo), [grafo]);
  const tutteAree = useMemo(() => conteggi(grafo.nodi.filter((n) => n.tipo !== "id"), (n) => n.area ?? SENZA_AREA), [grafo]);

  const [tipi, setTipi] = useState(() => new Set(tuttiTipi.map(([t]) => t)));
  const [aree, setAree] = useState<Set<string> | null>(null);
  const [legami, setLegami] = useState(() => new Set<TipoLegame>(LEGAMI_PREDEFINITI));
  const [nascondiIsolati, setNascondiIsolati] = useState(true);

  const visibile = useMemo(() => filtraGrafo(grafo, { tipi, aree, legami, nascondiIsolati }), [grafo, tipi, aree, legami, nascondiIsolati]);

  const alterna = <T,>(s: Set<T>, v: T) => {
    const n = new Set(s);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    return n;
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <Card className="min-w-0 gap-3 px-4 py-3">
        <Gruppo etichetta="Tipi">
          {tuttiTipi.map(([t, n]) => (
            <Chip key={t} attivo={tipi.has(t)} onClick={() => setTipi(alterna(tipi, t))}>
              <IconaTipo tipo={t} dimensione="sm" className="size-5 rounded-md [&_svg]:size-3" />
              {nomeTipo(t, true, etichette)}
              <span className="tabular-nums opacity-60">{n}</span>
            </Chip>
          ))}
        </Gruppo>
        {tutteAree.length > 1 && (
          <Gruppo etichetta="Aree">
            <Chip attivo={aree === null} onClick={() => setAree(null)}>
              Tutte
            </Chip>
            {tutteAree.map(([a, n]) => (
              <Chip
                key={a}
                attivo={aree?.has(a) ?? false}
                onClick={() => {
                  const prossime = alterna(aree ?? new Set<string>(), a);
                  setAree(prossime.size === 0 ? null : prossime);
                }}
              >
                {a === SENZA_AREA ? "Senza area" : a}
                <span className="tabular-nums opacity-60">{n}</span>
              </Chip>
            ))}
          </Gruppo>
        )}
        <Gruppo etichetta="Legami">
          {TIPI_LEGAME_GRAFO.map((t) => (
            <Chip key={t} attivo={legami.has(t)} onClick={() => setLegami(alterna(legami, t))}>
              <span
                className={cn("h-0.5 w-3 rounded-full", t === "contiene" && "border-t border-dashed bg-transparent")}
                style={{ background: t === "sostituisce" ? "#7c3aed" : t === "contiene" ? undefined : "#a1a1aa", borderColor: "#a1a1aa" }}
              />
              {NOMI_LEGAME[t]}
            </Chip>
          ))}
          <span className="mx-1 w-px shrink-0 self-stretch bg-border" />
          <Chip attivo={nascondiIsolati} onClick={() => setNascondiIsolati(!nascondiIsolati)} titolo="Nasconde i nodi senza legami visibili">
            Nascondi isolati
          </Chip>
        </Gruppo>
      </Card>

      <Card className="relative h-[max(480px,calc(100dvh-360px))] min-w-0 gap-0 overflow-hidden p-0">
        {visibile.nodi.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
            Nessun nodo con questi filtri. Riattiva qualche tipo o legame.
          </div>
        ) : (
          <GrafoTela ws={ws} grafo={visibile} etichette={etichette} />
        )}
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-card/90 px-2.5 py-1.5 text-[0.7rem] text-muted-foreground backdrop-blur">
          <span className="tabular-nums">
            {visibile.nodi.length} nodi · {visibile.archi.length} legami
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full border border-dashed border-zinc-400" /> ID non risolto
          </span>
          <span className="flex items-center gap-1">
            <span className="h-0.5 w-3 rounded-full" style={{ background: "#7c3aed" }} /> sostituisce
          </span>
          <span className="hidden sm:inline">Grandezza = legami · clic per aprire</span>
        </div>
        <div className="pointer-events-none absolute top-3 right-3 hidden flex-col gap-1 rounded-lg border bg-card/90 px-2.5 py-1.5 text-[0.7rem] text-muted-foreground backdrop-blur sm:flex">
          {tuttiTipi
            .filter(([t]) => tipi.has(t))
            .slice(0, 8)
            .map(([t]) => (
              <span key={t} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: t === "id" ? "#e4e4e7" : esadecimaleTipo(t) }} />
                {nomeTipo(t, true, etichette)}
              </span>
            ))}
        </div>
      </Card>
    </div>
  );
}
