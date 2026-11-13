import Link from "next/link";
import type { Oggetto } from "@plancia/core";
import { CalendarClock, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { hrefOggetto } from "@/lib/percorsi";
import { dataScadenza, giorniA, persone } from "@/lib/vista";
import { iniziali, quando, testoPiano, tonoScadenza } from "@/lib/lavoro";
import { IdOggetto } from "./stato";
import { IconaTipo } from "./tipo";

const TONO_SCADENZA = {
  scaduta: "bg-rose-50 text-rose-700 ring-rose-200",
  vicina: "bg-amber-50 text-amber-800 ring-amber-200",
  normale: "bg-zinc-50 text-zinc-600 ring-zinc-200",
};

/** Piccoli avatar con le iniziali delle persone di un campo owner. */
export function Avatar({ owner }: { owner: unknown }) {
  const lista = persone(owner);
  if (lista.length === 0) return null;
  return (
    <span className="flex shrink-0 -space-x-1.5" title={lista.join(", ")}>
      {lista.slice(0, 3).map((p) => (
        <span
          key={p}
          className="inline-flex size-7 items-center justify-center rounded-full bg-violet-100 text-[0.65rem] font-semibold text-violet-700 ring-2 ring-card"
        >
          {iniziali(p)}
        </span>
      ))}
      {lista.length > 3 && (
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-zinc-100 text-[0.65rem] font-semibold text-zinc-600 ring-2 ring-card">
          +{lista.length - 3}
        </span>
      )}
    </span>
  );
}

/** La scadenza `entro` come pastiglia: rossa se passata, ambra entro una settimana. */
export function Scadenza({ entro, oggi }: { entro: unknown; oggi: Date }) {
  if (typeof entro !== "string" || !entro.trim()) return null;
  const data = dataScadenza(entro);
  if (!data) {
    return (
      <span className="inline-flex max-w-full items-center gap-1 truncate text-xs text-muted-foreground" title={entro}>
        <CalendarClock className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{entro}</span>
      </span>
    );
  }
  const g = giorniA(data, oggi);
  const etichetta = data.toLocaleDateString("it-IT", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <span
      className={cn("inline-flex h-5 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap ring-1 ring-inset", TONO_SCADENZA[tonoScadenza(g)])}
      title={`${entro} · ${quando(g)}`}
    >
      <CalendarClock className="size-3" aria-hidden />
      {etichetta}
    </span>
  );
}

/** Una card del kanban: compatta, cliccabile, con le informazioni che servono a decidere. */
export function CardLavoro({ ws, oggetto, oggi, mostraTipo }: { ws: string; oggetto: Oggetto; oggi: Date; mostraTipo: boolean }) {
  const file = oggetto.percorso.split("/").pop();
  return (
    <Link
      href={hrefOggetto(ws, oggetto.chiave)}
      className="group grid min-w-0 grid-cols-1 gap-2 rounded-xl bg-card p-3 text-sm ring-1 ring-foreground/8 transition hover:ring-primary/40 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex items-center gap-2">
        {mostraTipo && <IconaTipo tipo={oggetto.tipo} dimensione="sm" />}
        <IdOggetto id={oggetto.id} />
      </div>
      <p className="line-clamp-3 leading-snug font-medium text-foreground group-hover:text-accent-foreground">{testoPiano(oggetto.titolo)}</p>
      <div className="flex flex-wrap items-center justify-between gap-2 empty:hidden">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Scadenza entro={oggetto.campi["entro"]} oggi={oggi} />
          {!oggetto.campi["owner"] && !oggetto.campi["entro"] && (
            <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <FileText className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{file}</span>
            </span>
          )}
        </div>
        <Avatar owner={oggetto.campi["owner"]} />
      </div>
    </Link>
  );
}
