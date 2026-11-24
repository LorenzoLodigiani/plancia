"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { Tooltip } from "@base-ui/react/tooltip";
import { cn } from "@/lib/utils";
import { COLORE_CATEGORIA, type Categoria } from "@/lib/oggi";

/**
 * Quadretti con una scheda al passaggio del mouse. Un solo tooltip per gruppo, condiviso da tutti i quadretti
 * (handle di Base UI): compare subito e non pesa anche con centinaia di quadretti.
 */

export interface InfoQuadretto {
  chiave: string;
  href: string;
  id: string | null;
  titolo: string;
  stato: string | null;
  categoria: Categoria;
  /** Il nome del tipo come va mostrato ("Attività prodotto"). */
  tipo: string;
  /** Il gruppo del file in cui sta ("Mappa ATS Milano"). */
  sezione: string | null;
  /** Il titolo del documento ("Fase 2 · Territorio"). */
  documento: string;
  owner?: string;
  entro?: string;
  /** Quante sotto-voci contiene, se ne ha. */
  sottoVoci?: number;
}

type Maniglia = ReturnType<typeof Tooltip.createHandle<InfoQuadretto>>;
const Contesto = createContext<Maniglia | null>(null);

export function GruppoQuadretti({ children }: { children: ReactNode }) {
  const [maniglia] = useState(() => Tooltip.createHandle<InfoQuadretto>());
  return (
    <Contesto.Provider value={maniglia}>
      {children}
      <Tooltip.Root handle={maniglia}>
        {({ payload }) => (
          <Tooltip.Portal>
            <Tooltip.Positioner side="top" sideOffset={8} collisionPadding={12} className="z-50">
              <Tooltip.Popup className="w-72 max-w-[calc(100vw-2rem)] rounded-md border bg-popover p-3 text-popover-foreground shadow-lg">
                {payload && <Scheda info={payload} />}
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        )}
      </Tooltip.Root>
    </Contesto.Provider>
  );
}

function Scheda({ info }: { info: InfoQuadretto }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex items-center justify-between gap-2 font-mono text-[0.65rem] tracking-wider text-muted-foreground uppercase">
        <span className="truncate">{info.tipo}</span>
        {info.id && <span className="shrink-0 rounded-sm border px-1 normal-case">{info.id}</span>}
      </div>
      <p className="line-clamp-4 text-sm leading-snug font-medium">{info.titolo}</p>
      <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
        <dt className="text-muted-foreground">Stato</dt>
        <dd className="flex items-center gap-1.5">
          <span className={cn("size-2 rounded-[1px]", COLORE_CATEGORIA[info.categoria])} aria-hidden />
          {info.stato ?? "senza stato"}
        </dd>
        {info.sezione && (
          <>
            <dt className="text-muted-foreground">Gruppo</dt>
            <dd className="truncate">{info.sezione}</dd>
          </>
        )}
        <dt className="text-muted-foreground">In</dt>
        <dd className="truncate">{info.documento}</dd>
        {info.owner && (
          <>
            <dt className="text-muted-foreground">Owner</dt>
            <dd className="truncate">{info.owner}</dd>
          </>
        )}
        {info.entro && (
          <>
            <dt className="text-muted-foreground">Entro</dt>
            <dd className="truncate">{info.entro}</dd>
          </>
        )}
        {info.sottoVoci ? (
          <>
            <dt className="text-muted-foreground">Contiene</dt>
            <dd>{info.sottoVoci} sotto-voci</dd>
          </>
        ) : null}
      </dl>
      <p className="border-t pt-1.5 font-mono text-[0.62rem] tracking-wider text-muted-foreground uppercase">Clic per aprire la scheda</p>
    </div>
  );
}

/** Un oggetto come quadretto colorato per stato; dentro un GruppoQuadretti mostra la sua scheda. */
export function Quadretto({ info, className }: { info: InfoQuadretto; className?: string }) {
  const maniglia = useContext(Contesto);
  const classi = cn(
    "block size-3 rounded-[2px] outline-offset-1 hover:outline-2 hover:outline-zinc-900 focus-visible:outline-2 focus-visible:outline-zinc-900",
    COLORE_CATEGORIA[info.categoria],
    className,
  );
  if (!maniglia) return <Link href={info.href} className={classi} aria-label={info.titolo} />;
  return <Tooltip.Trigger handle={maniglia} payload={info} delay={0} closeDelay={0} render={<Link href={info.href} aria-label={info.titolo} />} className={classi} />;
}
