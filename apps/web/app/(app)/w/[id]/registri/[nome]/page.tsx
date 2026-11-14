import Link from "next/link";
import { notFound } from "next/navigation";
import { Search, X } from "lucide-react";
import { Filtri } from "@/components/plancia/lavoro-filtri";
import { Intestazione, Vuoto } from "@/components/plancia/pagina";
import { BadgeStato } from "@/components/plancia/stato";
import { IconaTipo, nomeTipo } from "@/components/plancia/tipo";
import { fonte, ultimaDi, type Etichette } from "@/lib/dati";
import { testoPiano } from "@/lib/lavoro";
import { hrefOggetto } from "@/lib/percorsi";
import { campoDi, colonneDelRegistro, collegamentiDelRegistro, filtraRegistro, filtriDelRegistro, oggettiDelRegistro, registriDi, type Collegamenti } from "@/lib/registro";

type Parametri = Record<string, string | string[] | undefined>;

export async function generateMetadata({ params }: { params: Promise<{ id: string; nome: string }> }) {
  const { id, nome } = await params;
  const r = registriDi((await ultimaDi(id))?.viste ?? []).find((x) => x.slug === nome);
  return { title: `${r?.vista.nome ?? "Registro"} · Plancia` };
}

/** "prossimo_passo" → "Prossimo passo". */
const etichetta = (k: string) => {
  const s = k.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const testo = (v: unknown) => (v === undefined || v === null ? "" : testoPiano(Array.isArray(v) ? v.join(", ") : String(v)));

export default async function Registro({ params, searchParams }: { params: Promise<{ id: string; nome: string }>; searchParams: Promise<Parametri> }) {
  const { id, nome } = await params;
  const sp = await searchParams;
  const f = await fonte();
  const [ultima, oggetti, legami] = await Promise.all([ultimaDi(id), f.oggetti(id), f.legami(id)]);
  const registri = registriDi(ultima?.viste ?? []);
  const registro = registri.find((r) => r.slug === nome);
  if (!registro) notFound();
  const { vista } = registro;
  const etichette = ultima?.etichette ?? {};

  const tutti = oggettiDelRegistro(vista, oggetti);
  const colonne = colonneDelRegistro(vista, tutti);
  const filtri = filtriDelRegistro(vista, tutti);
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || null;
  const q = uno(sp.q);
  const scelti: Record<string, string> = {};
  for (const fl of filtri) {
    const v = uno(sp[`f_${fl.campo}`]);
    if (v && fl.valori.some((x) => x.valore === v.toLowerCase())) scelti[fl.campo] = v.toLowerCase();
  }
  const visibili = filtraRegistro(tutti, q, scelti);

  // I collegamenti con gli oggetti di tutti i registri (persone ↔ aziende), il resto contato.
  const tipiRegistri = new Set(registri.flatMap((r) => r.vista.di));
  const perChiave = new Map(oggetti.map((o) => [o.chiave, o]));
  const chiaviRegistri = new Set(oggetti.filter((o) => tipiRegistri.has(o.tipo)).map((o) => o.chiave));
  const collegamenti = collegamentiDelRegistro(
    visibili.map((o) => o.chiave),
    legami,
    chiaviRegistri,
  );

  const href = (cambia: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const stato: Record<string, string | null> = { q, ...Object.fromEntries(Object.entries(scelti).map(([k, v]) => [`f_${k}`, v])), ...cambia };
    for (const [k, v] of Object.entries(stato)) if (v) p.set(k, v);
    const s = p.toString();
    return `/w/${id}/registri/${nome}${s ? `?${s}` : ""}`;
  };
  const tipi = [...new Set(tutti.map((o) => o.tipo))];
  const mostraTipo = tipi.length > 1;
  const filtrato = q !== null || Object.keys(scelti).length > 0;

  return (
    <>
      <Intestazione
        titolo={vista.nome}
        descrizione={`${filtrato ? `${visibili.length} su ${tutti.length}` : tutti.length} ${tipi.map((t) => nomeTipo(t, true, etichette).toLowerCase()).join(", ")}. Si cerca anche nei campi; i collegamenti vengono dai nomi citati nel repo.`}
      />

      <div className="grid min-w-0 grid-cols-1 gap-2.5 rounded-xl bg-card p-3 ring-1 ring-foreground/8 sm:p-4">
        <form action={`/w/${id}/registri/${nome}`} className="flex min-w-0 items-center gap-2" role="search">
          {Object.entries(scelti).map(([k, v]) => (
            <input key={k} type="hidden" name={`f_${k}`} value={v} />
          ))}
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              name="q"
              defaultValue={q ?? ""}
              placeholder={`Cerca in ${vista.nome.toLowerCase()}: nome, ruolo, note…`}
              aria-label={`Cerca in ${vista.nome}`}
              className="h-9 w-full rounded-md border bg-background pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
            />
          </div>
          {filtrato && (
            <Link href={`/w/${id}/registri/${nome}`} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-2.5 text-xs text-muted-foreground ring-1 ring-border ring-inset hover:bg-accent hover:text-foreground">
              <X className="size-3.5" aria-hidden /> Azzera
            </Link>
          )}
        </form>
        {filtri.map((fl) => (
          <Filtri
            key={fl.campo}
            etichetta={etichetta(fl.campo)}
            opzioni={[
              { nome: "Tutti", href: href({ [`f_${fl.campo}`]: null }), attivo: !scelti[fl.campo] },
              ...fl.valori.map((v) => ({ nome: v.nome, href: href({ [`f_${fl.campo}`]: v.valore }), attivo: scelti[fl.campo] === v.valore, conta: v.conta })),
            ]}
          />
        ))}
      </div>

      {visibili.length === 0 ? (
        <Vuoto>{tutti.length === 0 ? "Il registro è vuoto: controlla fonte e tabelle nello schema." : "Nessun risultato con questa ricerca e questi filtri."}</Vuoto>
      ) : (
        <>
          {/* Da tablet in su: tabella. */}
          <div className="hidden overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/8 md:block">
            <table className="w-full min-w-[48rem] text-sm">
              <thead>
                <tr className="border-b text-left font-mono text-[0.65rem] tracking-wider text-muted-foreground uppercase">
                  <th className="px-4 py-2.5 font-medium">Nome</th>
                  {colonne.map((c) => (
                    <th key={c} className="px-3 py-2.5 font-medium">
                      {etichetta(c)}
                    </th>
                  ))}
                  <th className="px-4 py-2.5 font-medium">Collegati</th>
                </tr>
              </thead>
              <tbody>
                {visibili.map((o) => {
                  const c = collegamenti.get(o.chiave);
                  return (
                    <tr key={o.chiave} className="border-b align-top last:border-0 hover:bg-muted/40">
                      <td className="max-w-[16rem] px-4 py-3">
                        <Link href={hrefOggetto(id, o.chiave)} className="font-medium underline-offset-4 hover:underline">
                          {testoPiano(o.titolo)}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <BadgeStato stato={o.stato} />
                          {mostraTipo && <span className="font-mono text-[0.65rem] text-muted-foreground uppercase">{nomeTipo(o.tipo, false, etichette)}</span>}
                          {(o.altrove?.length ?? 0) > 0 && (
                            <span className="font-mono text-[0.65rem] text-muted-foreground" title={o.altrove!.map((a) => a.percorso).join(", ")}>
                              +{o.altrove!.length} {o.altrove!.length === 1 ? "registro" : "registri"}
                            </span>
                          )}
                        </div>
                      </td>
                      {colonne.map((k) => (
                        <td key={k} className="max-w-[16rem] px-3 py-3 text-muted-foreground">
                          <span className="line-clamp-3">{testo(campoDi(o, k)) || "—"}</span>
                        </td>
                      ))}
                      <td className="px-4 py-3">
                        <Collegati ws={id} c={c} perChiave={perChiave} etichette={etichette} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Telefono: schede. */}
          <ul className="grid grid-cols-1 gap-2.5 md:hidden">
            {visibili.map((o) => (
              <li key={o.chiave} className="grid min-w-0 grid-cols-1 gap-2 rounded-xl bg-card p-3.5 ring-1 ring-foreground/8">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <Link href={hrefOggetto(id, o.chiave)} className="min-w-0 font-medium underline-offset-4 hover:underline">
                    {testoPiano(o.titolo)}
                  </Link>
                  <BadgeStato stato={o.stato} />
                </div>
                <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
                  {colonne
                    .filter((k) => testo(campoDi(o, k)))
                    .map((k) => (
                      <div key={k} className="contents">
                        <dt className="text-muted-foreground">{etichetta(k)}</dt>
                        <dd className="line-clamp-2">{testo(campoDi(o, k))}</dd>
                      </div>
                    ))}
                </dl>
                <Collegati ws={id} c={collegamenti.get(o.chiave)} perChiave={perChiave} etichette={etichette} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Collegati({
  ws,
  c,
  perChiave,
  etichette,
}: {
  ws: string;
  c: Collegamenti | undefined;
  perChiave: Map<string, { titolo: string; tipo: string }>;
  etichette: Etichette;
}) {
  if (!c || (c.registri.length === 0 && c.altri.length === 0)) return <span className="text-xs text-muted-foreground">—</span>;
  const mostrati = c.registri.slice(0, 3);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {mostrati.map((k) => {
        const o = perChiave.get(k);
        if (!o) return null;
        return (
          <Link key={k} href={hrefOggetto(ws, k)} className="inline-flex max-w-[12rem] items-center gap-1 rounded-sm border bg-background py-0.5 pr-1.5 pl-0.5 text-xs hover:bg-accent">
            <IconaTipo tipo={o.tipo} dimensione="sm" className="size-4 [&_svg]:size-2.5" />
            <span className="truncate">{testoPiano(o.titolo)}</span>
          </Link>
        );
      })}
      {c.registri.length > mostrati.length && <span className="text-xs text-muted-foreground">+{c.registri.length - mostrati.length}</span>}
      {c.altri.length > 0 && (
        <span className="w-full text-xs text-muted-foreground">
          {c.altri.map((a) => `${a.conta} ${nomeTipo(a.tipo, a.conta > 1, etichette).toLowerCase()}`).join(" · ")}
        </span>
      )}
    </div>
  );
}
