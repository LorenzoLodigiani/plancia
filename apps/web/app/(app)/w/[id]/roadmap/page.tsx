import Link from "next/link";
import { ArrowUpRight, FileText, Link2, X } from "lucide-react";
import type { Oggetto } from "@plancia/core";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarraSegmenti, contaSottoVoci, infoQuadretto, Legenda } from "@/components/plancia/oggi";
import { Intestazione, Vuoto } from "@/components/plancia/pagina";
import { GruppoQuadretti, Quadretto } from "@/components/plancia/quadretti";
import { ListaGruppi } from "@/components/plancia/raggio";
import { BadgeStato, IdOggetto } from "@/components/plancia/stato";
import { nomeTipo } from "@/components/plancia/tipo";
import { fonte } from "@/lib/dati";
import { senzaPrefissoId, testoPiano } from "@/lib/lavoro";
import { categoria as categoriaDi, COLORE_CATEGORIA, contaStati, NOME_CATEGORIA } from "@/lib/oggi";
import { hrefDocumento, hrefOggetto, hrefWorkspace } from "@/lib/percorsi";
import { faseIniziale, fasiDellaRoadmap, type Fase } from "@/lib/roadmap";
import { cn } from "@/lib/utils";
import { nodiPerChiave, raggio, uscenti } from "@/lib/vista";

export const metadata = { title: "Roadmap · Plancia" };

const etichetta = "font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase";

type Parametri = { v?: string; f?: string; k?: string };

function href(ws: string, p: Parametri): string {
  const q = new URLSearchParams(Object.entries(p).filter((e): e is [string, string] => Boolean(e[1])));
  const s = q.toString();
  return `${hrefWorkspace(ws, "roadmap")}${s ? `?${s}` : ""}`;
}

export default async function Roadmap({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Parametri> }) {
  const { id } = await params;
  const cerca = await searchParams;
  const f = await fonte();
  const [ultima, oggetti, documenti, legami] = await Promise.all([f.ultimaIndicizzazione(id), f.oggetti(id), f.documenti(id), f.legami(id)]);
  const viste = (ultima?.viste ?? []).filter((v) => v.tipo === "roadmap");

  if (viste.length === 0) {
    return (
      <>
        <Intestazione titolo="Roadmap" descrizione="Le fasi del progetto, con le attività e tutto ciò che le cita." />
        <Vuoto>
          Lo schema del progetto non dichiara una roadmap. Si aggiunge in <code className="font-mono text-xs">.plancia/schema.yaml</code>:
          <pre className="mx-auto mt-3 w-fit rounded-sm border bg-muted px-3 py-2 text-left font-mono text-xs text-foreground">
            {"viste:\n  - { nome: Roadmap, tipo: roadmap, di: <tipo delle attività> }"}
          </pre>
        </Vuoto>
      </>
    );
  }

  const vista = viste.find((v) => v.nome === cerca.v) ?? viste[0]!;
  const etichette = ultima?.etichette ?? {};
  const fasi = fasiDellaRoadmap(vista, oggetti, documenti, legami);
  const fase = fasi.find((x) => x.percorso === cerca.f) ?? faseIniziale(fasi);
  const totale = contaStati(fasi.flatMap((x) => x.gruppi.flatMap((g) => g.voci.flatMap((v) => [v.oggetto, ...v.figli.map((c) => c.oggetto)]))));
  const pct = totale.totale ? Math.round((totale.fatta / totale.totale) * 100) : 0;
  const base: Parametri = { v: viste.length > 1 ? vista.nome : undefined };

  const nodi = nodiPerChiave(documenti, oggetti);
  const selezionato = cerca.k ? oggetti.find((o) => o.chiave === cerca.k && o.percorso === fase?.percorso) : undefined;
  const titoliDoc = new Map(documenti.map((d) => [d.percorso, d.titolo]));
  const contesto = { etichette, titoliDoc, sottoVoci: contaSottoVoci(legami) };
  const tipiAttivita = vista.di.map((t) => nomeTipo(t, true, etichette)).join(", ");

  return (
    <>
      <Intestazione
        titolo={vista.nome}
        descrizione={`${fasi.length} fasi, ${totale.totale} attività (${tipiAttivita.toLowerCase()}): ${pct}% fatto. Scegli una fase, poi un'attività per vedere cosa la cita.`}
        azioni={
          viste.length > 1 ? (
            <div className="flex flex-wrap gap-1.5">
              {viste.map((v) => (
                <Link
                  key={v.nome}
                  href={href(id, { v: v.nome })}
                  className={cn("rounded-sm border px-2.5 py-1 text-xs", v.nome === vista.nome ? "border-zinc-900 bg-zinc-900 text-white" : "hover:bg-accent")}
                >
                  {v.nome}
                </Link>
              ))}
            </div>
          ) : undefined
        }
      />

      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <CardTitle>Percorso</CardTitle>
          <CardAction>
            <Legenda className="justify-end" />
          </CardAction>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 px-5">
          <BarraSegmenti conteggio={totale} className="h-1.5" />
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {fasi.map((x) => (
              <li key={x.percorso} className="min-w-0">
                <SchedaFase fase={x} attiva={x.percorso === fase?.percorso} href={href(id, { ...base, f: x.percorso })} />
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {fase && (
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <Card className="min-w-0 gap-4 py-5">
            <CardHeader className="px-5">
              <div className={etichetta}>{fase.sigla ?? "Fase"}</div>
              <CardTitle className="text-lg">{fase.nome}</CardTitle>
              <CardDescription>
                {fase.conteggio.fatta} fatte su {fase.conteggio.totale}
                {fase.conteggio.inCorso > 0 && ` · ${fase.conteggio.inCorso} in corso`}
                {fase.conteggio.bloccata > 0 && ` · ${fase.conteggio.bloccata} bloccate`}
              </CardDescription>
              <CardAction>
                <Link href={hrefDocumento(id, fase.percorso)} className="inline-flex items-center gap-1 text-sm font-medium hover:underline">
                  <FileText className="size-3.5" aria-hidden /> Documento
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-6 px-5">
              {fase.gruppi.map((g) => (
                  <section key={g.sezione} className="grid min-w-0 grid-cols-1 gap-2">
                    <div className="flex items-center justify-between gap-3 border-b pb-1.5">
                      <h3 className="min-w-0 truncate text-sm font-semibold">{g.sezione}</h3>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[0.7rem] text-muted-foreground tabular-nums">
                          {g.conteggio.fatta}/{g.conteggio.totale}
                        </span>
                        <BarraSegmenti conteggio={g.conteggio} className="h-1.5 w-20" />
                      </div>
                    </div>
                    <ul className="grid grid-cols-1">
                      {g.voci.map((v) => (
                        <li key={v.oggetto.chiave} className="min-w-0">
                          <RigaAttivita
                            o={v.oggetto}
                            collegamenti={v.collegamenti}
                            attiva={selezionato?.chiave === v.oggetto.chiave}
                            href={href(id, { ...base, f: fase.percorso, k: v.oggetto.chiave })}
                          />
                          {v.figli.length > 0 && (
                            <ul className="ml-[0.4rem] grid grid-cols-1 border-l pl-3">
                              {v.figli.map(({ oggetto: c, livello }) => (
                                <li key={c.chiave} className="min-w-0" style={{ paddingLeft: `${(livello - 1) * 0.9}rem` }}>
                                  <RigaAttivita o={c} piccola attiva={selezionato?.chiave === c.chiave} href={href(id, { ...base, f: fase.percorso, k: c.chiave })} />
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </CardContent>
          </Card>

          <div className="grid min-w-0 grid-cols-1 gap-6 lg:sticky lg:top-20">
            {selezionato ? (
              <Dettaglio ws={id} o={selezionato} chiudi={href(id, { ...base, f: fase.percorso })} nodi={nodi} legami={legami} oggetti={oggetti} etichette={etichette} />
            ) : (
              <Card className="min-w-0 gap-4 py-5">
                <CardHeader className="px-5">
                  <CardTitle>Cosa cita la fase</CardTitle>
                  <CardDescription>Documenti, task e decisioni che nominano il file di questa fase. Scegli un&apos;attività per vedere i suoi.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 px-5">
                  <ListaGruppi ws={id} gruppi={raggio(`doc:${fase.percorso}`, legami, nodi)} vuoto="Nessuno cita il documento di questa fase." />
                  <div className="grid grid-cols-1 gap-2 border-t pt-4">
                    <span className={etichetta}>Tutte le attività</span>
                    <div className="flex flex-wrap gap-[3px]">
                      <GruppoQuadretti>
                        {fase.gruppi.flatMap((g) => g.voci.flatMap((v) => [v.oggetto, ...v.figli.map((c) => c.oggetto)])).map((o) => (
                          <Quadretto key={o.chiave} info={{ ...infoQuadretto(id, o, contesto), href: href(id, { ...base, f: fase.percorso, k: o.chiave }) }} />
                        ))}
                      </GruppoQuadretti>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function SchedaFase({ fase, attiva, href }: { fase: Fase; attiva: boolean; href: string }) {
  const pct = fase.conteggio.totale ? Math.round((fase.conteggio.fatta / fase.conteggio.totale) * 100) : 0;
  return (
    <Link
      href={href}
      className={cn(
        "grid h-full min-w-0 grid-cols-1 gap-2 rounded-md border bg-card p-3 transition-colors hover:border-zinc-400",
        attiva && "border-zinc-900 ring-1 ring-zinc-900 hover:border-zinc-900",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn(etichetta, "flex items-center gap-1.5")}>
          <span className={cn("size-2 rounded-full", COLORE_CATEGORIA[fase.categoria])} aria-hidden />
          {fase.sigla ?? NOME_CATEGORIA[fase.categoria]}
        </span>
        <span className="text-sm font-semibold tabular-nums">{pct}%</span>
      </div>
      <span className="line-clamp-2 min-h-[2.5em] text-sm leading-tight font-medium">{fase.nome}</span>
      <BarraSegmenti conteggio={fase.conteggio} className="h-1.5" />
      <span className="text-xs text-muted-foreground tabular-nums">
        {fase.conteggio.fatta}/{fase.conteggio.totale}
        {fase.conteggio.inCorso > 0 && ` · ${fase.conteggio.inCorso} in corso`}
        {fase.conteggio.bloccata > 0 && <span className="text-rose-600"> · {fase.conteggio.bloccata} bloccate</span>}
      </span>
    </Link>
  );
}

function RigaAttivita({ o, collegamenti, attiva, href, piccola }: { o: Oggetto; collegamenti?: number; attiva: boolean; href: string; piccola?: boolean }) {
  const titolo = senzaPrefissoId(testoPiano(o.titolo), o.id);
  return (
    <Link
      href={href}
      scroll={false}
      className={cn("-mx-2 flex min-w-0 items-start gap-2.5 rounded-sm px-2 py-1.5 hover:bg-accent", attiva && "bg-accent ring-1 ring-zinc-300")}
    >
      <span className={cn("mt-1 shrink-0 rounded-[2px]", piccola ? "size-2.5" : "size-3", COLORE_CATEGORIA[categoriaDi(o.stato)])} aria-hidden />
      {o.id && <IdOggetto id={o.id} className="mt-px shrink-0" />}
      <span className={cn("min-w-0 flex-1 line-clamp-2", piccola ? "text-xs text-muted-foreground" : "text-sm")}>{titolo}</span>
      {collegamenti ? (
        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 font-mono text-[0.68rem] text-muted-foreground" title={`${collegamenti} collegamenti`}>
          <Link2 className="size-3" aria-hidden />
          {collegamenti}
        </span>
      ) : null}
    </Link>
  );
}

function Dettaglio({
  ws,
  o,
  chiudi,
  nodi,
  legami,
  oggetti,
  etichette,
}: {
  ws: string;
  o: Oggetto;
  chiudi: string;
  nodi: ReturnType<typeof nodiPerChiave>;
  legami: Parameters<typeof raggio>[1];
  oggetti: Oggetto[];
  etichette: Parameters<typeof nomeTipo>[2];
}) {
  const chi = raggio(o.chiave, legami, nodi);
  const cosa = uscenti(o.chiave, legami, nodi);
  const padre = legami.find((l) => l.tipo === "contiene" && l.a === o.chiave && !l.da.startsWith("doc:"));
  const contenitore = padre ? oggetti.find((x) => x.chiave === padre.da) : undefined;
  const campi = Object.entries(o.campi).filter(([k, v]) => !["stato", "titolo", "id"].includes(k) && typeof v === "string" && v.trim());
  return (
    <Card className="min-w-0 gap-4 py-5">
      <CardHeader className="px-5">
        <div className={etichetta}>
          {nomeTipo(o.tipo, false, etichette)}
          {o.sezione && ` · ${o.sezione}`}
        </div>
        <CardTitle className="text-base leading-snug">
          {o.id && <IdOggetto id={o.id} className="mr-1.5 align-middle" />}
          {senzaPrefissoId(testoPiano(o.titolo), o.id)}
        </CardTitle>
        <CardAction>
          <Link href={chiudi} scroll={false} className="inline-flex size-7 items-center justify-center rounded-sm hover:bg-accent" aria-label="Chiudi">
            <X className="size-4" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-5 px-5">
        <div className="flex flex-wrap items-center gap-2">
          <BadgeStato stato={o.stato} />
          <Link href={hrefOggetto(ws, o.chiave)} className="inline-flex items-center gap-1 text-xs font-medium hover:underline">
            Scheda completa <ArrowUpRight className="size-3" aria-hidden />
          </Link>
          <span className="font-mono text-[0.68rem] text-muted-foreground">riga {o.riga}</span>
        </div>
        {contenitore && (
          <p className="text-xs text-muted-foreground">
            Dentro: <span className="text-foreground">{senzaPrefissoId(testoPiano(contenitore.titolo), contenitore.id)}</span>
          </p>
        )}
        {campi.length > 0 && (
          <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
            {campi.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="break-words">{String(v)}</dd>
              </div>
            ))}
          </dl>
        )}
        <section className="grid grid-cols-1 gap-2">
          <span className={etichetta}>Chi la cita</span>
          <ListaGruppi ws={ws} gruppi={chi} vuoto="Nessuno la cita." />
        </section>
        <section className="grid grid-cols-1 gap-2">
          <span className={etichetta}>Cosa cita</span>
          <ListaGruppi ws={ws} gruppi={cosa} vuoto="Non cita altro." />
        </section>
      </CardContent>
    </Card>
  );
}
