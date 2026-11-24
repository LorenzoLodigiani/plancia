import Link from "next/link";
import type { Oggetto } from "@plancia/core";
import { ArrowRight, Quote } from "lucide-react";
import { cn } from "@/lib/utils";
import { hrefOggetto } from "@/lib/percorsi";
import { dataLeggibile, senzaPrefissoId, testoPiano } from "@/lib/lavoro";
import { IdOggetto } from "./stato";

/** Una decisione in elenco: ID, titolo, data, quante fonti la citano e le sostituzioni. */
export function RigaDecisione({
  ws,
  decisione,
  citazioni,
  superataDa,
  sostituisce,
}: {
  ws: string;
  decisione: Oggetto;
  citazioni: number;
  superataDa?: Oggetto;
  sostituisce?: Oggetto[];
}) {
  const data = dataLeggibile(decisione.campi["data"]);
  return (
    <li>
      <Link
        href={hrefOggetto(ws, decisione.chiave)}
        className={cn(
          "group grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-lg px-3 py-3 transition hover:bg-accent/50 sm:grid-cols-[3.5rem_1fr_auto] sm:items-center",
          superataDa && "opacity-60 hover:opacity-100",
        )}
      >
        <span className="pt-0.5 sm:pt-0">{decisione.id ? <IdOggetto id={decisione.id} /> : <span className="inline-block w-8 text-center text-xs text-muted-foreground">—</span>}</span>
        <span className="min-w-0">
          <span className={cn("line-clamp-2 text-sm leading-snug font-medium group-hover:text-accent-foreground", superataDa && "line-through decoration-muted-foreground/50")}>
            {senzaPrefissoId(testoPiano(decisione.titolo), decisione.id)}
          </span>
          {(superataDa || (sostituisce && sostituisce.length > 0)) && (
            <span className="mt-1 flex flex-wrap gap-1.5 text-xs">
              {superataDa && (
                <span className="inline-flex items-center gap-1 rounded-sm border px-1.5 py-px font-mono text-[0.68rem] text-muted-foreground">
                  superata da <ArrowRight className="size-3" aria-hidden /> {superataDa.id ?? "una decisione più recente"}
                  {dataLeggibile(superataDa.campi["data"]) ? ` · ${dataLeggibile(superataDa.campi["data"])}` : ""}
                </span>
              )}
              {sostituisce?.map((s) => (
                <span key={s.chiave} className="inline-flex items-center gap-1 rounded-sm border border-primary/30 px-1.5 py-px font-mono text-[0.68rem] text-primary">
                  sostituisce {s.id ?? testoPiano(s.titolo).slice(0, 30)}
                  {dataLeggibile(s.campi["data"]) ? ` del ${dataLeggibile(s.campi["data"])}` : ""}
                </span>
              ))}
            </span>
          )}
        </span>
        <span className="col-start-2 flex items-center gap-3 text-xs text-muted-foreground sm:col-start-3 sm:justify-end">
          {data && <span className="whitespace-nowrap">{data}</span>}
          <span className={cn("inline-flex items-center gap-1 whitespace-nowrap tabular-nums", citazioni === 0 && "opacity-50")} title="Fonti che la citano">
            <Quote className="size-3" aria-hidden />
            {citazioni}
          </span>
        </span>
      </Link>
    </li>
  );
}
