import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileText, History, Radar } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CampiOggetto } from "@/components/plancia/oggetto-campi";
import { Vuoto } from "@/components/plancia/pagina";
import { ListaGruppi, RigaNodo } from "@/components/plancia/raggio";
import { BadgeStato, IdOggetto } from "@/components/plancia/stato";
import { IconaTipo, nomeTipo } from "@/components/plancia/tipo";
import { etichetteDi, fonte } from "@/lib/dati";
import { dataLeggibile, senzaPrefissoId, sostituzioni, testoPiano } from "@/lib/lavoro";
import { hrefDocumento, hrefOggetto } from "@/lib/percorsi";
import { nodiPerChiave, nodoDi, raggio, uscenti } from "@/lib/vista";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const { k = "" } = await searchParams;
  return { title: `${k.split(":").slice(1).join(":").split("@")[0] || "Oggetto"} · Plancia` };
}

export default async function SchedaOggetto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const { id } = await params;
  const { k } = await searchParams;
  if (!k) notFound();

  const f = await fonte();
  const [oggetti, documenti, legami, etichette] = await Promise.all([f.oggetti(id), f.documenti(id), f.legami(id), etichetteDi(id)]);
  const oggetto = oggetti.find((o) => o.chiave === k);
  if (!oggetto) notFound();

  const nodi = nodiPerChiave(documenti, oggetti);
  const { superataDa, sostituisce } = sostituzioni(legami);
  // Gli ID che portano a una sola scheda (le righe superate non contano), per i link nei campi.
  const idChiave = new Map<string, string>();
  const doppi = new Set<string>();
  for (const o of oggetti) {
    if (!o.id || superataDa.has(o.chiave)) continue;
    if (idChiave.has(o.id)) doppi.add(o.id);
    idChiave.set(o.id, o.chiave);
  }
  for (const d of doppi) idChiave.delete(d);

  const chi = raggio(k, legami, nodi);
  const cosa = uscenti(k, legami, nodi);
  const contenutoIn = legami.filter((l) => l.tipo === "contiene" && l.a === k).map((l) => nodoDi(nodi, l.da));
  const contiene = legami.filter((l) => l.tipo === "contiene" && l.da === k).map((l) => nodoDi(nodi, l.a));
  const daDocumenti = chi.flatMap((g) => g.voci).filter((v) => v.nodo.chiave.startsWith("doc:")).length;
  const daOggetti = chi.flatMap((g) => g.voci).length - daDocumenti;
  const occorrenze = chi.flatMap((g) => g.voci).reduce((n, v) => n + v.legami.length, 0);

  const superata = superataDa.has(k) ? oggetti.find((o) => o.chiave === superataDa.get(k)) : undefined;
  const sostituite = (sostituisce.get(k) ?? []).map((c) => oggetti.find((o) => o.chiave === c)).filter((o) => o !== undefined);
  const titolo = senzaPrefissoId(testoPiano(oggetto.titolo), oggetto.id);
  const righe = oggetto.rigaFine > oggetto.riga ? `righe ${oggetto.riga}–${oggetto.rigaFine}` : `riga ${oggetto.riga}`;

  return (
    <>
      <div className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{nomeTipo(oggetto.tipo, false, etichette)}</span>
          {oggetto.sezione && <span>· {oggetto.sezione}</span>}
          {oggetto.area && <span>· {oggetto.area}</span>}
        </div>
        <div className="flex min-w-0 items-start gap-4">
          <IconaTipo tipo={oggetto.tipo} dimensione="lg" className="hidden sm:inline-flex" />
          <div className="grid min-w-0 gap-2">
            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance">
              {oggetto.id && <IdOggetto id={oggetto.id} className="mr-2 align-middle text-xs" />}
              {titolo}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
              <BadgeStato stato={oggetto.stato} />
              <Link href={hrefDocumento(id, oggetto.percorso)} className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground">
                <FileText className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate font-mono text-xs">{oggetto.percorso}</span>
              </Link>
              <span className="text-xs">{righe}</span>
            </div>
          </div>
        </div>
      </div>

      {superata && (
        <Link
          href={hrefOggetto(id, superata.chiave)}
          className="flex items-center gap-3 rounded-md border-l-2 border-l-amber-500 bg-background px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
        >
          <History className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <strong className="font-semibold">Superata.</strong> Vale la versione {superata.id ? <IdOggetto id={superata.id} className="bg-white/70" /> : null}
            {dataLeggibile(superata.campi["data"]) ? ` del ${dataLeggibile(superata.campi["data"])}` : ""}
            {superata.stato ? ` (${superata.stato})` : ""}: questa riga resta per la storia.
          </span>
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      )}
      {sostituite.map((s) => (
        <Link
          key={s.chiave}
          href={hrefOggetto(id, s.chiave)}
          className="flex items-center gap-3 rounded-md border-l-2 border-l-zinc-700 bg-background px-4 py-3 text-sm text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-50"
        >
          <History className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <strong className="font-semibold">Sostituisce</strong> {s.id ? `${s.id} ` : ""}
            {dataLeggibile(s.campi["data"]) ? `del ${dataLeggibile(s.campi["data"])}` : "una versione precedente"}
            {s.stato ? ` (${s.stato})` : ""}: <span className="line-clamp-1 inline">{senzaPrefissoId(testoPiano(s.titolo), s.id)}</span>
          </span>
          <ArrowRight className="size-4 shrink-0" aria-hidden />
        </Link>
      ))}

      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radar className="size-4 text-primary" aria-hidden /> Raggio
            </CardTitle>
            <CardDescription>
              {occorrenze === 0
                ? "Nessuno lo cita: se cambia, non c'è altro da rivedere."
                : `Citato da ${[
                    daDocumenti ? `${daDocumenti} ${daDocumenti === 1 ? "documento" : "documenti"}` : "",
                    daOggetti ? `${daOggetti} ${daOggetti === 1 ? "oggetto" : "oggetti"}` : "",
                  ]
                    .filter(Boolean)
                    .join(" e ")}, ${occorrenze} ${occorrenze === 1 ? "volta" : "volte"}: se cambia, è qui che va riletto.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ListaGruppi ws={id} gruppi={chi} vuoto="Nessun documento o oggetto lo cita." />
          </CardContent>
        </Card>

        <div className="grid min-w-0 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Campi</CardTitle>
            </CardHeader>
            <CardContent>
              <CampiOggetto ws={id} campi={oggetto.campi} titolo={oggetto.titolo} idChiave={idChiave} />
            </CardContent>
          </Card>

          {(oggetto.altrove ?? []).map((a) => (
            <Card key={`${a.percorso}#${a.riga}`}>
              <CardHeader>
                <CardTitle>Anche in</CardTitle>
                <CardDescription>
                  <Link href={hrefDocumento(id, a.percorso)} className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground">
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate font-mono text-xs">{a.percorso}</span>
                  </Link>{" "}
                  · riga {a.riga}
                  {a.sezione ? ` · ${a.sezione}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <CampiOggetto ws={id} campi={a.campi} titolo={oggetto.titolo} idChiave={idChiave} />
              </CardContent>
            </Card>
          ))}

          <Card>
            <CardHeader>
              <CardTitle>Cita</CardTitle>
              <CardDescription>Cosa nomina questo oggetto.</CardDescription>
            </CardHeader>
            <CardContent>
              {cosa.length ? <ListaGruppi ws={id} gruppi={cosa} vuoto="" /> : <Vuoto className="py-5">Non cita altro.</Vuoto>}
            </CardContent>
          </Card>

          {(contenutoIn.length > 0 || contiene.length > 0) && (
            <Card>
              <CardHeader>
                <CardTitle>Struttura</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                {contenutoIn.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">Contenuto in</h3>
                    <ul>
                      {contenutoIn.map((n) => (
                        <li key={n.chiave}>
                          <RigaNodo ws={id} nodo={n} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {contiene.length > 0 && (
                  <section>
                    <h3 className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">Contiene {contiene.length}</h3>
                    <ul>
                      {contiene.map((n) => (
                        <li key={n.chiave}>
                          <RigaNodo ws={id} nodo={n} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
