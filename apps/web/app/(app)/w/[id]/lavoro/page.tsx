import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CardLavoro } from "@/components/plancia/lavoro-card";
import { Filtri } from "@/components/plancia/lavoro-filtri";
import { Intestazione, Vuoto } from "@/components/plancia/pagina";
import { BadgeStato } from "@/components/plancia/stato";
import { nomeTipo } from "@/components/plancia/tipo";
import { ruoloDi } from "@/lib/convenzioni";
import { fonte, ultimaDi } from "@/lib/dati";
import { colonne, distinti, filtra, oggettiDiLavoro, soddisfa } from "@/lib/lavoro";
import { persone } from "@/lib/vista";
import { cn } from "@/lib/utils";

export const metadata = { title: "Lavoro · Plancia" };

type Parametri = { vista?: string; tipo?: string; owner?: string; area?: string; chiuse?: string };

export default async function Lavoro({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Parametri> }) {
  const { id } = await params;
  const sp = await searchParams;
  const f = await fonte();
  const [oggetti, ultima] = await Promise.all([f.oggetti(id), ultimaDi(id)]);
  const ruolo = (tipo: string) => ruoloDi(tipo, ultima?.ruoli);

  // Le viste kanban dichiarate nello schema del progetto; ?vista=<n> ne sceglie una.
  const viste = (ultima?.viste ?? []).filter((v) => v.tipo === "kanban");
  const vista = sp.vista !== undefined ? (viste[Number(sp.vista)] ?? null) : null;
  const tutti = vista
    ? oggetti.filter((o) => vista.di.includes(o.tipo) && soddisfa(o, vista.dove))
    : oggettiDiLavoro(oggetti, (t) => ruolo(t) === "decisione" || ruolo(t) === "bloccante");

  const tipi = distinti(tutti.map((o) => o.tipo));
  // Di default il primo tipo con ruolo task, se il progetto ne ha; "tutti" toglie il filtro. Dentro una vista decide la vista.
  const tipo = vista || sp.tipo === "tutti" ? null : (sp.tipo ?? tipi.find((t) => ruolo(t) === "task") ?? null);
  const perTipo = filtra(tutti, { tipo, owner: null, area: null });
  const owners = distinti(perTipo.flatMap((o) => persone(o.campi["owner"])));
  const aree = distinti(perTipo.map((o) => o.area));
  const owner = sp.owner && owners.some((p) => p.toLowerCase() === sp.owner!.toLowerCase()) ? sp.owner : null;
  const area = sp.area && aree.includes(sp.area) ? sp.area : null;
  const mostraChiuse = sp.chiuse === "1";

  const visibili = filtra(perTipo, { tipo: null, owner, area });
  const cols = colonne(visibili, vista?.colonne ?? "stato");
  const oggi = new Date();

  const href = (cambia: Partial<Record<keyof Parametri, string | null>>) => {
    const p = new URLSearchParams();
    const stato: Record<keyof Parametri, string | null> = {
      vista: vista ? String(viste.indexOf(vista)) : null,
      tipo: sp.tipo ?? null,
      owner,
      area,
      chiuse: mostraChiuse ? "1" : null,
      ...cambia,
    };
    for (const [k, v] of Object.entries(stato)) if (v) p.set(k, v);
    const q = p.toString();
    return `/w/${id}/lavoro${q ? `?${q}` : ""}`;
  };

  const aperte = visibili.filter((o) => !cols.find((c) => c.stato === o.stato)?.chiusa).length;

  return (
    <>
      <Intestazione
        titolo={vista ? vista.nome : "Lavoro"}
        descrizione={vista ? `${visibili.length} elementi · colonne per ${vista.colonne}${vista.dove ? ` · ${vista.dove}` : ""}${owner ? ` · ${owner}` : ""}${area ? ` · ${area}` : ""}. Vista dichiarata nello schema del progetto.` : `${aperte} aperti su ${visibili.length}${tipo ? ` · ${nomeTipo(tipo, true, ultima?.etichette).toLowerCase()}` : ""}${owner ? ` · ${owner}` : ""}${area ? ` · ${area}` : ""}. In sola lettura: si cambia nel repo.`}
      />

      <div className="grid min-w-0 grid-cols-1 gap-2.5 rounded-xl bg-card p-3 ring-1 ring-foreground/8 sm:p-4">
        {viste.length > 0 && (
          <Filtri
            etichetta="Vista"
            opzioni={[
              { nome: "Tutto il lavoro", href: href({ vista: null, tipo: null, owner: null, area: null }), attivo: vista === null },
              ...viste.map((v, i) => ({ nome: v.nome, href: href({ vista: String(i), tipo: null, owner: null, area: null }), attivo: vista === v })),
            ]}
          />
        )}
        {!vista && tipi.length > 1 && (
          <Filtri
            etichetta="Tipo"
            opzioni={[
              { nome: "Tutti", href: href({ tipo: "tutti", owner: null, area: null }), attivo: tipo === null, conta: tutti.length },
              ...tipi.map((t) => ({ nome: nomeTipo(t, true, ultima?.etichette), href: href({ tipo: t, owner: null, area: null }), attivo: tipo === t, conta: tutti.filter((o) => o.tipo === t).length })),
            ]}
          />
        )}
        {owners.length > 0 && (
          <Filtri
            etichetta="Owner"
            opzioni={[
              { nome: "Tutti", href: href({ owner: null }), attivo: owner === null },
              ...owners.map((p) => ({ nome: p, href: href({ owner: p }), attivo: owner?.toLowerCase() === p.toLowerCase() })),
            ]}
          />
        )}
        {aree.length > 1 && (
          <Filtri
            etichetta="Area"
            opzioni={[
              { nome: "Tutte", href: href({ area: null }), attivo: area === null },
              ...aree.map((a) => ({ nome: a, href: href({ area: a }), attivo: area === a })),
            ]}
          />
        )}
      </div>

      {cols.length === 0 ? (
        <Vuoto>Nessun elemento con questi filtri.</Vuoto>
      ) : (
        <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 md:-mx-8 md:scroll-px-8 md:px-8">
          {cols.map((c) => {
            const compressa = c.chiusa && !mostraChiuse;
            return (
              <section
                key={c.stato}
                className={cn("flex w-[min(19rem,82vw)] shrink-0 snap-start flex-col gap-3", compressa && "w-auto sm:w-44")}
                aria-label={`${c.stato}: ${c.oggetti.length}`}
              >
                <header className="flex items-center justify-between gap-2 px-1">
                  <BadgeStato stato={c.stato} />
                  <span className="text-xs text-muted-foreground tabular-nums">{c.oggetti.length}</span>
                </header>
                {compressa ? (
                  <Link
                    href={href({ chiuse: "1" })}
                    scroll={false}
                    className="flex items-center justify-between gap-2 rounded-xl border border-dashed bg-card/60 px-3 py-3 text-xs text-muted-foreground hover:bg-card hover:text-foreground"
                  >
                    <span>
                      <span className="font-semibold text-foreground tabular-nums">{c.oggetti.length}</span> {c.stato}
                    </span>
                    <span className="inline-flex items-center">
                      Mostra <ChevronRight className="size-3.5" aria-hidden />
                    </span>
                  </Link>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 rounded-md border border-dashed bg-muted/40 p-2">
                    {c.oggetti.map((o) => (
                      <CardLavoro key={o.chiave} ws={id} oggetto={o} oggi={oggi} mostraTipo={tipo === null && tipi.length > 1} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          {mostraChiuse && cols.some((c) => c.chiusa) && (
            <div className="shrink-0 self-start pt-0.5">
              <Link href={href({ chiuse: null })} scroll={false} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                Comprimi le chiuse
              </Link>
            </div>
          )}
        </div>
      )}
    </>
  );
}
