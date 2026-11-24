import Link from "next/link";
import { etichetteDi } from "@/lib/dati";
import { hrefChiave } from "@/lib/percorsi";
import type { Gruppo, Nodo } from "@/lib/vista";
import { IdOggetto, BadgeStato } from "./stato";
import { IconaTipo, nomeTipo } from "./tipo";
import { Vuoto } from "./pagina";

/** Un nodo dell'indice come riga cliccabile: icona del tipo, ID, titolo, stato. */
export function RigaNodo({ ws, nodo, destra }: { ws: string; nodo: Nodo; destra?: React.ReactNode }) {
  return (
    <Link href={hrefChiave(ws, nodo.chiave)} className="group flex min-w-0 items-center gap-2.5 rounded-sm px-2 py-1.5 -mx-2 hover:bg-accent">
      <IconaTipo tipo={nodo.tipo} dimensione="sm" />
      <IdOggetto id={nodo.tipo === "id" ? null : nodo.id} />
      <span className="min-w-0 flex-1 truncate text-sm group-hover:text-accent-foreground">{nodo.titolo}</span>
      {nodo.stato && <BadgeStato stato={nodo.stato} className="hidden sm:inline-flex" />}
      {destra}
    </Link>
  );
}

/** Legami raggruppati per tipo di chi punta (o di chi è puntato), con il numero di occorrenze. */
export async function ListaGruppi({ ws, gruppi, vuoto }: { ws: string; gruppi: Gruppo[]; vuoto: string }) {
  if (gruppi.length === 0) return <Vuoto>{vuoto}</Vuoto>;
  const etichette = await etichetteDi(ws);
  return (
    <div className="grid grid-cols-1 gap-5">
      {gruppi.map((g) => (
        <section key={g.tipo}>
          <h3 className="mb-1.5 flex items-center gap-2 font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase">
            {nomeTipo(g.tipo, true, etichette)} <span className="tabular-nums">{g.voci.length}</span>
          </h3>
          <ul className="grid grid-cols-1">
            {g.voci.map(({ nodo, legami }) => (
              <li key={nodo.chiave}>
                <RigaNodo
                  ws={ws}
                  nodo={nodo}
                  destra={
                    legami.length > 1 ? (
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">×{legami.length}</span>
                    ) : null
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
